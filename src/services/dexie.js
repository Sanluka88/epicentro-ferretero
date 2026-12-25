import Dexie from 'dexie'
import { supabase } from '@/services/supabase'

export const db = new Dexie('FerreteriaERP_Offline')

db.version(1).stores({
  ventas_pendientes: '++id, uuid_local, fecha_creacion, estado, total_estimado, payload',
  catalogo_cache:
    'id, sku, nombre, unidad_medida, stock_actual, precio_venta_base, costo_compra_actual, margen_minimo_porcentaje, porcentaje_iva',
})

function generarUuidLocal() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Encola una venta en IndexedDB cuando el navegador se encuentra sin conexión.
 *
 * @param {object} payloadVenta - Parámetros exactos esperados por `rpc_registrar_venta`.
 * @param {object} [resumenVisual={}] - Metadatos legibles para UI (total_estimado, cliente, metodo_pago, cantidad_items, etc.).
 * @returns {Promise<object>} Registro persistido en `ventas_pendientes`.
 */
export async function encolarVentaOffline(payloadVenta, resumenVisual = {}) {
  const registro = {
    uuid_local: generarUuidLocal(),
    fecha_creacion: new Date().toISOString(),
    estado: 'PENDIENTE',
    total_estimado: Number(resumenVisual.total_estimado) || 0,
    payload: payloadVenta,
    resumen: {
      cliente_nombre: resumenVisual.cliente_nombre || 'CONSUMIDOR FINAL',
      metodo_pago: payloadVenta?.p_metodo_pago || resumenVisual.metodo_pago || 'EFECTIVO',
      cantidad_items:
        Number(resumenVisual.cantidad_items) || (payloadVenta?.p_items?.length ?? 0),
      usuario_nombre: resumenVisual.usuario_nombre || 'Mostrador',
      items_detalle: resumenVisual.items_detalle ?? [],
    },
    ultimo_error: null,
  }

  const id = await db.ventas_pendientes.add(registro)
  return { ...registro, id }
}

/**
 * Lista todas las ventas en cola con estado 'PENDIENTE' (más recientes primero).
 */
export async function obtenerVentasPendientes() {
  const pendientes = await db.ventas_pendientes
    .where('estado')
    .equals('PENDIENTE')
    .toArray()

  return pendientes.sort((a, b) =>
    String(b.fecha_creacion || '').localeCompare(String(a.fecha_creacion || ''))
  )
}

/**
 * Sincroniza todas las ventas pendientes en IndexedDB contra Supabase vía `rpc_registrar_venta`.
 *
 * @returns {Promise<{ sincronizadas: number, fallidas: number, errores: Array<{ id: number, uuid_local: string, mensaje: string }> }>}
 */
export async function sincronizarVentasPendientes() {
  const pendientes = await db.ventas_pendientes
    .where('estado')
    .equals('PENDIENTE')
    .toArray()

  let sincronizadas = 0
  let fallidas = 0
  const errores = []

  if (pendientes.length === 0) {
    return { sincronizadas, fallidas, errores }
  }

  // Sincronizar en orden cronológico (FIFO) para respetar la secuencia de stock
  pendientes.sort((a, b) =>
    String(a.fecha_creacion || '').localeCompare(String(b.fecha_creacion || ''))
  )

  for (const venta of pendientes) {
    try {
      const { data: ventaIdRemota, error: rpcError } = await supabase.rpc(
        'rpc_registrar_venta',
        venta.payload
      )

      if (rpcError) {
        throw rpcError
      }

      await db.ventas_pendientes.update(venta.id, {
        estado: 'SINCRONIZADA',
        venta_id_remota: ventaIdRemota ?? null,
        fecha_sincronizacion: new Date().toISOString(),
        ultimo_error: null,
      })

      sincronizadas += 1
    } catch (err) {
      const mensaje = err?.message || 'Error desconocido al sincronizar venta.'
      fallidas += 1
      errores.push({
        id: venta.id,
        uuid_local: venta.uuid_local,
        mensaje,
      })

      await db.ventas_pendientes.update(venta.id, {
        ultimo_error: mensaje,
      })
    }
  }

  return { sincronizadas, fallidas, errores }
}

/**
 * Guarda una copia local de los productos activos en `catalogo_cache` para operar offline.
 *
 * @param {Array<object>} productos
 */
export async function actualizarCacheCatalogo(productos = []) {
  const activos = (Array.isArray(productos) ? productos : [])
    .filter((p) => p && p.activo !== false)
    .map((p) => ({
      id: p.id,
      sku: p.sku ?? '',
      nombre: p.nombre ?? '',
      descripcion: p.descripcion ?? null,
      foto_url: p.foto_url ?? null,
      unidad_medida: p.unidad_medida ?? 'UNIDAD',
      stock_actual: Number(p.stock_actual) || 0,
      stock_minimo: Number(p.stock_minimo) || 0,
      precio_venta_base: Number(p.precio_venta_base) || 0,
      costo_compra_actual: Number(p.costo_compra_actual) || 0,
      margen_minimo_porcentaje: Number(p.margen_minimo_porcentaje) || 0,
      porcentaje_iva: Number(p.porcentaje_iva) || 0,
      codigo_siigo: p.codigo_siigo ?? null,
      activo: true,
    }))

  await db.transaction('rw', db.catalogo_cache, async () => {
    await db.catalogo_cache.clear()
    if (activos.length > 0) {
      await db.catalogo_cache.bulkPut(activos)
    }
  })

  return activos.length
}

/**
 * Obtiene el catálogo local desde IndexedDB.
 */
export async function obtenerCacheCatalogo() {
  return db.catalogo_cache.orderBy('nombre').toArray()
}

/**
 * Descuenta visualmente en `catalogo_cache` las cantidades vendidas en modo offline.
 *
 * @param {Array<{ producto_id: string, cantidad: number }>} itemsVendidos
 */
export async function descontarStockCacheLocal(itemsVendidos = []) {
  if (!Array.isArray(itemsVendidos) || itemsVendidos.length === 0) return

  await db.transaction('rw', db.catalogo_cache, async () => {
    for (const item of itemsVendidos) {
      const producto = await db.catalogo_cache.get(item.producto_id)
      if (!producto) continue
      const nuevoStock = Math.max(
        0,
        Number(((Number(producto.stock_actual) || 0) - (Number(item.cantidad) || 0)).toFixed(3))
      )
      await db.catalogo_cache.update(item.producto_id, { stock_actual: nuevoStock })
    }
  })
}
