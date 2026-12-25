import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'
import { enviarNotificacionTelegram } from '@/services/telegram'
import {
  descontarStockCacheLocal,
  encolarVentaOffline,
  obtenerVentasPendientes,
  sincronizarVentasPendientes,
} from '@/services/dexie'
import { useAuthStore } from '@/stores/authStore'
import { useInventoryStore } from '@/stores/inventoryStore'
import { formatearCOP, formatearFecha } from '@/utils/formatters'

export const DOCUMENTO_CONSUMIDOR_FINAL = '222222222222'
let listenerOnlineRegistrado = false

export function calcularPrecioPiso(costoCompra, margenMinimo) {
  const costo = Number(costoCompra) || 0
  const margen = Number(margenMinimo) || 0
  return Number((costo * (1 + margen / 100)).toFixed(2))
}

export const useCartStore = defineStore('cart', () => {
  const items = ref([])
  const clienteSeleccionado = ref(null)
  const clientes = ref([])
  const ventasHistorial = ref([])
  const ventasPendientesOffline = ref([])
  const sincronizandoOffline = ref(false)
  const loading = ref(false)
  const error = ref(null)

  let solicitudesActivas = 0

  function iniciarSolicitud() {
    solicitudesActivas += 1
    loading.value = true
    error.value = null
  }

  function finalizarSolicitud() {
    solicitudesActivas = Math.max(0, solicitudesActivas - 1)
    loading.value = solicitudesActivas > 0
  }

  // --------------------------------------------------------------------------
  // Getters computados en tiempo real
  // --------------------------------------------------------------------------
  const subtotalBruto = computed(() =>
    items.value.reduce((total, item) => {
      const precio = Number(item.precio_final) || 0
      const cantidad = Number(item.cantidad) || 0
      return total + precio * cantidad
    }, 0)
  )

  const totalIvaEstimado = computed(() =>
    items.value.reduce((total, item) => {
      const precio = Number(item.precio_final) || 0
      const cantidad = Number(item.cantidad) || 0
      const iva = Number(item.porcentaje_iva) || 0
      return total + precio * cantidad * (iva / 100)
    }, 0)
  )

  const totalAPagar = computed(() => subtotalBruto.value + totalIvaEstimado.value)

  const dineroCedidoTotal = computed(() =>
    items.value.reduce((total, item) => {
      const precioBase = Number(item.precio_base) || 0
      const precioFinal = Number(item.precio_final) || 0
      const cantidad = Number(item.cantidad) || 0
      return total + Math.max(precioBase - precioFinal, 0) * cantidad
    }, 0)
  )

  const gananciaNetaEstimada = computed(() =>
    items.value.reduce((total, item) => {
      const precioFinal = Number(item.precio_final) || 0
      const costoCompra = Number(item.costo_compra) || 0
      const cantidad = Number(item.cantidad) || 0
      return total + (precioFinal - costoCompra) * cantidad
    }, 0)
  )

  const itemsBajoPrecioPiso = computed(() =>
    items.value.filter((item) => {
      const precioPiso = calcularPrecioPiso(item.costo_compra, item.margen_minimo)
      return Number(item.precio_final) < precioPiso
    })
  )

  const requierePinAdmin = computed(() => itemsBajoPrecioPiso.value.length > 0)

  // --------------------------------------------------------------------------
  // Manejo del carrito
  // --------------------------------------------------------------------------
  function obtenerClientePorDefecto(listaClientes = clientes.value) {
    return (
      listaClientes.find((c) => c.numero_documento === DOCUMENTO_CONSUMIDOR_FINAL) ??
      listaClientes[0] ??
      null
    )
  }

  function agregarProducto(producto) {
    error.value = null
    const stockDisponible = Number(producto.stock_actual) || 0
    if (stockDisponible <= 0) {
      const msg = `"${producto.nombre}" no tiene existencias disponibles.`
      error.value = msg
      throw new Error(msg)
    }

    const existente = items.value.find((i) => i.producto_id === producto.id)
    if (existente) {
      existente.stock_disponible = stockDisponible
      const nuevaCantidad = Number((Number(existente.cantidad) + 1).toFixed(3))
      if (nuevaCantidad > stockDisponible) {
        const msg = `Stock máximo alcanzado para "${producto.nombre}" (${stockDisponible} ${producto.unidad_medida}).`
        error.value = msg
        throw new Error(msg)
      }
      existente.cantidad = nuevaCantidad
      return
    }

    const precioBase = Number(producto.precio_venta_base) || 0
    const cantidadInicial = stockDisponible < 1 ? Number(stockDisponible.toFixed(3)) : 1

    items.value.push({
      producto_id: producto.id,
      sku: producto.sku,
      nombre: producto.nombre,
      unidad_medida: producto.unidad_medida || 'UNIDAD',
      stock_disponible: stockDisponible,
      costo_compra: Number(producto.costo_compra_actual) || 0,
      precio_base: precioBase,
      margen_minimo: Number(producto.margen_minimo_porcentaje) || 0,
      porcentaje_iva: Number(producto.porcentaje_iva) || 0,
      cantidad: cantidadInicial,
      precio_final: precioBase,
    })
  }

  function actualizarCantidad(productoId, nuevaCantidad) {
    error.value = null
    const item = items.value.find((i) => i.producto_id === productoId)
    if (!item) return

    const cantidadNum = Number(Number(nuevaCantidad).toFixed(3))
    if (!Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      const msg = `La cantidad para "${item.nombre}" debe ser mayor a 0.`
      error.value = msg
      throw new Error(msg)
    }

    if (cantidadNum > Number(item.stock_disponible)) {
      const msg = `La cantidad supera el stock disponible de "${item.nombre}" (${item.stock_disponible} ${item.unidad_medida}).`
      error.value = msg
      throw new Error(msg)
    }

    item.cantidad = cantidadNum
  }

  function actualizarPrecioNegociado(productoId, nuevoPrecio) {
    error.value = null
    const item = items.value.find((i) => i.producto_id === productoId)
    if (!item) return

    const precioNum = Number(Number(nuevoPrecio).toFixed(2))
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      const msg = `El precio negociado para "${item.nombre}" debe ser mayor o igual a $ 0.`
      error.value = msg
      throw new Error(msg)
    }

    item.precio_final = precioNum
  }

  function eliminarItem(productoId) {
    items.value = items.value.filter((i) => i.producto_id !== productoId)
  }

  function vaciarCarrito() {
    items.value = []
    clienteSeleccionado.value = obtenerClientePorDefecto()
    error.value = null
  }

  // --------------------------------------------------------------------------
  // Clientes y PIN Administrador
  // --------------------------------------------------------------------------
  async function cargarClientes() {
    iniciarSolicitud()
    try {
      const { data, error: sbError } = await supabase
        .from('clientes')
        .select(
          'id, tipo_documento, numero_documento, nombre_completo, telefono, email, direccion, cupo_credito, creado_en'
        )
        .order('nombre_completo', { ascending: true })

      if (sbError) {
        throw sbError
      }

      clientes.value = data ?? []

      if (clienteSeleccionado.value) {
        const actualizado = clientes.value.find(
          (c) => c.id === clienteSeleccionado.value.id
        )
        clienteSeleccionado.value = actualizado ?? obtenerClientePorDefecto()
      } else {
        clienteSeleccionado.value = obtenerClientePorDefecto()
      }

      return clientes.value
    } catch (err) {
      error.value = err?.message || 'No se pudo cargar el listado de clientes.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function crearClienteRapido(payload) {
    iniciarSolicitud()
    try {
      const registro = {
        tipo_documento: payload.tipo_documento || 'CC',
        numero_documento: String(payload.numero_documento ?? '').trim(),
        nombre_completo: String(payload.nombre_completo ?? '').trim(),
        telefono: payload.telefono ? String(payload.telefono).trim() : null,
        direccion: payload.direccion ? String(payload.direccion).trim() : null,
        cupo_credito: Number((Number(payload.cupo_credito) || 0).toFixed(2)),
      }

      const { data, error: sbError } = await supabase
        .from('clientes')
        .insert(registro)
        .select(
          'id, tipo_documento, numero_documento, nombre_completo, telefono, email, direccion, cupo_credito, creado_en'
        )
        .single()

      if (sbError) {
        throw sbError
      }

      const nuevaLista = [...clientes.value, data].sort((a, b) =>
        (a.nombre_completo || '').localeCompare(b.nombre_completo || '', 'es')
      )
      clientes.value = nuevaLista
      clienteSeleccionado.value = data
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo crear el cliente.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function verificarPinAdmin(pinIngresado) {
    const pinLimpio = String(pinIngresado ?? '').trim()
    if (!pinLimpio) return false

    const { data, error: sbError } = await supabase
      .from('perfiles_usuarios')
      .select('id')
      .eq('rol', 'ADMIN')
      .eq('pin_autorizacion', pinLimpio)
      .limit(1)

    if (sbError) {
      throw sbError
    }

    return Array.isArray(data) && data.length > 0
  }

  async function obtenerDeudaCliente(clienteId) {
    if (!clienteId) return 0

    const { data, error: sbError } = await supabase
      .from('ventas')
      .select('id, total_venta, abonos_cartera(monto_abonado)')
      .eq('cliente_id', clienteId)
      .eq('metodo_pago', 'CREDITO_FIADO')

    if (sbError) {
      throw sbError
    }

    return (data ?? []).reduce((deuda, venta) => {
      const totalVenta = Number(venta.total_venta) || 0
      const totalAbonado = (venta.abonos_cartera ?? []).reduce(
        (sum, abono) => sum + (Number(abono.monto_abonado) || 0),
        0
      )
      return deuda + Math.max(totalVenta - totalAbonado, 0)
    }, 0)
  }

  // --------------------------------------------------------------------------
  // Venta, Telegram, Historial, Abonos y Anulaciones
  // --------------------------------------------------------------------------
  function construirMensajeVentaTelegram(venta) {
    const metodoEtiqueta =
      venta.metodo_pago === 'CREDITO_FIADO'
        ? 'Crédito / Fiado'
        : venta.metodo_pago === 'CONTADO_BANCO'
          ? `Contado Banco (${venta.cuentas_bancarias?.nombre || 'Cuenta'})`
          : `Efectivo (${venta.cuentas_bancarias?.nombre || 'Caja'})`

    const lineas = [
      `🧾 *VENTA REGISTRADA — TICKET #${venta.numero_ticket}*`,
      `🕒 *Fecha:* ${formatearFecha(venta.fecha_venta, true)}`,
      `👤 *Cliente:* ${venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL'}`,
      `💳 *Método / Destino:* ${metodoEtiqueta}`,
      `💰 *Total Venta:* ${formatearCOP(venta.total_venta)}`,
      `📈 *Ganancia Real:* ${formatearCOP(venta.ganancia_real_total)}`,
      `🤝 *Dinero Cedido (Regateo):* ${formatearCOP(venta.dinero_cedido_negociacion)}`,
    ]

    return lineas.join('\n')
  }

  async function cargarColaOffline() {
    try {
      ventasPendientesOffline.value = await obtenerVentasPendientes()
      return ventasPendientesOffline.value
    } catch (err) {
      console.warn('[CartStore] No se pudo leer la cola offline de IndexedDB:', err)
      return []
    }
  }

  async function sincronizarColaOffline() {
    if (sincronizandoOffline.value) {
      return { sincronizadas: 0, fallidas: 0, errores: [] }
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { sincronizadas: 0, fallidas: 0, errores: [] }
    }

    sincronizandoOffline.value = true
    try {
      const resultado = await sincronizarVentasPendientes()
      await cargarColaOffline()

      if (resultado.sincronizadas > 0) {
        const inventoryStore = useInventoryStore()
        try {
          await inventoryStore.cargarProductos()
        } catch (invErr) {
          console.warn('[CartStore] Sincronizado, pero falló recarga de inventario:', invErr)
        }
      }

      return resultado
    } finally {
      sincronizandoOffline.value = false
    }
  }

  if (typeof window !== 'undefined' && !listenerOnlineRegistrado) {
    listenerOnlineRegistrado = true
    window.addEventListener('online', () => {
      sincronizarColaOffline().catch((err) => {
        console.warn('[CartStore] Error en sincronización automática al volver online:', err)
      })
    })
  }

  async function procesarVenta({ metodo_pago, cuenta_destino_id }) {
    if (items.value.length === 0) {
      throw new Error('Agrega al menos un producto al carrito antes de cobrar.')
    }

    const authStore = useAuthStore()
    const inventoryStore = useInventoryStore()
    iniciarSolicitud()

    try {
      const payloadItems = items.value.map((i) => ({
        producto_id: i.producto_id,
        cantidad: Number(i.cantidad),
        precio_final: Number(i.precio_final),
      }))

      const payloadRpc = {
        p_cliente_id: clienteSeleccionado.value?.id || null,
        p_cuenta_destino: metodo_pago === 'CREDITO_FIADO' ? null : cuenta_destino_id,
        p_metodo_pago: metodo_pago,
        p_items: payloadItems,
        p_usuario_id: authStore.user?.id ?? null,
      }

      // Modo Offline-First: encolar en IndexedDB sin bloquear al cajero
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const subtotalSnap = Number(subtotalBruto.value.toFixed(2))
        const ivaSnap = Number(totalIvaEstimado.value.toFixed(2))
        const totalSnap = Number(totalAPagar.value.toFixed(2))
        const gananciaSnap = Number(gananciaNetaEstimada.value.toFixed(2))
        const cedidoSnap = Number(dineroCedidoTotal.value.toFixed(2))
        const itemsSnap = items.value.map((i) => ({ ...i }))
        const clienteSnap = clienteSeleccionado.value
          ? { ...clienteSeleccionado.value }
          : {
              nombre_completo: 'CONSUMIDOR FINAL',
              numero_documento: DOCUMENTO_CONSUMIDOR_FINAL,
              telefono: null,
            }

        const registroOffline = await encolarVentaOffline(payloadRpc, {
          total_estimado: totalSnap,
          cliente_nombre: clienteSnap.nombre_completo,
          metodo_pago,
          cantidad_items: itemsSnap.length,
          usuario_nombre: authStore.perfil?.nombre || 'Mostrador',
          items_detalle: itemsSnap.map((i) => ({
            nombre: i.nombre,
            cantidad: i.cantidad,
            unidad_medida: i.unidad_medida,
            precio_final: i.precio_final,
          })),
        })

        // Descuento visual inmediato en caché local (IndexedDB) y en estado en memoria
        try {
          await descontarStockCacheLocal(payloadItems)
        } catch (cacheErr) {
          console.warn('[CartStore] No se pudo actualizar stock en caché local:', cacheErr)
        }

        for (const vendido of payloadItems) {
          const prod = inventoryStore.productos.find((p) => p.id === vendido.producto_id)
          if (prod) {
            prod.stock_actual = Math.max(
              0,
              Number(((Number(prod.stock_actual) || 0) - vendido.cantidad).toFixed(3))
            )
          }
        }

        await cargarColaOffline()

        const ticketOffline = {
          id: registroOffline.uuid_local,
          uuid_local: registroOffline.uuid_local,
          es_offline: true,
          numero_ticket: 'OFFLINE (Pendiente de sincronización)',
          cliente_id: payloadRpc.p_cliente_id,
          usuario_id: payloadRpc.p_usuario_id,
          cuenta_destino_id: payloadRpc.p_cuenta_destino,
          metodo_pago,
          subtotal: subtotalSnap,
          total_iva: ivaSnap,
          total_venta: totalSnap,
          ganancia_real_total: gananciaSnap,
          dinero_cedido_negociacion: cedidoSnap,
          exportado_siigo: false,
          fecha_venta: registroOffline.fecha_creacion,
          clientes: {
            nombre_completo: clienteSnap.nombre_completo,
            numero_documento: clienteSnap.numero_documento,
            telefono: clienteSnap.telefono ?? null,
          },
          cuentas_bancarias: null,
          perfiles_usuarios: {
            nombre: authStore.perfil?.nombre || 'Mostrador',
          },
          detalle_ventas: itemsSnap.map((i) => ({
            id: `${registroOffline.uuid_local}-${i.producto_id}`,
            cantidad: i.cantidad,
            costo_historico: i.costo_compra,
            precio_base_catalogo: i.precio_base,
            precio_final_negociado: i.precio_final,
            margen_obtenido_porcentaje:
              i.costo_compra > 0 ? ((i.precio_final - i.costo_compra) / i.costo_compra) * 100 : 0,
            perdida_vs_precio_base: Math.max(i.precio_base - i.precio_final, 0) * i.cantidad,
            productos: {
              nombre: i.nombre,
              sku: i.sku,
              unidad_medida: i.unidad_medida,
              porcentaje_iva: i.porcentaje_iva,
            },
          })),
        }

        vaciarCarrito()
        return ticketOffline
      }

      const { data: ventaId, error: rpcError } = await supabase.rpc(
        'rpc_registrar_venta',
        payloadRpc
      )

      if (rpcError) {
        throw rpcError
      }

      const { data: ventaCreada, error: fetchError } = await supabase
        .from('ventas')
        .select(`
          id,
          numero_ticket,
          cliente_id,
          usuario_id,
          cuenta_destino_id,
          metodo_pago,
          subtotal,
          total_iva,
          total_venta,
          ganancia_real_total,
          dinero_cedido_negociacion,
          exportado_siigo,
          fecha_venta,
          clientes (
            nombre_completo,
            numero_documento,
            telefono
          ),
          cuentas_bancarias (
            nombre,
            tipo
          ),
          perfiles_usuarios (
            nombre
          ),
          detalle_ventas (
            id,
            cantidad,
            costo_historico,
            precio_base_catalogo,
            precio_final_negociado,
            margen_obtenido_porcentaje,
            perdida_vs_precio_base,
            productos (
              nombre,
              sku,
              unidad_medida,
              porcentaje_iva
            )
          )
        `)
        .eq('id', ventaId)
        .single()

      if (fetchError) {
        throw fetchError
      }

      try {
        const mensaje = construirMensajeVentaTelegram(ventaCreada)
        await enviarNotificacionTelegram(mensaje)
      } catch (tgErr) {
        console.warn('[CartStore] Venta registrada, pero falló notificación Telegram:', tgErr)
      }

      vaciarCarrito()
      await inventoryStore.cargarProductos()

      return ventaCreada
    } catch (err) {
      error.value = err?.message || 'No se pudo procesar la venta.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function cargarHistorialYCartera() {
    iniciarSolicitud()
    try {
      const { data, error: sbError } = await supabase
        .from('ventas')
        .select(`
          id,
          numero_ticket,
          cliente_id,
          usuario_id,
          cuenta_destino_id,
          metodo_pago,
          subtotal,
          total_iva,
          total_venta,
          ganancia_real_total,
          dinero_cedido_negociacion,
          exportado_siigo,
          fecha_venta,
          clientes (
            nombre_completo,
            numero_documento,
            telefono,
            cupo_credito
          ),
          cuentas_bancarias (
            nombre
          ),
          perfiles_usuarios (
            nombre
          ),
          detalle_ventas (
            id,
            cantidad,
            precio_final_negociado,
            productos (
              nombre,
              unidad_medida
            )
          ),
          abonos_cartera (
            id,
            monto_abonado,
            fecha_abono,
            cuentas_bancarias (
              nombre
            )
          )
        `)
        .order('fecha_venta', { ascending: false })
        .limit(100)

      if (sbError) {
        throw sbError
      }

      ventasHistorial.value = data ?? []
      return ventasHistorial.value
    } catch (err) {
      error.value = err?.message || 'No se pudo cargar el historial de ventas y cartera.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function registrarAbono({ venta_id, cuenta_destino_id, monto }) {
    const authStore = useAuthStore()
    iniciarSolicitud()
    try {
      const { data, error: rpcError } = await supabase.rpc('rpc_registrar_abono', {
        p_venta_id: venta_id,
        p_cuenta_destino: cuenta_destino_id,
        p_monto: Number(monto),
        p_usuario_id: authStore.user?.id ?? null,
      })

      if (rpcError) {
        throw rpcError
      }

      await cargarHistorialYCartera()
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo registrar el abono a cartera.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function anularVenta({ venta_id, motivo }) {
    const authStore = useAuthStore()
    const inventoryStore = useInventoryStore()
    iniciarSolicitud()
    try {
      const { error: rpcError } = await supabase.rpc('rpc_anular_venta', {
        p_venta_id: venta_id,
        p_motivo: String(motivo ?? '').trim(),
        p_usuario_id: authStore.user?.id ?? null,
      })

      if (rpcError) {
        throw rpcError
      }

      await Promise.all([cargarHistorialYCartera(), inventoryStore.cargarProductos()])
    } catch (err) {
      error.value = err?.message || 'No se pudo anular la venta.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  return {
    items,
    clienteSeleccionado,
    clientes,
    ventasHistorial,
    ventasPendientesOffline,
    sincronizandoOffline,
    loading,
    error,
    subtotalBruto,
    totalIvaEstimado,
    totalAPagar,
    dineroCedidoTotal,
    gananciaNetaEstimada,
    itemsBajoPrecioPiso,
    requierePinAdmin,
    agregarProducto,
    actualizarCantidad,
    actualizarPrecioNegociado,
    eliminarItem,
    vaciarCarrito,
    cargarClientes,
    crearClienteRapido,
    verificarPinAdmin,
    obtenerDeudaCliente,
    procesarVenta,
    cargarColaOffline,
    sincronizarColaOffline,
    cargarHistorialYCartera,
    registrarAbono,
    anularVenta,
  }
})
