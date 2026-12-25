<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Brain,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Database,
  DollarSign,
  Download,
  Eye,
  FileSpreadsheet,
  Percent,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-vue-next'
import { supabase } from '@/services/supabase'
import {
  calcularRotacionProductos,
  formatearFechaYYYYMMDD,
  generarDatasetAuditoriaIA,
  generarExcelSiigo,
} from '@/services/siigoExport'
import { useCartStore } from '@/stores/cartStore'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import {
  formatearCOP,
  formatearCantidad,
  formatearFecha,
  formatearPorcentaje,
} from '@/utils/formatters'

const cartStore = useCartStore()

// ============================================================================
// ESTADO GENERAL Y CONECTIVIDAD
// ============================================================================
const pestanaActiva = ref('siigo') // 'siigo' | 'ia' | 'offline'
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)
const feedback = ref(null) // { tipo: 'success' | 'warning' | 'danger', mensaje: string }

function mostrarFeedback(tipo, mensaje) {
  feedback.value = { tipo, mensaje }
}

function actualizarEstadoRed() {
  isOnline.value = typeof navigator !== 'undefined' ? navigator.onLine : true
  if (isOnline.value) {
    cartStore.cargarColaOffline()
  }
}

// ============================================================================
// PESTAÑA 1: EXPORTAR A SIIGO WEB
// ============================================================================
const hoy = new Date()
const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)

const fechaDesde = ref(formatearFechaYYYYMMDD(inicioMes))
const fechaHasta = ref(formatearFechaYYYYMMDD(hoy))
const soloNoExportadas = ref(true)
const ventasSiigo = ref([])
const cargandoSiigo = ref(false)
const exportandoSiigo = ref(false)

const totalMontoSiigo = computed(() =>
  ventasSiigo.value.reduce((sum, v) => sum + (Number(v.total_venta) || 0), 0)
)

const totalItemsSiigo = computed(() =>
  ventasSiigo.value.reduce(
    (sum, v) => sum + (Array.isArray(v.detalle_ventas) ? v.detalle_ventas.length : 0),
    0
  )
)

async function cargarVentasSiigo() {
  if (!isOnline.value) return
  cargandoSiigo.value = true
  try {
    let query = supabase
      .from('ventas')
      .select(`
        id,
        numero_ticket,
        fecha_venta,
        metodo_pago,
        total_venta,
        exportado_siigo,
        clientes (
          nombre_completo,
          numero_documento
        ),
        detalle_ventas (
          id,
          producto_id,
          cantidad,
          precio_final_negociado,
          productos (
            id,
            sku,
            codigo_siigo,
            nombre,
            porcentaje_iva,
            unidad_medida
          )
        )
      `)
      .order('fecha_venta', { ascending: false })

    if (fechaDesde.value) {
      const desdeISO = new Date(`${fechaDesde.value}T00:00:00.000`).toISOString()
      query = query.gte('fecha_venta', desdeISO)
    }
    if (fechaHasta.value) {
      const hastaISO = new Date(`${fechaHasta.value}T23:59:59.999`).toISOString()
      query = query.lte('fecha_venta', hastaISO)
    }
    if (soloNoExportadas.value) {
      query = query.eq('exportado_siigo', false)
    }

    const { data, error } = await query
    if (error) throw error
    ventasSiigo.value = data ?? []
  } catch (err) {
    mostrarFeedback('danger', err?.message || 'No se pudieron consultar las ventas para Siigo.')
  } finally {
    cargandoSiigo.value = false
  }
}

async function exportarSiigo() {
  if (ventasSiigo.value.length === 0) {
    mostrarFeedback('warning', 'No hay ventas en el filtro actual para exportar a Siigo.')
    return
  }

  exportandoSiigo.value = true
  try {
    const { nombreArchivo, filasExportadas } = generarExcelSiigo(ventasSiigo.value, {
      fechaInicio: fechaDesde.value,
      fechaFin: fechaHasta.value,
    })

    const idsPendientes = ventasSiigo.value
      .filter((v) => !v.exportado_siigo)
      .map((v) => v.id)

    if (idsPendientes.length > 0) {
      const { error: updateError } = await supabase
        .from('ventas')
        .update({ exportado_siigo: true })
        .in('id', idsPendientes)

      if (updateError) throw updateError
    }

    mostrarFeedback(
      'success',
      `Archivo "${nombreArchivo}" descargado (${filasExportadas} líneas). ${idsPendientes.length} venta(s) marcadas como exportadas en Siigo.`
    )
    await cargarVentasSiigo()
  } catch (err) {
    mostrarFeedback('danger', err?.message || 'Error al generar el archivo Excel para Siigo.')
  } finally {
    exportandoSiigo.value = false
  }
}

watch([fechaDesde, fechaHasta, soloNoExportadas], () => {
  cargarVentasSiigo()
})

// ============================================================================
// PESTAÑA 2: ANALÍTICA PREDICTIVA E IA (ÚLTIMOS 30 DÍAS)
// ============================================================================
const ventas30Dias = ref([])
const productosActivos = ref([])
const cargandoAnalitica = ref(false)
const busquedaRotacion = ref('')
const soloCriticos7Dias = ref(false)
const promptCopiado = ref(false)

const totalVentas30d = computed(() =>
  ventas30Dias.value.reduce((sum, v) => sum + (Number(v.total_venta) || 0), 0)
)

const totalGanancia30d = computed(() =>
  ventas30Dias.value.reduce((sum, v) => sum + (Number(v.ganancia_real_total) || 0), 0)
)

const totalDineroCedido30d = computed(() =>
  ventas30Dias.value.reduce((sum, v) => sum + (Number(v.dinero_cedido_negociacion) || 0), 0)
)

const margenPromedio30d = computed(() => {
  if (totalVentas30d.value <= 0) return 0
  return (totalGanancia30d.value / totalVentas30d.value) * 100
})

const porcentajeCedido30d = computed(() => {
  if (totalVentas30d.value <= 0) return 0
  return (totalDineroCedido30d.value / totalVentas30d.value) * 100
})

const rotacionProductos = computed(() =>
  calcularRotacionProductos(productosActivos.value, ventas30Dias.value)
)

const cantidadCriticos7d = computed(
  () => rotacionProductos.value.filter((p) => p.es_critico_7d).length
)

const rotacionFiltrada = computed(() => {
  const termino = busquedaRotacion.value.trim().toLowerCase()
  return rotacionProductos.value.filter((item) => {
    if (soloCriticos7Dias.value && !item.es_critico_7d) return false
    if (!termino) return true
    return (
      item.nombre.toLowerCase().includes(termino) ||
      item.sku.toLowerCase().includes(termino)
    )
  })
})

async function cargarAnalitica30Dias() {
  if (!isOnline.value) return
  cargandoAnalitica.value = true
  try {
    const hace30Dias = new Date()
    hace30Dias.setDate(hace30Dias.getDate() - 30)
    hace30Dias.setHours(0, 0, 0, 0)

    const [resVentas, resProductos] = await Promise.all([
      supabase
        .from('ventas')
        .select(`
          id,
          numero_ticket,
          fecha_venta,
          metodo_pago,
          total_venta,
          ganancia_real_total,
          dinero_cedido_negociacion,
          detalle_ventas (
            producto_id,
            cantidad
          )
        `)
        .gte('fecha_venta', hace30Dias.toISOString())
        .order('fecha_venta', { ascending: false }),

      supabase
        .from('productos')
        .select(
          'id, sku, nombre, unidad_medida, stock_actual, stock_minimo, costo_compra_actual, precio_venta_base, activo'
        )
        .eq('activo', true)
        .order('nombre', { ascending: true }),
    ])

    if (resVentas.error) throw resVentas.error
    if (resProductos.error) throw resProductos.error

    ventas30Dias.value = resVentas.data ?? []
    productosActivos.value = resProductos.data ?? []
  } catch (err) {
    mostrarFeedback('danger', err?.message || 'No se pudo cargar la analítica de los últimos 30 días.')
  } finally {
    cargandoAnalitica.value = false
  }
}

function descargarDatasetIA() {
  try {
    const { nombreArchivo, totalProductos, totalVentas } = generarDatasetAuditoriaIA(
      productosActivos.value,
      ventas30Dias.value
    )
    mostrarFeedback(
      'success',
      `Dataset "${nombreArchivo}" descargado (${totalProductos} productos y ${totalVentas} ventas de los últimos 30 días).`
    )
  } catch (err) {
    mostrarFeedback('danger', err?.message || 'No se pudo generar el dataset para IA.')
  }
}

const PROMPT_AUDITORIA_IA = computed(() => {
  return [
    'Actúa como un Consultor Senior en Finanzas, Compras e Inventarios para una ferretería en Colombia (Epicentro Ferretero).',
    'Te adjunto un archivo Excel con dos hojas de los últimos 30 días:',
    '1. "Rotacion_Productos": stock actual, unidades vendidas en 30 días, rotación diaria, días estimados de inventario, costo actual y precio base.',
    '2. "Ventas_Margenes_30d": tickets de venta, método de pago, total facturado, ganancia real, dinero cedido en negociación/regateo y margen real (%).',
    '',
    `Resumen actual de referencia (últimos 30 días): Ventas totales ${formatearCOP(totalVentas30d.value)}, Ganancia real ${formatearCOP(totalGanancia30d.value)} (margen ${formatearPorcentaje(margenPromedio30d.value)}), Dinero cedido en regateo ${formatearCOP(totalDineroCedido30d.value)}, Productos con menos de 7 días de inventario: ${cantidadCriticos7d.value}.`,
    '',
    'Por favor entrégame un diagnóstico ejecutivo y accionable con estas 4 secciones:',
    '1) Alertas de Quiebre de Stock (< 7 días): lista priorizada de reabastecimiento con cantidad sugerida para cubrir 20 días de venta y presupuesto estimado a costo actual.',
    '2) Capital Inmovilizado (Sin rotación o sobre-stock > 90 días): qué productos están frenando liquidez y qué promociones o combos sugieres para liberar caja.',
    '3) Auditoría de Negociación / Regateo y Márgenes: evalúa el impacto del dinero cedido frente a la ganancia real y recomienda límites claros de descuento por categoría.',
    '4) Plan de Acción para esta semana (Top 5 decisiones concretas ordenadas por impacto en liquidez y rentabilidad).',
  ].join('\n')
})

async function copiarPromptAuditoria() {
  const texto = PROMPT_AUDITORIA_IA.value
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = texto
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }

    promptCopiado.value = true
    mostrarFeedback(
      'success',
      'Prompt de Auditoría IA copiado al portapapeles. Pégalo en ChatGPT o Gemini junto con el Excel.'
    )
    setTimeout(() => {
      promptCopiado.value = false
    }, 3000)
  } catch {
    mostrarFeedback('danger', 'No se pudo copiar al portapapeles. Verifica los permisos del navegador.')
  }
}

// ============================================================================
// PESTAÑA 3: COLA OFFLINE (INDEXEDDB / DEXIE)
// ============================================================================
const modalDetalleOffline = ref(false)
const ventaOfflineSeleccionada = ref(null)

function abrirDetalleOffline(venta) {
  ventaOfflineSeleccionada.value = venta
  modalDetalleOffline.value = true
}

async function sincronizarAhora() {
  if (!isOnline.value) {
    mostrarFeedback(
      'warning',
      'Sigues sin conexión a internet. La cola se sincronizará cuando vuelva la red.'
    )
    return
  }

  const resultado = await cartStore.sincronizarColaOffline()
  if (resultado.sincronizadas === 0 && resultado.fallidas === 0) {
    mostrarFeedback('success', 'No había ventas pendientes por sincronizar.')
    return
  }

  if (resultado.fallidas === 0) {
    mostrarFeedback(
      'success',
      `Se sincronizaron exitosamente ${resultado.sincronizadas} venta(s) offline con Supabase.`
    )
    await Promise.all([cargarVentasSiigo(), cargarAnalitica30Dias()])
  } else {
    mostrarFeedback(
      'warning',
      `Sincronizadas: ${resultado.sincronizadas} · Fallidas: ${resultado.fallidas}. Revisa el detalle del error en la cola.`
    )
  }
}

function etiquetaMetodoPago(metodo) {
  if (metodo === 'CREDITO_FIADO') return 'Crédito / Fiado'
  if (metodo === 'CONTADO_BANCO') return 'Contado Banco'
  if (metodo === 'EFECTIVO') return 'Efectivo'
  return metodo || '—'
}

function badgeAlertaVariant(item) {
  if (item.es_critico_7d) return 'danger'
  if (item.alerta === 'STOCK BAJO') return 'warning'
  if (item.alerta === 'SIN ROTACIÓN') return 'neutral'
  return 'success'
}

onMounted(() => {
  window.addEventListener('online', actualizarEstadoRed)
  window.addEventListener('offline', actualizarEstadoRed)
  cartStore.cargarColaOffline()
  cargarVentasSiigo()
  cargarAnalitica30Dias()
})

onUnmounted(() => {
  window.removeEventListener('online', actualizarEstadoRed)
  window.removeEventListener('offline', actualizarEstadoRed)
})
</script>

<template>
  <div class="space-y-6 max-w-7xl mx-auto">
    <!-- CABECERA EJECUTIVA Y BARRA DE ESTADO OFFLINE -->
    <header
      class="rounded-2xl bg-surface border border-subtle p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2.5">
          <span
            class="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand border border-accent-border"
          >
            <FileSpreadsheet class="h-5 w-5" />
          </span>
          <div>
            <h2 class="text-lg sm:text-xl font-bold tracking-tight text-main">
              Reportes, Siigo e IA
            </h2>
            <p class="text-xs sm:text-sm text-muted">
              Exportación contable a Siigo Web, rotación predictiva y sincronización Offline-First.
            </p>
          </div>
        </div>
      </div>

      <!-- Barra de estado de conexión + cola Dexie -->
      <div class="flex flex-wrap items-center gap-2.5">
        <StatusBadge :variant="isOnline ? 'success' : 'warning'" :dot="false">
          <Wifi v-if="isOnline" class="h-3.5 w-3.5" />
          <WifiOff v-else class="h-3.5 w-3.5" />
          <span>{{ isOnline ? 'Conexión Online' : 'Modo Offline' }}</span>
        </StatusBadge>

        <StatusBadge
          :variant="cartStore.ventasPendientesOffline.length > 0 ? 'warning' : 'neutral'"
          class="tabular-nums"
        >
          {{ cartStore.ventasPendientesOffline.length }} en cola local
        </StatusBadge>

        <BaseButton
          v-if="cartStore.ventasPendientesOffline.length > 0"
          variant="primary"
          size="sm"
          :loading="cartStore.sincronizandoOffline"
          :disabled="!isOnline"
          @click="sincronizarAhora"
        >
          <RefreshCw class="h-3.5 w-3.5" />
          <span>Sincronizar Ahora</span>
        </BaseButton>
      </div>
    </header>

    <!-- Banner de feedback -->
    <div
      v-if="feedback"
      role="status"
      class="flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm"
      :class="
        feedback.tipo === 'success'
          ? 'border-success/30 bg-success/10 text-success'
          : feedback.tipo === 'warning'
            ? 'border-warning/30 bg-warning/10 text-warning'
            : 'border-danger/30 bg-danger/10 text-danger'
      "
    >
      <div class="flex items-start gap-2.5">
        <CheckCircle2 v-if="feedback.tipo === 'success'" class="h-5 w-5 shrink-0 mt-0.5" />
        <AlertTriangle v-else-if="feedback.tipo === 'warning'" class="h-5 w-5 shrink-0 mt-0.5" />
        <AlertCircle v-else class="h-5 w-5 shrink-0 mt-0.5" />
        <span>{{ feedback.mensaje }}</span>
      </div>
      <button
        type="button"
        class="text-xs font-semibold opacity-80 hover:opacity-100 cursor-pointer shrink-0"
        @click="feedback = null"
      >
        Cerrar
      </button>
    </div>

    <!-- NAVEGACIÓN POR 3 PESTAÑAS INTERNAS -->
    <div
      class="flex flex-wrap gap-2 border-b border-subtle pb-3"
      role="tablist"
      aria-label="Secciones de reportes"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="pestanaActiva === 'siigo'"
        @click="pestanaActiva = 'siigo'"
        class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
        :class="
          pestanaActiva === 'siigo'
            ? 'bg-brand text-brand-contrast shadow-xs'
            : 'bg-surface border border-subtle text-muted hover:text-main hover:border-accent-border'
        "
      >
        <FileSpreadsheet class="h-4 w-4" />
        <span>Exportar a Siigo Web</span>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="pestanaActiva === 'ia'"
        @click="pestanaActiva = 'ia'"
        class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
        :class="
          pestanaActiva === 'ia'
            ? 'bg-brand text-brand-contrast shadow-xs'
            : 'bg-surface border border-subtle text-muted hover:text-main hover:border-accent-border'
        "
      >
        <Brain class="h-4 w-4" />
        <span>Analítica Predictiva e IA</span>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="pestanaActiva === 'offline'"
        @click="pestanaActiva = 'offline'"
        class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
        :class="
          pestanaActiva === 'offline'
            ? 'bg-brand text-brand-contrast shadow-xs'
            : 'bg-surface border border-subtle text-muted hover:text-main hover:border-accent-border'
        "
      >
        <Database class="h-4 w-4" />
        <span>Cola Offline - IndexedDB</span>
        <span
          v-if="cartStore.ventasPendientesOffline.length > 0"
          class="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-bold"
          :class="
            pestanaActiva === 'offline'
              ? 'bg-slate-950/20 text-slate-950'
              : 'bg-warning/20 text-warning'
          "
        >
          {{ cartStore.ventasPendientesOffline.length }}
        </span>
      </button>
    </div>

    <!-- ====================================================================== -->
    <!-- PESTAÑA 1: EXPORTAR A SIIGO WEB                                        -->
    <!-- ====================================================================== -->
    <section v-if="pestanaActiva === 'siigo'" class="space-y-5">
      <div class="rounded-2xl bg-surface border border-subtle p-4 sm:p-5 space-y-4">
        <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-end gap-3 flex-1">
            <div>
              <label for="siigo-desde" class="block text-xs font-medium text-muted mb-1">
                Fecha desde
              </label>
              <input
                id="siigo-desde"
                v-model="fechaDesde"
                type="date"
                class="w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-sm text-main focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label for="siigo-hasta" class="block text-xs font-medium text-muted mb-1">
                Fecha hasta
              </label>
              <input
                id="siigo-hasta"
                v-model="fechaHasta"
                type="date"
                class="w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-sm text-main focus:border-brand focus:outline-none"
              />
            </div>

            <label
              class="inline-flex items-center gap-2.5 rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-xs sm:text-sm font-medium text-main cursor-pointer select-none sm:col-span-2 lg:col-span-1"
            >
              <input
                v-model="soloNoExportadas"
                type="checkbox"
                class="h-4 w-4 rounded accent-amber-500 cursor-pointer"
              />
              <span>Solo ventas NO exportadas</span>
            </label>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <BaseButton
              variant="secondary"
              size="md"
              :loading="cargandoSiigo"
              @click="cargarVentasSiigo"
            >
              <RefreshCw class="h-4 w-4" />
              <span>Actualizar</span>
            </BaseButton>

            <BaseButton
              variant="primary"
              size="md"
              :loading="exportandoSiigo"
              :disabled="ventasSiigo.length === 0 || !isOnline"
              @click="exportarSiigo"
            >
              <Download class="h-4 w-4" />
              <span>Descargar Excel Siigo (.xlsx)</span>
            </BaseButton>
          </div>
        </div>

        <!-- Resumen rápido del lote -->
        <div
          class="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-subtle text-xs text-muted"
        >
          <span>
            Ventas encontradas:
            <strong class="tabular-nums text-main">{{ ventasSiigo.length }}</strong>
          </span>
          <span>
            Líneas contables (ítems):
            <strong class="tabular-nums text-main">{{ totalItemsSiigo }}</strong>
          </span>
          <span>
            Total facturado en lote:
            <strong class="tabular-nums text-brand">{{ formatearCOP(totalMontoSiigo) }}</strong>
          </span>
        </div>
      </div>

      <!-- Tabla previa de ventas para Siigo -->
      <div class="rounded-2xl bg-surface border border-subtle overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="border-b border-subtle bg-elevated/60 text-xs uppercase tracking-wider text-muted">
                <th class="px-4 py-3 font-semibold">Ticket</th>
                <th class="px-4 py-3 font-semibold">Fecha</th>
                <th class="px-4 py-3 font-semibold">Cliente</th>
                <th class="px-4 py-3 font-semibold">Método</th>
                <th class="px-4 py-3 font-semibold text-right">Total</th>
                <th class="px-4 py-3 font-semibold text-center">Estado Siigo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-subtle">
              <tr v-if="cargandoSiigo">
                <td colspan="6" class="px-4 py-10 text-center text-sm text-muted">
                  Cargando ventas del rango seleccionado...
                </td>
              </tr>

              <tr v-else-if="ventasSiigo.length === 0">
                <td colspan="6" class="px-4 py-10 text-center text-sm text-muted">
                  No se encontraron ventas que coincidan con los filtros actuales.
                </td>
              </tr>

              <tr
                v-for="venta in ventasSiigo"
                :key="venta.id"
                class="hover:bg-elevated/40 transition-colors"
              >
                <td class="px-4 py-3 font-bold tabular-nums text-brand whitespace-nowrap">
                  FV-1 #{{ venta.numero_ticket }}
                </td>
                <td class="px-4 py-3 text-muted tabular-nums whitespace-nowrap">
                  {{ formatearFecha(venta.fecha_venta, true) }}
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium text-main truncate max-w-56">
                    {{ venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}
                  </p>
                  <p class="text-xs text-muted tabular-nums">
                    Doc: {{ venta.clientes?.numero_documento || '222222222222' }}
                  </p>
                </td>
                <td class="px-4 py-3 text-xs text-muted whitespace-nowrap">
                  {{ etiquetaMetodoPago(venta.metodo_pago) }}
                </td>
                <td class="px-4 py-3 text-right font-bold tabular-nums text-main whitespace-nowrap">
                  {{ formatearCOP(venta.total_venta) }}
                </td>
                <td class="px-4 py-3 text-center whitespace-nowrap">
                  <StatusBadge
                    :variant="venta.exportado_siigo ? 'success' : 'warning'"
                    :label="venta.exportado_siigo ? 'Exportada' : 'Pendiente'"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- ====================================================================== -->
    <!-- PESTAÑA 2: ANALÍTICA PREDICTIVA E IA                                   -->
    <!-- ====================================================================== -->
    <section v-else-if="pestanaActiva === 'ia'" class="space-y-6">
      <!-- 3 KpiCards (últimos 30 días) -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Ventas (Últimos 30 días)"
          :value="formatearCOP(totalVentas30d)"
          :subtitle="`${ventas30Dias.length} comprobantes registrados`"
          :icon="DollarSign"
          variant="brand"
        />

        <KpiCard
          title="Ganancia Real (30d)"
          :value="formatearCOP(totalGanancia30d)"
          :subtitle="`Margen neto promedio: ${formatearPorcentaje(margenPromedio30d)}`"
          :icon="TrendingUp"
          variant="success"
        />

        <KpiCard
          title="Dinero Cedido en Regateo (30d)"
          :value="formatearCOP(totalDineroCedido30d)"
          :subtitle="`${formatearPorcentaje(porcentajeCedido30d)} sobre el total facturado`"
          :icon="Percent"
          variant="warning"
        />
      </div>

      <!-- Panel Auditoría con IA (Costo $0) -->
      <div
        class="relative overflow-hidden rounded-2xl bg-surface border border-accent-border p-5 sm:p-6"
      >
        <div
          class="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gold-metallic opacity-85"
          aria-hidden="true"
        />
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1.5 max-w-2xl">
            <div class="flex items-center gap-2">
              <Sparkles class="h-4 w-4 text-brand" />
              <h3 class="text-base font-bold text-main">
                Auditoría con IA (Costo $0)
              </h3>
              <StatusBadge variant="brand" label="Sin costo de API" :dot="false" />
            </div>
            <p class="text-xs sm:text-sm text-muted leading-relaxed">
              Descarga el dataset enriquecido de 2 hojas (rotación de inventario + márgenes reales y regateo) y copia el prompt profesional para pegarlo directamente en ChatGPT o Gemini.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <BaseButton
              variant="primary"
              size="md"
              :disabled="cargandoAnalitica"
              @click="descargarDatasetIA"
            >
              <Download class="h-4 w-4" />
              <span>Descargar Dataset IA (.xlsx)</span>
            </BaseButton>

            <BaseButton
              variant="secondary"
              size="md"
              @click="copiarPromptAuditoria"
            >
              <Check v-if="promptCopiado" class="h-4 w-4 text-success" />
              <Copy v-else class="h-4 w-4" />
              <span>{{ promptCopiado ? '¡Prompt copiado!' : 'Copiar Prompt de Auditoría IA' }}</span>
            </BaseButton>
          </div>
        </div>
      </div>

      <!-- Tabla de Rotación de Inventario (últimos 30 días) -->
      <div class="rounded-2xl bg-surface border border-subtle overflow-hidden">
        <div
          class="p-4 sm:p-5 border-b border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div>
            <h3 class="text-base font-bold text-main">
              Rotación de Inventario (Últimos 30 días)
            </h3>
            <p class="text-xs text-muted mt-0.5">
              Productos con menos de 7 días de inventario restante se marcan en alerta roja.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <div class="relative">
              <Search
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              />
              <input
                v-model="busquedaRotacion"
                type="text"
                placeholder="Buscar SKU o producto..."
                class="w-52 sm:w-60 rounded-xl border border-subtle bg-elevated pl-9 pr-3 py-1.5 text-xs sm:text-sm text-main placeholder:text-muted focus:border-brand focus:outline-none"
              />
            </div>

            <label
              class="inline-flex items-center gap-2 rounded-xl border border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-main cursor-pointer select-none"
            >
              <input
                v-model="soloCriticos7Dias"
                type="checkbox"
                class="h-3.5 w-3.5 rounded accent-red-500 cursor-pointer"
              />
              <span>Solo críticos &lt; 7d ({{ cantidadCriticos7d }})</span>
            </label>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="border-b border-subtle bg-elevated/60 text-xs uppercase tracking-wider text-muted">
                <th class="px-4 py-3 font-semibold">Producto</th>
                <th class="px-4 py-3 font-semibold text-right">Stock Actual</th>
                <th class="px-4 py-3 font-semibold text-right">Vendidos (30d)</th>
                <th class="px-4 py-3 font-semibold text-right">Promedio Diario</th>
                <th class="px-4 py-3 font-semibold text-right">Días Inventario</th>
                <th class="px-4 py-3 font-semibold text-center">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-subtle">
              <tr v-if="cargandoAnalitica">
                <td colspan="6" class="px-4 py-10 text-center text-sm text-muted">
                  Calculando rotación de los últimos 30 días...
                </td>
              </tr>

              <tr v-else-if="rotacionFiltrada.length === 0">
                <td colspan="6" class="px-4 py-10 text-center text-sm text-muted">
                  No hay productos que coincidan con el filtro actual.
                </td>
              </tr>

              <tr
                v-for="item in rotacionFiltrada"
                :key="item.id"
                class="transition-colors"
                :class="
                  item.es_critico_7d
                    ? 'bg-danger/5 hover:bg-danger/10'
                    : 'hover:bg-elevated/40'
                "
              >
                <td class="px-4 py-3">
                  <p
                    class="font-semibold truncate max-w-64"
                    :class="item.es_critico_7d ? 'text-danger' : 'text-main'"
                  >
                    {{ item.nombre }}
                  </p>
                  <p class="text-xs text-muted tabular-nums">SKU: {{ item.sku || '—' }}</p>
                </td>
                <td class="px-4 py-3 text-right tabular-nums font-medium text-main whitespace-nowrap">
                  {{ formatearCantidad(item.stock_actual, item.unidad_medida) }}
                </td>
                <td class="px-4 py-3 text-right tabular-nums text-muted whitespace-nowrap">
                  {{ formatearCantidad(item.vendidas_30d, item.unidad_medida) }}
                </td>
                <td class="px-4 py-3 text-right tabular-nums text-muted whitespace-nowrap">
                  {{ formatearCantidad(item.promedio_diario, `${item.unidad_medida}/d`) }}
                </td>
                <td
                  class="px-4 py-3 text-right tabular-nums font-bold whitespace-nowrap"
                  :class="item.es_critico_7d ? 'text-danger' : 'text-main'"
                >
                  {{
                    item.dias_inventario !== null
                      ? `${item.dias_inventario} días`
                      : 'Sin rotación'
                  }}
                </td>
                <td class="px-4 py-3 text-center whitespace-nowrap">
                  <StatusBadge :variant="badgeAlertaVariant(item)" :label="item.alerta" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- ====================================================================== -->
    <!-- PESTAÑA 3: COLA OFFLINE - INDEXEDDB                                    -->
    <!-- ====================================================================== -->
    <section v-else class="space-y-5">
      <div
        class="rounded-2xl bg-surface border border-subtle p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div class="flex items-start gap-3">
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-elevated border border-subtle text-brand"
          >
            <CloudOff class="h-5 w-5" />
          </span>
          <div>
            <h3 class="text-base font-bold text-main">
              Cola Local de Ventas Offline (IndexedDB)
            </h3>
            <p class="text-xs sm:text-sm text-muted mt-0.5">
              Las ventas facturadas sin internet se guardan en <code class="text-xs">FerreteriaERP_Offline</code> y se envían vía <code class="text-xs">rpc_registrar_venta</code> al recuperar conexión.
            </p>
          </div>
        </div>

        <BaseButton
          variant="primary"
          size="md"
          :loading="cartStore.sincronizandoOffline"
          :disabled="!isOnline || cartStore.ventasPendientesOffline.length === 0"
          @click="sincronizarAhora"
        >
          <RefreshCw class="h-4 w-4" />
          <span>Sincronizar Cola con Supabase</span>
        </BaseButton>
      </div>

      <div class="rounded-2xl bg-surface border border-subtle overflow-hidden">
        <div
          v-if="cartStore.ventasPendientesOffline.length === 0"
          class="p-10 text-center space-y-2"
        >
          <CheckCircle2 class="h-10 w-10 text-success mx-auto" />
          <p class="text-sm font-semibold text-main">
            No hay ventas pendientes en la cola offline
          </p>
          <p class="text-xs text-muted">
            Todas las operaciones del POS se encuentran sincronizadas con Supabase.
          </p>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="border-b border-subtle bg-elevated/60 text-xs uppercase tracking-wider text-muted">
                <th class="px-4 py-3 font-semibold">Fecha</th>
                <th class="px-4 py-3 font-semibold">Cliente / Método</th>
                <th class="px-4 py-3 font-semibold text-center">Ítems</th>
                <th class="px-4 py-3 font-semibold text-right">Total Estimado</th>
                <th class="px-4 py-3 font-semibold text-center">Estado</th>
                <th class="px-4 py-3 font-semibold text-right">Detalle</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-subtle">
              <tr
                v-for="venta in cartStore.ventasPendientesOffline"
                :key="venta.id"
                class="hover:bg-elevated/40 transition-colors"
              >
                <td class="px-4 py-3 tabular-nums text-main whitespace-nowrap">
                  {{ formatearFecha(venta.fecha_creacion, true) }}
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium text-main">
                    {{ venta.resumen?.cliente_nombre || 'CONSUMIDOR FINAL' }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ etiquetaMetodoPago(venta.resumen?.metodo_pago) }}
                  </p>
                  <p v-if="venta.ultimo_error" class="text-xs text-danger mt-1">
                    Último error: {{ venta.ultimo_error }}
                  </p>
                </td>
                <td class="px-4 py-3 text-center tabular-nums font-semibold text-main">
                  {{ venta.resumen?.cantidad_items ?? venta.payload?.p_items?.length ?? 0 }}
                </td>
                <td class="px-4 py-3 text-right tabular-nums font-bold text-brand whitespace-nowrap">
                  {{ formatearCOP(venta.total_estimado) }}
                </td>
                <td class="px-4 py-3 text-center whitespace-nowrap">
                  <StatusBadge variant="warning" :label="venta.estado" />
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  <BaseButton
                    variant="ghost"
                    size="sm"
                    @click="abrirDetalleOffline(venta)"
                  >
                    <Eye class="h-4 w-4" />
                    <span>Ver</span>
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- MODAL DETALLE DE VENTA OFFLINE -->
    <BaseModal
      v-model="modalDetalleOffline"
      title="Detalle de Venta en Cola Offline"
      :subtitle="
        ventaOfflineSeleccionada
          ? `UUID local: ${ventaOfflineSeleccionada.uuid_local}`
          : ''
      "
      max-width="md"
    >
      <div v-if="ventaOfflineSeleccionada" class="space-y-4 text-sm">
        <div class="grid grid-cols-2 gap-3 rounded-xl bg-elevated border border-subtle p-3.5 text-xs">
          <div>
            <p class="text-muted">Fecha de captura</p>
            <p class="font-semibold text-main tabular-nums mt-0.5">
              {{ formatearFecha(ventaOfflineSeleccionada.fecha_creacion, true) }}
            </p>
          </div>
          <div>
            <p class="text-muted">Total estimado</p>
            <p class="font-bold text-brand tabular-nums mt-0.5">
              {{ formatearCOP(ventaOfflineSeleccionada.total_estimado) }}
            </p>
          </div>
          <div>
            <p class="text-muted">Cliente</p>
            <p class="font-semibold text-main mt-0.5">
              {{ ventaOfflineSeleccionada.resumen?.cliente_nombre || 'CONSUMIDOR FINAL' }}
            </p>
          </div>
          <div>
            <p class="text-muted">Método de pago</p>
            <p class="font-semibold text-main mt-0.5">
              {{ etiquetaMetodoPago(ventaOfflineSeleccionada.resumen?.metodo_pago) }}
            </p>
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-xs font-semibold uppercase tracking-wide text-muted">
            Ítems registrados
          </p>
          <ul class="divide-y divide-subtle rounded-xl border border-subtle bg-elevated/40">
            <li
              v-for="(item, idx) in ventaOfflineSeleccionada.resumen?.items_detalle ?? []"
              :key="idx"
              class="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div class="min-w-0">
                <p class="font-medium text-main truncate">{{ item.nombre }}</p>
                <p class="text-xs text-muted tabular-nums">
                  {{ formatearCantidad(item.cantidad, item.unidad_medida) }} ×
                  {{ formatearCOP(item.precio_final) }}
                </p>
              </div>
              <span class="tabular-nums font-bold text-main shrink-0">
                {{ formatearCOP((Number(item.cantidad) || 0) * (Number(item.precio_final) || 0)) }}
              </span>
            </li>
          </ul>
        </div>

        <div
          v-if="ventaOfflineSeleccionada.ultimo_error"
          class="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
        >
          <strong>Error en último intento:</strong> {{ ventaOfflineSeleccionada.ultimo_error }}
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end">
          <BaseButton variant="secondary" size="sm" @click="modalDetalleOffline = false">
            Cerrar
          </BaseButton>
        </div>
      </template>
    </BaseModal>
  </div>
</template>
