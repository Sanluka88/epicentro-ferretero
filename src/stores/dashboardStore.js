import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'

const STORAGE_OCULTAR_SALDOS_KEY = 'epicentro_ocultar_saldos'

function leerOcultarSaldosInicial() {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(STORAGE_OCULTAR_SALDOS_KEY) === 'true'
  } catch {
    return false
  }
}

function esMismoDiaLocal(fechaISO, referencia) {
  if (!fechaISO) return false
  const fecha = new Date(fechaISO)
  if (Number.isNaN(fecha.getTime())) return false

  return (
    fecha.getFullYear() === referencia.getFullYear() &&
    fecha.getMonth() === referencia.getMonth() &&
    fecha.getDate() === referencia.getDate()
  )
}

function calcularVariacionPorcentaje(actual, anterior) {
  const base = Number(anterior) || 0
  if (base === 0) return 0
  return (((Number(actual) || 0) - base) / Math.abs(base)) * 100
}

export const useDashboardStore = defineStore('dashboard', () => {
  const cuentasActivas = ref([])
  const ventasMesActual = ref([])
  const ventasMesAnterior = ref([])
  const productosStockBajo = ref([])
  const ocultarSaldos = ref(leerOcultarSaldosInicial())
  const loading = ref(false)
  const error = ref(null)

  const liquidezTotal = computed(() =>
    cuentasActivas.value.reduce(
      (acumulado, cuenta) => acumulado + (Number(cuenta.saldo_actual) || 0),
      0
    )
  )

  const ventasHoy = computed(() => {
    const hoy = new Date()
    return ventasMesActual.value.filter((venta) => esMismoDiaLocal(venta.fecha_venta, hoy))
  })

  const ventasHoyTotal = computed(() =>
    ventasHoy.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.total_venta) || 0),
      0
    )
  )

  const gananciasHoyTotal = computed(() =>
    ventasHoy.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.ganancia_real_total) || 0),
      0
    )
  )

  const dineroCedidoMes = computed(() =>
    ventasMesActual.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.dinero_cedido_negociacion) || 0),
      0
    )
  )

  const totalVentasMes = computed(() =>
    ventasMesActual.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.total_venta) || 0),
      0
    )
  )

  const totalGananciasMes = computed(() =>
    ventasMesActual.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.ganancia_real_total) || 0),
      0
    )
  )

  const totalVentasMesAnterior = computed(() =>
    ventasMesAnterior.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.total_venta) || 0),
      0
    )
  )

  const totalGananciasMesAnterior = computed(() =>
    ventasMesAnterior.value.reduce(
      (acumulado, venta) => acumulado + (Number(venta.ganancia_real_total) || 0),
      0
    )
  )

  const variacionVentasPorcentaje = computed(() =>
    calcularVariacionPorcentaje(totalVentasMes.value, totalVentasMesAnterior.value)
  )

  const variacionGananciasPorcentaje = computed(() =>
    calcularVariacionPorcentaje(totalGananciasMes.value, totalGananciasMesAnterior.value)
  )

  const serieDiariaMes = computed(() => {
    const ahora = new Date()
    const anio = ahora.getFullYear()
    const mes = ahora.getMonth()
    const diasDelMes = new Date(anio, mes + 1, 0).getDate()

    const mapaDias = Array.from({ length: diasDelMes }, (_, idx) => ({
      dia: idx + 1,
      ventas: 0,
      ganancias: 0,
    }))

    for (const venta of ventasMesActual.value) {
      if (!venta.fecha_venta) continue
      const fecha = new Date(venta.fecha_venta)
      if (Number.isNaN(fecha.getTime())) continue
      if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes) continue

      const indice = fecha.getDate() - 1
      if (mapaDias[indice]) {
        mapaDias[indice].ventas += Number(venta.total_venta) || 0
        mapaDias[indice].ganancias += Number(venta.ganancia_real_total) || 0
      }
    }

    return mapaDias
  })

  const cantidadStockBajo = computed(() => productosStockBajo.value.length)

  function toggleOcultarSaldos() {
    ocultarSaldos.value = !ocultarSaldos.value
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_OCULTAR_SALDOS_KEY, String(ocultarSaldos.value))
      } catch {
        // Ignorar errores de almacenamiento restringido
      }
    }
  }

  async function cargarDashboard() {
    loading.value = true
    error.value = null

    try {
      const ahora = new Date()
      const anio = ahora.getFullYear()
      const mes = ahora.getMonth()

      const inicioMesActual = new Date(anio, mes, 1, 0, 0, 0, 0).toISOString()
      const finMesActual = new Date(anio, mes + 1, 0, 23, 59, 59, 999).toISOString()

      const inicioMesAnterior = new Date(anio, mes - 1, 1, 0, 0, 0, 0).toISOString()
      const finMesAnterior = new Date(anio, mes, 0, 23, 59, 59, 999).toISOString()

      const [
        resCuentas,
        resVentasActual,
        resVentasAnterior,
        resProductos,
      ] = await Promise.all([
        supabase
          .from('cuentas_bancarias')
          .select('id, nombre, tipo, numero_cuenta, saldo_actual, activa, creado_en')
          .eq('activa', true)
          .order('creado_en', { ascending: true }),

        supabase
          .from('ventas')
          .select('total_venta, ganancia_real_total, dinero_cedido_negociacion, fecha_venta')
          .gte('fecha_venta', inicioMesActual)
          .lte('fecha_venta', finMesActual)
          .order('fecha_venta', { ascending: true }),

        supabase
          .from('ventas')
          .select('total_venta, ganancia_real_total, dinero_cedido_negociacion, fecha_venta')
          .gte('fecha_venta', inicioMesAnterior)
          .lte('fecha_venta', finMesAnterior),

        supabase
          .from('productos')
          .select('id, sku, nombre, unidad_medida, stock_actual, stock_minimo')
          .eq('activo', true),
      ])

      if (resCuentas.error) throw resCuentas.error
      if (resVentasActual.error) throw resVentasActual.error
      if (resVentasAnterior.error) throw resVentasAnterior.error
      if (resProductos.error) throw resProductos.error

      cuentasActivas.value = resCuentas.data ?? []
      ventasMesActual.value = resVentasActual.data ?? []
      ventasMesAnterior.value = resVentasAnterior.data ?? []

      productosStockBajo.value = (resProductos.data ?? [])
        .filter((producto) => Number(producto.stock_actual) <= Number(producto.stock_minimo))
        .sort((a, b) => {
          const difA = Number(a.stock_actual) - Number(a.stock_minimo)
          const difB = Number(b.stock_actual) - Number(b.stock_minimo)
          if (difA !== difB) return difA - difB
          return Number(a.stock_actual) - Number(b.stock_actual)
        })
    } catch (err) {
      error.value = err?.message || 'No se pudo cargar la información del dashboard gerencial.'
    } finally {
      loading.value = false
    }
  }

  return {
    cuentasActivas,
    ventasMesActual,
    ventasMesAnterior,
    productosStockBajo,
    ocultarSaldos,
    loading,
    error,
    liquidezTotal,
    ventasHoyTotal,
    gananciasHoyTotal,
    dineroCedidoMes,
    totalVentasMes,
    totalGananciasMes,
    variacionVentasPorcentaje,
    variacionGananciasPorcentaje,
    serieDiariaMes,
    cantidadStockBajo,
    cargarDashboard,
    toggleOcultarSaldos,
  }
})
