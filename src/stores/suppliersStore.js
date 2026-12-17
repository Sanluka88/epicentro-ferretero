import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'
import { enviarNotificacionTelegram } from '@/services/telegram'
import { useAuthStore } from '@/stores/authStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP } from '@/utils/formatters'

const PROVEEDORES_BUCKET = 'proveedores-docs'

export const useSuppliersStore = defineStore('suppliers', () => {
  const proveedores = ref([])
  const compras = ref([])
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

  const comprasPendientes = computed(() =>
    compras.value.filter((compra) => compra.estado_pago === 'PENDIENTE_TRANSFERENCIA')
  )

  const totalPorPagar = computed(() =>
    comprasPendientes.value.reduce(
      (acumulado, compra) => acumulado + (Number(compra.total_pagado) || 0),
      0
    )
  )

  const comprasPendientesCount = computed(() => comprasPendientes.value.length)

  async function cargarProveedores() {
    iniciarSolicitud()
    try {
      const { data, error: sbError } = await supabase
        .from('proveedores')
        .select(
          'id, razon_social, nit, telefono, email, banco_nombre, tipo_cuenta, numero_cuenta, titular_cuenta, documentos_legales, creado_en'
        )
        .order('razon_social', { ascending: true })

      if (sbError) {
        throw sbError
      }

      proveedores.value = (data ?? []).map((prov) => ({
        ...prov,
        documentos_legales: Array.isArray(prov.documentos_legales)
          ? prov.documentos_legales
          : [],
      }))
      return proveedores.value
    } catch (err) {
      error.value = err?.message || 'No se pudieron cargar los proveedores.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function cargarCompras() {
    iniciarSolicitud()
    try {
      const { data, error: sbError } = await supabase
        .from('compras_proveedores')
        .select(`
          id,
          proveedor_id,
          cuenta_origen_id,
          numero_factura_proveedor,
          total_pagado,
          estado_pago,
          notificado_telegram,
          usuario_id,
          fecha_compra,
          proveedores (
            razon_social,
            nit,
            banco_nombre,
            tipo_cuenta,
            numero_cuenta,
            titular_cuenta
          ),
          cuentas_bancarias (
            nombre
          ),
          perfiles_usuarios (
            nombre
          ),
          detalle_compras (
            id,
            cantidad,
            costo_unitario_compra,
            productos (
              nombre,
              sku,
              unidad_medida
            )
          )
        `)
        .order('fecha_compra', { ascending: false })

      if (sbError) {
        throw sbError
      }

      compras.value = data ?? []
      return compras.value
    } catch (err) {
      error.value = err?.message || 'No se pudieron cargar las órdenes de compra.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function cargarProductosActivos() {
    const { data, error: sbError } = await supabase
      .from('productos')
      .select('id, sku, nombre, unidad_medida, stock_actual, costo_compra_actual')
      .eq('activo', true)
      .order('nombre', { ascending: true })

    if (sbError) {
      throw sbError
    }

    return data ?? []
  }

  async function guardarProveedor(payload, id = null) {
    iniciarSolicitud()
    try {
      const registro = {
        razon_social: String(payload.razon_social ?? '').trim(),
        nit: String(payload.nit ?? '').trim(),
        telefono: payload.telefono ? String(payload.telefono).trim() : null,
        email: payload.email ? String(payload.email).trim() : null,
        banco_nombre: payload.banco_nombre ? String(payload.banco_nombre).trim() : null,
        tipo_cuenta: payload.tipo_cuenta ? String(payload.tipo_cuenta).trim() : null,
        numero_cuenta: payload.numero_cuenta ? String(payload.numero_cuenta).trim() : null,
        titular_cuenta: payload.titular_cuenta ? String(payload.titular_cuenta).trim() : null,
      }

      if (payload.documentos_legales !== undefined) {
        registro.documentos_legales = Array.isArray(payload.documentos_legales)
          ? payload.documentos_legales
          : []
      } else if (!id) {
        registro.documentos_legales = []
      }

      let data
      if (id) {
        const { data: updated, error: sbError } = await supabase
          .from('proveedores')
          .update(registro)
          .eq('id', id)
          .select(
            'id, razon_social, nit, telefono, email, banco_nombre, tipo_cuenta, numero_cuenta, titular_cuenta, documentos_legales, creado_en'
          )
          .single()

        if (sbError) throw sbError
        data = updated
      } else {
        const { data: inserted, error: sbError } = await supabase
          .from('proveedores')
          .insert(registro)
          .select(
            'id, razon_social, nit, telefono, email, banco_nombre, tipo_cuenta, numero_cuenta, titular_cuenta, documentos_legales, creado_en'
          )
          .single()

        if (sbError) throw sbError
        data = inserted
      }

      await cargarProveedores()
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo guardar la información del proveedor.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function obtenerDocumentosActuales(proveedorId) {
    const enMemoria = proveedores.value.find((p) => p.id === proveedorId)
    if (enMemoria && Array.isArray(enMemoria.documentos_legales)) {
      return enMemoria.documentos_legales
    }

    const { data, error: sbError } = await supabase
      .from('proveedores')
      .select('documentos_legales')
      .eq('id', proveedorId)
      .single()

    if (sbError) throw sbError
    return Array.isArray(data?.documentos_legales) ? data.documentos_legales : []
  }

  async function subirDocumentoLegal(proveedorId, file) {
    if (!proveedorId || !file) {
      throw new Error('Selecciona un proveedor y un archivo válido.')
    }

    iniciarSolicitud()
    try {
      const nombreLimpio = file.name.replace(/[/\\]/g, '_')
      const path = `${proveedorId}/${Date.now()}_${nombreLimpio}`

      const { error: uploadError } = await supabase.storage
        .from(PROVEEDORES_BUCKET)
        .upload(path, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type || undefined,
        })

      if (uploadError) {
        throw uploadError
      }

      const docsActuales = await obtenerDocumentosActuales(proveedorId)
      const nuevosDocs = [
        ...docsActuales,
        {
          nombre: file.name,
          url: path,
        },
      ]

      const { error: updateError } = await supabase
        .from('proveedores')
        .update({ documentos_legales: nuevosDocs })
        .eq('id', proveedorId)

      if (updateError) {
        await supabase.storage.from(PROVEEDORES_BUCKET).remove([path])
        throw updateError
      }

      await cargarProveedores()
      return nuevosDocs
    } catch (err) {
      error.value = err?.message || 'No se pudo subir el documento legal.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function eliminarDocumentoLegal(proveedorId, docPath) {
    if (!proveedorId || !docPath) {
      throw new Error('Ruta de documento inválida.')
    }

    iniciarSolicitud()
    try {
      const { error: removeError } = await supabase.storage
        .from(PROVEEDORES_BUCKET)
        .remove([docPath])

      if (removeError) {
        throw removeError
      }

      const docsActuales = await obtenerDocumentosActuales(proveedorId)
      const nuevosDocs = docsActuales.filter((doc) => doc.url !== docPath)

      const { error: updateError } = await supabase
        .from('proveedores')
        .update({ documentos_legales: nuevosDocs })
        .eq('id', proveedorId)

      if (updateError) {
        throw updateError
      }

      await cargarProveedores()
      return nuevosDocs
    } catch (err) {
      error.value = err?.message || 'No se pudo eliminar el documento legal.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function obtenerUrlFirmadaDoc(path) {
    if (!path) {
      throw new Error('La ruta del documento es obligatoria.')
    }

    const { data, error: sbError } = await supabase.storage
      .from(PROVEEDORES_BUCKET)
      .createSignedUrl(path, 3600)

    if (sbError) {
      throw sbError
    }

    return data.signedUrl
  }

  async function obtenerResumenProveedorParaTelegram(proveedorId) {
    const enMemoria = proveedores.value.find((p) => p.id === proveedorId)
    if (enMemoria) return enMemoria

    const { data } = await supabase
      .from('proveedores')
      .select('razon_social, nit, banco_nombre, tipo_cuenta, numero_cuenta, titular_cuenta')
      .eq('id', proveedorId)
      .single()

    return data ?? null
  }

  function construirMensajeOrdenTransferencia({ proveedor, numeroFactura, totalCompra }) {
    const lineas = [
      '📦 *NUEVA COMPRA A PROVEEDOR - ORDEN DE TRANSFERENCIA*',
      `🏢 *Proveedor:* ${proveedor?.razon_social || 'No especificado'}`,
      `🪪 *NIT:* ${proveedor?.nit || 'N/A'}`,
      `🧾 *Factura:* ${numeroFactura || 'Sin número'}`,
      `💰 *Total a transferir:* ${formatearCOP(totalCompra)}`,
      '',
      '🏦 *Datos Bancarios para Transferencia:*',
      `• *Banco:* ${proveedor?.banco_nombre || 'No registrado'}`,
      `• *Tipo:* ${proveedor?.tipo_cuenta || 'No registrado'}`,
      `• *Cuenta:* ${proveedor?.numero_cuenta || 'No registrada'}`,
      `• *Titular:* ${proveedor?.titular_cuenta || 'No registrado'}`,
    ]

    return lineas.join('\n')
  }

  async function registrarCompra({
    proveedor_id,
    cuenta_origen,
    numero_factura,
    items,
    notificarTelegram = true,
  }) {
    const authStore = useAuthStore()
    iniciarSolicitud()
    try {
      const itemsNormalizados = (items ?? []).map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
        costo_unitario: Number(item.costo_unitario),
      }))

      const { data: compraId, error: rpcError } = await supabase.rpc('rpc_registrar_compra', {
        p_proveedor_id: proveedor_id,
        p_cuenta_origen: cuenta_origen || null,
        p_numero_factura: numero_factura?.trim() || null,
        p_items: itemsNormalizados,
        p_usuario_id: authStore.user?.id ?? null,
      })

      if (rpcError) {
        throw rpcError
      }

      let telegramEnviado = false
      let telegramError = null

      if (notificarTelegram) {
        try {
          const proveedor = await obtenerResumenProveedorParaTelegram(proveedor_id)
          const totalCompra = itemsNormalizados.reduce(
            (sum, it) => sum + it.cantidad * it.costo_unitario,
            0
          )
          const mensaje = construirMensajeOrdenTransferencia({
            proveedor,
            numeroFactura: numero_factura?.trim(),
            totalCompra,
          })

          await enviarNotificacionTelegram(mensaje)

          await supabase
            .from('compras_proveedores')
            .update({ notificado_telegram: true })
            .eq('id', compraId)

          telegramEnviado = true
        } catch (tgErr) {
          telegramError = tgErr?.message || 'No se pudo enviar la alerta por Telegram.'
          console.warn('[SuppliersStore] Compra guardada, pero falló Telegram:', tgErr)
        }
      }

      await cargarCompras()
      return { compraId, telegramEnviado, telegramError }
    } catch (err) {
      error.value = err?.message || 'No se pudo registrar la compra al proveedor.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function pagarCompra({ compra_id, cuenta_origen }) {
    const treasuryStore = useTreasuryStore()
    iniciarSolicitud()
    try {
      const { error: rpcError } = await supabase.rpc('rpc_pagar_compra', {
        p_compra_id: compra_id,
        p_cuenta_origen: cuenta_origen,
      })

      if (rpcError) {
        throw rpcError
      }

      await Promise.all([cargarCompras(), treasuryStore.cargarCuentas()])
    } catch (err) {
      error.value = err?.message || 'No se pudo confirmar el pago de la compra.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  return {
    proveedores,
    compras,
    loading,
    error,
    totalPorPagar,
    comprasPendientesCount,
    cargarProveedores,
    cargarCompras,
    cargarProductosActivos,
    guardarProveedor,
    subirDocumentoLegal,
    eliminarDocumentoLegal,
    obtenerUrlFirmadaDoc,
    registrarCompra,
    pagarCompra,
  }
})
