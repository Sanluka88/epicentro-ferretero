import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'
import { actualizarCacheCatalogo, obtenerCacheCatalogo } from '@/services/dexie'

const PRODUCTOS_BUCKET = 'productos-fotos'

const COLUMNAS_PRODUCTOS =
  'id, sku, nombre, descripcion, foto_url, unidad_medida, stock_actual, stock_minimo, costo_compra_actual, precio_venta_base, margen_minimo_porcentaje, porcentaje_iva, codigo_siigo, activo, creado_en'

export const UNIDADES_MEDIDA = [
  'UNIDAD',
  'BULTO',
  'KG',
  'LT',
  'ML',
  'M',
  'M2',
  'M3',
]

export const useInventoryStore = defineStore('inventory', () => {
  const productos = ref([])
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

  const productosActivos = computed(() =>
    productos.value.filter((producto) => producto.activo === true)
  )

  const productosStockBajo = computed(() =>
    productosActivos.value.filter(
      (producto) => Number(producto.stock_actual) <= Number(producto.stock_minimo)
    )
  )

  const valorTotalInventario = computed(() =>
    productosActivos.value.reduce((total, producto) => {
      const stock = Number(producto.stock_actual) || 0
      const costo = Number(producto.costo_compra_actual) || 0
      return total + stock * costo
    }, 0)
  )

  async function cargarProductos() {
    iniciarSolicitud()
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cacheLocal = await obtenerCacheCatalogo()
        productos.value = cacheLocal
        return productos.value
      }

      const { data, error: sbError } = await supabase
        .from('productos')
        .select(COLUMNAS_PRODUCTOS)
        .order('nombre', { ascending: true })

      if (sbError) {
        throw sbError
      }

      productos.value = data ?? []

      actualizarCacheCatalogo(productos.value).catch((cacheErr) => {
        console.warn('[InventoryStore] No se pudo actualizar el caché offline de productos:', cacheErr)
      })

      return productos.value
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cacheLocal = await obtenerCacheCatalogo()
        productos.value = cacheLocal
        return productos.value
      }
      error.value = err?.message || 'No se pudo cargar el catálogo de productos.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function subirFotoProducto(file, sku) {
    if (!file) {
      throw new Error('Debes seleccionar un archivo de imagen válido.')
    }

    const skuLimpio = String(sku || 'producto')
      .trim()
      .replace(/[/\\]/g, '_')
    const nombreArchivo = String(file.name || 'imagen')
      .trim()
      .replace(/[/\\]/g, '_')
    const path = `${skuLimpio}_${Date.now()}_${nombreArchivo}`

    const { error: uploadError } = await supabase.storage
      .from(PRODUCTOS_BUCKET)
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined,
      })

    if (uploadError) {
      throw uploadError
    }

    const { data } = supabase.storage.from(PRODUCTOS_BUCKET).getPublicUrl(path)
    return data.publicUrl
  }

  async function guardarProducto(payload, id = null) {
    iniciarSolicitud()
    try {
      let fotoUrl = payload.foto_url ? String(payload.foto_url).trim() : null

      if (payload.file) {
        fotoUrl = await subirFotoProducto(payload.file, payload.sku)
      }

      const registro = {
        sku: String(payload.sku ?? '').trim(),
        nombre: String(payload.nombre ?? '').trim(),
        descripcion: payload.descripcion ? String(payload.descripcion).trim() : null,
        foto_url: fotoUrl,
        unidad_medida: payload.unidad_medida || 'UNIDAD',
        stock_actual: Number((Number(payload.stock_actual) || 0).toFixed(3)),
        stock_minimo: Number((Number(payload.stock_minimo ?? 5) || 0).toFixed(3)),
        costo_compra_actual: Number((Number(payload.costo_compra_actual) || 0).toFixed(2)),
        precio_venta_base: Number((Number(payload.precio_venta_base) || 0).toFixed(2)),
        margen_minimo_porcentaje: Number(
          (Number(payload.margen_minimo_porcentaje ?? 10) || 0).toFixed(2)
        ),
        porcentaje_iva: Number(payload.porcentaje_iva ?? 0),
        codigo_siigo: payload.codigo_siigo ? String(payload.codigo_siigo).trim() : null,
        activo: payload.activo !== undefined ? Boolean(payload.activo) : true,
      }

      let data
      if (id) {
        const { data: updated, error: sbError } = await supabase
          .from('productos')
          .update(registro)
          .eq('id', id)
          .select(COLUMNAS_PRODUCTOS)
          .single()

        if (sbError) throw sbError
        data = updated
      } else {
        const { data: inserted, error: sbError } = await supabase
          .from('productos')
          .insert(registro)
          .select(COLUMNAS_PRODUCTOS)
          .single()

        if (sbError) throw sbError
        data = inserted
      }

      await cargarProductos()
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo guardar el producto.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function toggleEstadoProducto(id, activo) {
    iniciarSolicitud()
    try {
      const nuevoEstado = Boolean(activo)
      const { data, error: sbError } = await supabase
        .from('productos')
        .update({ activo: nuevoEstado })
        .eq('id', id)
        .select(COLUMNAS_PRODUCTOS)
        .single()

      if (sbError) {
        throw sbError
      }

      const indice = productos.value.findIndex((producto) => producto.id === id)
      if (indice !== -1) {
        productos.value[indice] = data
      }

      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo cambiar el estado del producto.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  return {
    productos,
    loading,
    error,
    productosActivos,
    productosStockBajo,
    valorTotalInventario,
    cargarProductos,
    subirFotoProducto,
    guardarProducto,
    toggleEstadoProducto,
  }
})
