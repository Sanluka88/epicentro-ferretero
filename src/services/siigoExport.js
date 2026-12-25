import * as XLSX from 'xlsx'

const DOCUMENTO_CONSUMIDOR_FINAL = '222222222222'

/**
 * Convierte una fecha ISO o Date al formato YYYY-MM-DD en zona horaria local.
 */
export function formatearFechaYYYYMMDD(fechaInput) {
  if (!fechaInput) return ''
  const fecha = fechaInput instanceof Date ? fechaInput : new Date(fechaInput)
  if (Number.isNaN(fecha.getTime())) return ''

  const anio = fecha.getFullYear()
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

/**
 * Calcula métricas de rotación de los últimos 30 días por producto.
 * Reutilizable tanto en la UI de ReportsView como en el Excel de auditoría IA.
 *
 * @param {Array<object>} productos
 * @param {Array<object>} ventas30Dias - Ventas con `detalle_ventas` anidado.
 * @returns {Array<object>}
 */
export function calcularRotacionProductos(productos = [], ventas30Dias = []) {
  const vendidasPorProducto = new Map()

  for (const venta of ventas30Dias) {
    const detalles = Array.isArray(venta.detalle_ventas) ? venta.detalle_ventas : []
    for (const det of detalles) {
      const prodId = det.producto_id || det.productos?.id
      if (!prodId) continue
      const acumulado = vendidasPorProducto.get(prodId) || 0
      vendidasPorProducto.set(prodId, acumulado + (Number(det.cantidad) || 0))
    }
  }

  return (productos ?? [])
    .filter((p) => p && p.activo !== false)
    .map((producto) => {
      const stockActual = Number(producto.stock_actual) || 0
      const stockMinimo = Number(producto.stock_minimo) || 0
      const vendidas30d = Number((vendidasPorProducto.get(producto.id) || 0).toFixed(3))
      const promedioDiario = Number((vendidas30d / 30).toFixed(3))
      const diasInventario =
        promedioDiario > 0 ? Number((stockActual / promedioDiario).toFixed(1)) : null

      let alerta = 'SALUDABLE'
      if (diasInventario !== null && diasInventario < 7) {
        alerta = 'CRÍTICO (< 7 días)'
      } else if (stockActual <= stockMinimo) {
        alerta = 'STOCK BAJO'
      } else if (vendidas30d === 0) {
        alerta = 'SIN ROTACIÓN'
      }

      return {
        id: producto.id,
        sku: producto.sku || '',
        nombre: producto.nombre || '',
        unidad_medida: producto.unidad_medida || 'UNIDAD',
        stock_actual: stockActual,
        stock_minimo: stockMinimo,
        costo_compra_actual: Number(producto.costo_compra_actual) || 0,
        precio_venta_base: Number(producto.precio_venta_base) || 0,
        vendidas_30d: vendidas30d,
        promedio_diario: promedioDiario,
        dias_inventario: diasInventario,
        es_critico_7d: diasInventario !== null && diasInventario < 7,
        alerta,
      }
    })
    .sort((a, b) => {
      // Priorizar productos con menos días estimados de inventario primero
      const diasA = a.dias_inventario ?? Number.POSITIVE_INFINITY
      const diasB = b.dias_inventario ?? Number.POSITIVE_INFINITY
      if (diasA !== diasB) return diasA - diasB
      return b.vendidas_30d - a.vendidas_30d
    })
}

/**
 * Genera y descarga un archivo Excel (.xlsx) con el formato estándar de Siigo Web.
 *
 * @param {Array<object>} ventas - Ventas con `clientes`, `detalle_ventas` y `productos`.
 * @param {object} [opciones={}] - `{ fechaInicio?: string, fechaFin?: string }` en formato YYYY-MM-DD.
 * @returns {{ nombreArchivo: string, filasExportadas: number }}
 */
export function generarExcelSiigo(ventas = [], opciones = {}) {
  const filas = []
  const fechasValidas = []

  for (const venta of ventas) {
    const fechaFormateada = formatearFechaYYYYMMDD(venta.fecha_venta)
    if (fechaFormateada) {
      fechasValidas.push(fechaFormateada)
    }

    const identificacionTercero =
      venta.clientes?.numero_documento || DOCUMENTO_CONSUMIDOR_FINAL
    const detalles = Array.isArray(venta.detalle_ventas) ? venta.detalle_ventas : []

    for (const det of detalles) {
      const producto = det.productos || {}
      filas.push({
        'Tipo de comprobante': 'FV-1',
        Consecutivo: venta.numero_ticket,
        'Fecha elaboración': fechaFormateada,
        'Identificación tercero': identificacionTercero,
        'Código producto': producto.codigo_siigo || producto.sku || '',
        Descripción: producto.nombre || '',
        Cantidad: Number(det.cantidad) || 0,
        'Valor unitario base': Number(det.precio_final_negociado) || 0,
        'Código impuesto': Number(producto.porcentaje_iva ?? 0),
        'Forma de pago': venta.metodo_pago || 'EFECTIVO',
      })
    }
  }

  if (filas.length === 0) {
    throw new Error('No hay ítems de ventas para exportar en el rango seleccionado.')
  }

  const fechasOrdenadas = [...fechasValidas].sort()
  const hoy = formatearFechaYYYYMMDD(new Date())
  const fechaInicio = opciones.fechaInicio || fechasOrdenadas[0] || hoy
  const fechaFin = opciones.fechaFin || fechasOrdenadas[fechasOrdenadas.length - 1] || hoy
  const nombreArchivo = `siigo_ventas_${fechaInicio}_${fechaFin}.xlsx`

  const hoja = XLSX.utils.json_to_sheet(filas)
  hoja['!cols'] = [
    { wch: 20 }, // Tipo de comprobante
    { wch: 13 }, // Consecutivo
    { wch: 17 }, // Fecha elaboración
    { wch: 22 }, // Identificación tercero
    { wch: 18 }, // Código producto
    { wch: 36 }, // Descripción
    { wch: 12 }, // Cantidad
    { wch: 20 }, // Valor unitario base
    { wch: 16 }, // Código impuesto
    { wch: 18 }, // Forma de pago
  ]

  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, 'Facturas_Siigo')
  XLSX.writeFile(libro, nombreArchivo)

  return {
    nombreArchivo,
    filasExportadas: filas.length,
  }
}

/**
 * Genera y descarga un archivo Excel (.xlsx) enriquecido con 2 hojas para auditoría con IA:
 * - Hoja 1: Rotacion_Productos
 * - Hoja 2: Ventas_Margenes_30d
 *
 * @param {Array<object>} productos
 * @param {Array<object>} ventas30Dias
 * @returns {{ nombreArchivo: string, totalProductos: number, totalVentas: number }}
 */
export function generarDatasetAuditoriaIA(productos = [], ventas30Dias = []) {
  const rotacion = calcularRotacionProductos(productos, ventas30Dias)

  const filasRotacion = rotacion.map((item) => ({
    SKU: item.sku,
    Nombre: item.nombre,
    Unidad: item.unidad_medida,
    'Stock Actual': item.stock_actual,
    'Unidades Vendidas (30d)': item.vendidas_30d,
    'Rotación Diaria': item.promedio_diario,
    'Días de Inventario Estimados':
      item.dias_inventario !== null ? item.dias_inventario : 'Sin rotación',
    'Costo Actual': item.costo_compra_actual,
    'Precio Base': item.precio_venta_base,
    Alerta: item.alerta,
  }))

  const filasVentas = (ventas30Dias ?? []).map((venta) => {
    const totalVenta = Number(venta.total_venta) || 0
    const gananciaReal = Number(venta.ganancia_real_total) || 0
    const dineroCedido = Number(venta.dinero_cedido_negociacion) || 0
    const margenPorcentaje =
      totalVenta > 0 ? Number(((gananciaReal / totalVenta) * 100).toFixed(1)) : 0

    return {
      Ticket: venta.numero_ticket,
      Fecha: formatearFechaYYYYMMDD(venta.fecha_venta),
      'Método de Pago': venta.metodo_pago || 'EFECTIVO',
      'Total Venta': totalVenta,
      'Ganancia Real': gananciaReal,
      'Dinero Cedido en Negociación': dineroCedido,
      'Margen (%)': margenPorcentaje,
    }
  })

  const libro = XLSX.utils.book_new()

  const hojaRotacion = XLSX.utils.json_to_sheet(
    filasRotacion.length > 0
      ? filasRotacion
      : [{ SKU: '', Nombre: 'Sin productos activos', Unidad: '', 'Stock Actual': 0 }]
  )
  hojaRotacion['!cols'] = [
    { wch: 16 },
    { wch: 36 },
    { wch: 10 },
    { wch: 14 },
    { wch: 24 },
    { wch: 16 },
    { wch: 28 },
    { wch: 15 },
    { wch: 15 },
    { wch: 20 },
  ]
  XLSX.utils.book_append_sheet(libro, hojaRotacion, 'Rotacion_Productos')

  const hojaVentas = XLSX.utils.json_to_sheet(
    filasVentas.length > 0
      ? filasVentas
      : [{ Ticket: '', Fecha: '', 'Método de Pago': '', 'Total Venta': 0 }]
  )
  hojaVentas['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(libro, hojaVentas, 'Ventas_Margenes_30d')

  const hoy = formatearFechaYYYYMMDD(new Date())
  const nombreArchivo = `auditoria_ia_epicentro_${hoy}.xlsx`
  XLSX.writeFile(libro, nombreArchivo)

  return {
    nombreArchivo,
    totalProductos: filasRotacion.length,
    totalVentas: filasVentas.length,
  }
}
