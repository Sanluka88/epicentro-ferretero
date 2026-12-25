<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  PackagePlus,
  RefreshCw,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-vue-next'
import { useDashboardStore } from '@/stores/dashboardStore'
import BaseButton from '@/components/ui/BaseButton.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import {
  formatearCOP,
  formatearCantidad,
  formatearPorcentaje,
} from '@/utils/formatters'

const dashboardStore = useDashboardStore()

const metricaActiva = ref('ventas') // 'ventas' | 'ganancias'
const diaActivoIndice = ref(null)

const nombreMesActual = computed(() => {
  const texto = new Intl.DateTimeFormat('es-CO', {
    month: 'long',
    year: 'numeric',
  }).format(new Date())
  return texto.charAt(0).toUpperCase() + texto.slice(1)
})

const mesCortoActual = computed(() => {
  const texto = new Intl.DateTimeFormat('es-CO', { month: 'short' }).format(new Date())
  return texto.replace('.', '')
})

const liquidezFormateada = computed(() =>
  dashboardStore.ocultarSaldos
    ? '$ ••••••••'
    : formatearCOP(dashboardStore.liquidezTotal)
)

const accionesRapidas = [
  {
    titulo: 'Nueva Venta (POS)',
    descripcion: 'Facturación rápida y cobro en mostrador',
    to: '/pos',
    icon: ShoppingCart,
    destacada: true,
  },
  {
    titulo: 'Compra a Proveedor',
    descripcion: 'Registrar entrada de mercancía y facturas',
    to: '/proveedores',
    icon: Truck,
    destacada: false,
  },
  {
    titulo: 'Agregar Producto',
    descripcion: 'Gestionar catálogo, precios y márgenes',
    to: '/inventario',
    icon: PackagePlus,
    destacada: false,
  },
  {
    titulo: 'Cartera y Fiados',
    descripcion: 'Consultar créditos activos y abonos',
    to: '/pos?tab=cartera',
    icon: Wallet,
    destacada: false,
  },
]

const totalMesSeleccionado = computed(() =>
  metricaActiva.value === 'ventas'
    ? dashboardStore.totalVentasMes
    : dashboardStore.totalGananciasMes
)

const variacionMesSeleccionado = computed(() =>
  metricaActiva.value === 'ventas'
    ? dashboardStore.variacionVentasPorcentaje
    : dashboardStore.variacionGananciasPorcentaje
)

const badgeVariacionVariant = computed(() => {
  if (variacionMesSeleccionado.value > 0) return 'success'
  if (variacionMesSeleccionado.value < 0) return 'danger'
  return 'neutral'
})

const textoVariacion = computed(() => {
  const valor = variacionMesSeleccionado.value
  const prefijo = valor > 0 ? '+' : ''
  return `${prefijo}${formatearPorcentaje(valor)} vs mes ant.`
})

const productosCriticosTop = computed(() =>
  dashboardStore.productosStockBajo.slice(0, 4)
)

const subtituloGananciasHoy = computed(
  () => `Cedido en negociación este mes: ${formatearCOP(dashboardStore.dineroCedidoMes)}`
)

function iconoCuenta(tipo) {
  if (tipo === 'EFECTIVO') return Banknote
  if (tipo === 'BILLETERA') return Smartphone
  return Landmark
}

function formatearSaldoCuenta(saldo) {
  return dashboardStore.ocultarSaldos ? '$ ••••••' : formatearCOP(saldo)
}

function formatearEjeYCompacto(valor) {
  if (valor <= 0) return '$ 0'
  if (valor >= 1_000_000) {
    const millones = valor / 1_000_000
    return `$ ${millones % 1 === 0 ? millones.toFixed(0) : millones.toFixed(1)}M`
  }
  if (valor >= 1_000) {
    return `$ ${Math.round(valor / 1_000)}k`
  }
  return `$ ${Math.round(valor)}`
}

// ============================================================================
// GRÁFICA SVG REACTIVA (Rendimiento diario del mes actual)
// ============================================================================
const SVG_WIDTH = 720
const SVG_HEIGHT = 230
const PADDING = { top: 20, right: 16, bottom: 28, left: 56 }
const CHART_W = SVG_WIDTH - PADDING.left - PADDING.right
const CHART_H = SVG_HEIGHT - PADDING.top - PADDING.bottom

const datosGrafica = computed(() => {
  const serie = dashboardStore.serieDiariaMes
  const campo = metricaActiva.value
  const valores = serie.map((item) => Number(item[campo]) || 0)
  const maximoBruto = Math.max(...valores, 0)
  const maximoEscala = maximoBruto > 0 ? maximoBruto * 1.15 : 100

  const totalPuntos = Math.max(serie.length, 2)
  const pasoX = CHART_W / (totalPuntos - 1)

  const puntos = serie.map((item, idx) => {
    const valor = Number(item[campo]) || 0
    const x = PADDING.left + idx * pasoX
    const y = PADDING.top + CHART_H - (valor / maximoEscala) * CHART_H
    return {
      ...item,
      indice: idx,
      valor,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    }
  })

  const lineaPath =
    puntos.length > 0
      ? puntos.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
      : ''

  const baseY = PADDING.top + CHART_H
  const areaPath =
    puntos.length > 0
      ? `${lineaPath} L ${puntos[puntos.length - 1].x} ${baseY} L ${puntos[0].x} ${baseY} Z`
      : ''

  const lineasGuia = [0, 0.33, 0.66, 1].map((proporcion) => {
    const valor = maximoBruto > 0 ? maximoEscala * proporcion : 0
    const y = PADDING.top + CHART_H - proporcion * CHART_H
    return {
      y: Number(y.toFixed(2)),
      etiqueta: formatearEjeYCompacto(valor),
    }
  })

  const diasEtiqueta = new Set([1, 5, 10, 15, 20, 25, serie.length])
  const etiquetasX = puntos.filter((p) => diasEtiqueta.has(p.dia))

  return {
    puntos,
    lineaPath,
    areaPath,
    lineasGuia,
    etiquetasX,
    pasoX,
    hayDatos: maximoBruto > 0,
  }
})

const puntoSeleccionado = computed(() => {
  if (diaActivoIndice.value === null) return null
  return datosGrafica.value.puntos[diaActivoIndice.value] ?? null
})

const tooltipEstilo = computed(() => {
  const punto = puntoSeleccionado.value
  if (!punto) return {}
  const porcentajeX = (punto.x / SVG_WIDTH) * 100
  const alineacion =
    porcentajeX > 72
      ? 'translateX(-100%)'
      : porcentajeX < 25
        ? 'translateX(0%)'
        : 'translateX(-50%)'
  return {
    left: `${Math.min(Math.max(porcentajeX, 4), 96)}%`,
    transform: alineacion,
  }
})

const colorTrazo = computed(() =>
  metricaActiva.value === 'ventas' ? 'var(--brand-primary)' : 'var(--semantic-success)'
)

const idGradiente = computed(() =>
  metricaActiva.value === 'ventas' ? 'gradiente-ventas-mes' : 'gradiente-ganancias-mes'
)

onMounted(() => {
  dashboardStore.cargarDashboard()
})
</script>

<template>
  <div class="space-y-6 max-w-7xl mx-auto">
    <!-- Alerta de error si falló la carga -->
    <div
      v-if="dashboardStore.error"
      role="alert"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <div class="flex items-center gap-2.5">
        <AlertCircle class="h-5 w-5 shrink-0" />
        <span>{{ dashboardStore.error }}</span>
      </div>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="dashboardStore.loading"
        @click="dashboardStore.cargarDashboard()"
      >
        Reintentar
      </BaseButton>
    </div>

    <!-- 1. HERO CARD DE LIQUIDEZ CONSOLIDADA -->
    <section
      class="relative overflow-hidden rounded-2xl bg-surface border border-accent-border shadow-sm p-5 sm:p-6"
    >
      <!-- Brillo metálico/dorado sutil en esquina -->
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-15 blur-3xl bg-brand"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gold-metallic opacity-85"
        aria-hidden="true"
      />

      <div class="relative flex flex-col gap-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center gap-2">
              <span
                class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand border border-accent-border"
              >
                <Landmark class="h-4 w-4" />
              </span>
              <p class="text-xs sm:text-sm font-medium text-muted tracking-wide uppercase">
                Liquidez Total Disponible
              </p>
            </div>

            <div class="flex items-center gap-3 pt-1">
              <p
                v-if="!dashboardStore.loading || dashboardStore.cuentasActivas.length > 0"
                class="tabular-nums text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-main leading-none"
              >
                {{ liquidezFormateada }}
              </p>
              <div
                v-else
                class="h-10 w-52 rounded-xl bg-elevated animate-pulse"
                aria-label="Cargando liquidez"
              />

              <button
                type="button"
                @click="dashboardStore.toggleOcultarSaldos()"
                :aria-label="
                  dashboardStore.ocultarSaldos
                    ? 'Mostrar saldos en pantalla'
                    : 'Ocultar saldos en mostrador'
                "
                :title="
                  dashboardStore.ocultarSaldos
                    ? 'Mostrar saldos'
                    : 'Ocultar saldos en mostrador'
                "
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-elevated text-muted hover:text-brand hover:border-accent-border transition cursor-pointer"
              >
                <EyeOff v-if="dashboardStore.ocultarSaldos" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2 self-start">
            <button
              type="button"
              :disabled="dashboardStore.loading"
              @click="dashboardStore.cargarDashboard()"
              title="Actualizar indicadores"
              aria-label="Actualizar indicadores"
              class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-subtle bg-elevated text-muted hover:text-main hover:border-accent-border transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                class="h-4 w-4"
                :class="{ 'animate-spin': dashboardStore.loading }"
              />
            </button>

            <RouterLink
              to="/tesoreria"
              class="inline-flex items-center gap-1.5 rounded-xl border border-accent-border bg-brand-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-brand hover:bg-brand hover:text-brand-contrast transition"
            >
              <span>Ver Tesorería</span>
              <ArrowRight class="h-4 w-4" />
            </RouterLink>
          </div>
        </div>

        <!-- Píldoras horizontales de cuentas activas -->
        <div class="pt-3 border-t border-subtle">
          <div
            v-if="dashboardStore.loading && dashboardStore.cuentasActivas.length === 0"
            class="flex gap-2.5 overflow-x-auto pb-1"
          >
            <div
              v-for="n in 3"
              :key="n"
              class="h-11 w-44 shrink-0 rounded-xl bg-elevated animate-pulse"
            />
          </div>

          <div
            v-else-if="dashboardStore.cuentasActivas.length > 0"
            class="flex items-center gap-2.5 overflow-x-auto pb-1"
          >
            <RouterLink
              v-for="cuenta in dashboardStore.cuentasActivas"
              :key="cuenta.id"
              to="/tesoreria"
              class="group inline-flex items-center gap-2.5 shrink-0 rounded-xl border border-subtle bg-elevated/80 px-3.5 py-2 hover:border-accent-border hover:bg-elevated transition"
            >
              <span
                class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-subtle text-muted group-hover:text-brand transition"
              >
                <component :is="iconoCuenta(cuenta.tipo)" class="h-3.5 w-3.5" />
              </span>
              <div class="min-w-0">
                <p class="text-[11px] font-medium text-muted leading-tight truncate max-w-36">
                  {{ cuenta.nombre }}
                </p>
                <p class="tabular-nums text-xs sm:text-sm font-bold text-main leading-tight mt-0.5">
                  {{ formatearSaldoCuenta(cuenta.saldo_actual) }}
                </p>
              </div>
            </RouterLink>
          </div>

          <p v-else class="text-xs text-muted">
            No hay cuentas activas registradas. Crea una en el módulo de Tesorería.
          </p>
        </div>
      </div>
    </section>

    <!-- 2. CUADRÍCULA 2x2 DE ACCIONES RÁPIDAS (BENTO GRID TÁCTIL) -->
    <section aria-label="Acciones rápidas">
      <div class="grid grid-cols-2 gap-3 sm:gap-4">
        <RouterLink
          v-for="accion in accionesRapidas"
          :key="accion.titulo"
          :to="accion.to"
          class="group relative flex flex-col justify-between rounded-2xl p-4 sm:p-5 transition-all duration-150 active:scale-[0.99]"
          :class="
            accion.destacada
              ? 'bg-gold-metallic text-slate-950 shadow-md hover:brightness-105 border border-amber-400/60'
              : 'bg-surface text-main border border-subtle hover:border-accent-border hover:bg-elevated/60'
          "
        >
          <div class="flex items-start justify-between gap-2">
            <span
              class="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl transition"
              :class="
                accion.destacada
                  ? 'bg-slate-950/15 text-slate-950'
                  : 'bg-elevated border border-subtle text-brand group-hover:bg-brand-soft group-hover:border-accent-border'
              "
            >
              <component :is="accion.icon" class="h-5 w-5" />
            </span>

            <ArrowRight
              class="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              :class="accion.destacada ? 'text-slate-950/75' : 'text-muted group-hover:text-brand'"
            />
          </div>

          <div class="mt-4">
            <h2
              class="text-sm sm:text-base font-bold tracking-tight leading-snug"
              :class="accion.destacada ? 'text-slate-950' : 'text-main'"
            >
              {{ accion.titulo }}
            </h2>
            <p
              class="mt-1 text-xs leading-relaxed line-clamp-2"
              :class="accion.destacada ? 'text-slate-900/80 font-medium' : 'text-muted'"
            >
              {{ accion.descripcion }}
            </p>
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- 3. SECCIÓN "RENDIMIENTO DEL NEGOCIO" (GRÁFICA MENSUAL) -->
    <section class="rounded-2xl bg-surface border border-subtle p-5 sm:p-6 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <BarChart3 class="h-4 w-4 text-brand" />
            <h2 class="text-base sm:text-lg font-bold text-main tracking-tight">
              Rendimiento del Negocio
            </h2>
          </div>
          <p class="text-xs text-muted mt-0.5">
            Evolución diaria acumulada · {{ nombreMesActual }}
          </p>
        </div>

        <div class="flex items-center gap-3 self-start sm:self-auto">
          <!-- Selector de pestañas [Ventas] vs [Ganancias] -->
          <div
            class="inline-flex rounded-xl bg-elevated border border-subtle p-1"
            role="tablist"
            aria-label="Métrica de rendimiento"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="metricaActiva === 'ventas'"
              @click="metricaActiva = 'ventas'"
              class="rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer"
              :class="
                metricaActiva === 'ventas'
                  ? 'bg-brand text-brand-contrast shadow-xs'
                  : 'text-muted hover:text-main'
              "
            >
              Ventas
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="metricaActiva === 'ganancias'"
              @click="metricaActiva = 'ganancias'"
              class="rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer"
              :class="
                metricaActiva === 'ganancias'
                  ? 'bg-success text-white shadow-xs'
                  : 'text-muted hover:text-main'
              "
            >
              Ganancias
            </button>
          </div>

          <RouterLink
            to="/reportes"
            class="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand transition"
          >
            <span>Reportes</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>
      </div>

      <!-- Acumulado del mes + variación -->
      <div class="flex flex-wrap items-baseline gap-3">
        <p class="tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-main">
          {{ formatearCOP(totalMesSeleccionado) }}
        </p>
        <StatusBadge :variant="badgeVariacionVariant" class="tabular-nums">
          {{ textoVariacion }}
        </StatusBadge>
      </div>

      <!-- Gráfica SVG interactiva -->
      <div class="relative pt-2" @mouseleave="diaActivoIndice = null">
        <!-- Tooltip flotante -->
        <div
          v-if="puntoSeleccionado"
          :style="tooltipEstilo"
          class="pointer-events-none absolute top-0 z-20 rounded-xl border border-subtle bg-elevated/95 backdrop-blur px-3 py-2 shadow-lg text-xs min-w-40"
        >
          <p class="font-semibold text-main mb-1">
            {{ puntoSeleccionado.dia }} {{ mesCortoActual }}
          </p>
          <div class="flex items-center justify-between gap-4">
            <span class="text-muted">Ventas:</span>
            <span class="tabular-nums font-semibold text-brand">
              {{ formatearCOP(puntoSeleccionado.ventas) }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-4 mt-0.5">
            <span class="text-muted">Ganancias:</span>
            <span class="tabular-nums font-semibold text-success">
              {{ formatearCOP(puntoSeleccionado.ganancias) }}
            </span>
          </div>
        </div>

        <svg
          :viewBox="`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`"
          class="w-full h-52 sm:h-60 overflow-visible select-none"
          role="img"
          :aria-label="`Gráfica diaria de ${metricaActiva} de ${nombreMesActual}`"
        >
          <defs>
            <linearGradient :id="idGradiente" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" :stop-color="colorTrazo" stop-opacity="0.30" />
              <stop offset="100%" :stop-color="colorTrazo" stop-opacity="0.01" />
            </linearGradient>
          </defs>

          <!-- Líneas guía horizontales + etiquetas eje Y -->
          <g v-for="(linea, i) in datosGrafica.lineasGuia" :key="i">
            <line
              :x1="PADDING.left"
              :x2="SVG_WIDTH - PADDING.right"
              :y1="linea.y"
              :y2="linea.y"
              stroke="var(--border-subtle)"
              stroke-dasharray="4 4"
              stroke-width="1"
            />
            <text
              :x="PADDING.left - 8"
              :y="linea.y + 4"
              text-anchor="end"
              fill="var(--text-muted)"
              font-size="11"
              class="tabular-nums"
            >
              {{ linea.etiqueta }}
            </text>
          </g>

          <!-- Área degradada -->
          <path
            v-if="datosGrafica.areaPath"
            :d="datosGrafica.areaPath"
            :fill="`url(#${idGradiente})`"
          />

          <!-- Línea principal -->
          <path
            v-if="datosGrafica.lineaPath"
            :d="datosGrafica.lineaPath"
            fill="none"
            :stroke="colorTrazo"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- Línea guía vertical y punto activo al pasar el cursor -->
          <g v-if="puntoSeleccionado">
            <line
              :x1="puntoSeleccionado.x"
              :x2="puntoSeleccionado.x"
              :y1="PADDING.top"
              :y2="PADDING.top + CHART_H"
              :stroke="colorTrazo"
              stroke-width="1"
              stroke-dasharray="3 3"
              opacity="0.7"
            />
            <circle
              :cx="puntoSeleccionado.x"
              :cy="puntoSeleccionado.y"
              r="5.5"
              :fill="colorTrazo"
              stroke="var(--bg-surface)"
              stroke-width="2.5"
            />
          </g>

          <!-- Etiquetas eje X -->
          <g v-for="etiqueta in datosGrafica.etiquetasX" :key="`x-${etiqueta.dia}`">
            <text
              :x="etiqueta.x"
              :y="SVG_HEIGHT - 6"
              text-anchor="middle"
              fill="var(--text-muted)"
              font-size="11"
              class="tabular-nums"
            >
              {{ etiqueta.dia }}
            </text>
          </g>

          <!-- Zonas interactivas invisibles por día -->
          <rect
            v-for="punto in datosGrafica.puntos"
            :key="`hit-${punto.dia}`"
            :x="punto.x - datosGrafica.pasoX / 2"
            :y="PADDING.top"
            :width="Math.max(datosGrafica.pasoX, 12)"
            :height="CHART_H"
            fill="transparent"
            class="cursor-pointer"
            @mouseenter="diaActivoIndice = punto.indice"
            @click="diaActivoIndice = punto.indice"
          />
        </svg>

        <p
          v-if="!dashboardStore.loading && !datosGrafica.hayDatos"
          class="text-center text-xs text-muted mt-1"
        >
          Aún no se registran movimientos de {{ metricaActiva }} en el mes actual.
        </p>
      </div>
    </section>

    <!-- 4. FILA INFERIOR: 2 TARJETAS COMPACTAS LADO A LADO -->
    <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Tarjeta izquierda: KpiCard Ganancias de Hoy -->
      <KpiCard
        title="Ganancias de Hoy"
        :value="formatearCOP(dashboardStore.gananciasHoyTotal)"
        :subtitle="subtituloGananciasHoy"
        :icon="TrendingUp"
        variant="success"
      >
        <template #action>
          <span
            class="tabular-nums inline-flex items-center rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-muted"
          >
            Ventas hoy:
            <strong class="ml-1 text-main">
              {{ formatearCOP(dashboardStore.ventasHoyTotal) }}
            </strong>
          </span>
        </template>
      </KpiCard>

      <!-- Tarjeta derecha: Alertas de Stock Bajo -->
      <article class="rounded-2xl bg-surface border border-subtle p-4 sm:p-5 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                :class="
                  dashboardStore.cantidadStockBajo > 0
                    ? 'bg-danger/10 text-danger border-danger/25'
                    : 'bg-success/10 text-success border-success/25'
                "
              >
                <AlertTriangle v-if="dashboardStore.cantidadStockBajo > 0" class="h-5 w-5" />
                <CheckCircle2 v-else class="h-5 w-5" />
              </div>
              <h3 class="text-xs sm:text-sm font-medium text-muted truncate">
                Alertas de Stock Bajo
              </h3>
            </div>

            <StatusBadge
              :variant="dashboardStore.cantidadStockBajo > 0 ? 'danger' : 'success'"
              class="tabular-nums"
            >
              {{
                dashboardStore.cantidadStockBajo > 0
                  ? `${dashboardStore.cantidadStockBajo} críticos`
                  : '0 alertas'
              }}
            </StatusBadge>
          </div>

          <!-- Lista compacta de hasta 4 productos críticos -->
          <ul
            v-if="productosCriticosTop.length > 0"
            class="mt-3.5 divide-y divide-subtle"
          >
            <li
              v-for="producto in productosCriticosTop"
              :key="producto.id"
              class="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div class="min-w-0">
                <p class="font-medium text-main truncate">
                  {{ producto.nombre }}
                </p>
                <p class="text-[11px] text-muted truncate">
                  SKU: {{ producto.sku || 'Sin SKU' }} · Mín:
                  <span class="tabular-nums">
                    {{ formatearCantidad(producto.stock_minimo, producto.unidad_medida) }}
                  </span>
                </p>
              </div>
              <span
                class="tabular-nums shrink-0 rounded-lg bg-danger/10 border border-danger/25 px-2 py-0.5 text-xs font-bold text-danger"
              >
                {{ formatearCantidad(producto.stock_actual, producto.unidad_medida) }}
              </span>
            </li>
          </ul>

          <p v-else class="mt-3.5 text-xs sm:text-sm text-muted">
            Todo el inventario activo se encuentra por encima de su stock mínimo.
          </p>
        </div>

        <div class="mt-4 pt-3 border-t border-subtle flex items-center justify-between">
          <span class="text-xs text-muted">
            {{
              dashboardStore.cantidadStockBajo > 4
                ? `Mostrando 4 de ${dashboardStore.cantidadStockBajo} productos`
                : 'Control preventivo de existencias'
            }}
          </span>
          <RouterLink
            to="/inventario"
            class="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>Ir a Inventario</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>
      </article>
    </section>
  </div>
</template>
