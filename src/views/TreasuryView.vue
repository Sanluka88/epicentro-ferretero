<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  AlertCircle,
  ArrowRightLeft,
  Banknote,
  CheckCircle2,
  Eye,
  EyeOff,
  FilterX,
  Landmark,
  Plus,
  Power,
  Receipt,
  RefreshCw,
  Smartphone,
  Wallet,
} from 'lucide-vue-next'
import AccountFormModal from '@/components/treasury/AccountFormModal.vue'
import ExpenseModal from '@/components/treasury/ExpenseModal.vue'
import TransferModal from '@/components/treasury/TransferModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP, formatearFecha } from '@/utils/formatters'

const treasuryStore = useTreasuryStore()

const ocultarSaldos = ref(false)
const modalNuevaCuenta = ref(false)
const modalGasto = ref(false)
const modalTransferencia = ref(false)
const togglingCuentaId = ref(null)
const feedbackMensaje = ref('')
let feedbackTimer = null

const filtros = reactive({
  cuenta_id: '',
  tipo_movimiento: '',
  fechaDesde: '',
  fechaHasta: '',
})

const TIPOS_MOVIMIENTO = [
  { value: 'INGRESO_VENTA', label: 'Ingreso Venta', variant: 'success', esEgresoPorDefecto: false },
  { value: 'ABONO_FIADO', label: 'Abono Fiado', variant: 'success', esEgresoPorDefecto: false },
  { value: 'EGRESO_COMPRA', label: 'Egreso Compra', variant: 'danger', esEgresoPorDefecto: true },
  { value: 'GASTO_OPERATIVO', label: 'Gasto Operativo', variant: 'danger', esEgresoPorDefecto: true },
  {
    value: 'TRANSFERENCIA_INTERNA',
    label: 'Transferencia',
    variant: 'warning',
    esEgresoPorDefecto: false,
  },
]

const TIPO_MOVIMIENTO_MAP = Object.fromEntries(
  TIPOS_MOVIMIENTO.map((item) => [item.value, item])
)

const ICONO_POR_TIPO_CUENTA = {
  BANCO: Landmark,
  BILLETERA: Smartphone,
  EFECTIVO: Banknote,
}

const ETIQUETA_TIPO_CUENTA = {
  BANCO: 'Banco',
  BILLETERA: 'Billetera digital',
  EFECTIVO: 'Efectivo',
}

const hayFiltrosActivos = computed(() =>
  Boolean(
    filtros.cuenta_id ||
      filtros.tipo_movimiento ||
      filtros.fechaDesde ||
      filtros.fechaHasta
  )
)

const valorLiquidezKpi = computed(() =>
  ocultarSaldos.value ? '$ ••••••••' : formatearCOP(treasuryStore.saldoTotalConsolidado)
)

const subtituloLiquidez = computed(() => {
  const activas = treasuryStore.cuentasActivas.length
  const total = treasuryStore.cuentas.length
  return `${activas} cuenta${activas === 1 ? '' : 's'} activa${activas === 1 ? '' : 's'} de ${total} registrada${total === 1 ? '' : 's'}`
})

function mostrarFeedback(mensaje) {
  feedbackMensaje.value = mensaje
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
  feedbackTimer = setTimeout(() => {
    feedbackMensaje.value = ''
  }, 4000)
}

function obtenerIconoCuenta(tipo) {
  return ICONO_POR_TIPO_CUENTA[tipo] || Landmark
}

function obtenerConfigTipoMovimiento(tipo) {
  return (
    TIPO_MOVIMIENTO_MAP[tipo] || {
      label: tipo || 'Movimiento',
      variant: 'neutral',
      esEgresoPorDefecto: false,
    }
  )
}

function formatearMontoMovimiento(movimiento) {
  const montoNum = Number(movimiento.monto) || 0
  if (montoNum === 0) {
    return { texto: '$ 0', clase: 'text-muted' }
  }

  const config = obtenerConfigTipoMovimiento(movimiento.tipo_movimiento)
  const esNegativoExplicito = montoNum < 0
  const esSalida = esNegativoExplicito || config.esEgresoPorDefecto
  const valorAbsoluto = formatearCOP(Math.abs(montoNum))

  return esSalida
    ? { texto: `-${valorAbsoluto}`, clase: 'text-danger' }
    : { texto: `+${valorAbsoluto}`, clase: 'text-success' }
}

async function recargarTodo() {
  try {
    await Promise.all([
      treasuryStore.cargarCuentas(),
      treasuryStore.cargarMovimientos({ ...filtros }),
    ])
  } catch {
    // El error queda expuesto en treasuryStore.error
  }
}

function limpiarFiltros() {
  filtros.cuenta_id = ''
  filtros.tipo_movimiento = ''
  filtros.fechaDesde = ''
  filtros.fechaHasta = ''
}

async function handleToggleEstado(cuenta) {
  if (togglingCuentaId.value) return
  togglingCuentaId.value = cuenta.id
  const nuevoEstado = !cuenta.activa
  try {
    await treasuryStore.toggleEstadoCuenta(cuenta.id, nuevoEstado)
    mostrarFeedback(
      `Cuenta "${cuenta.nombre}" ${nuevoEstado ? 'activada' : 'desactivada'} correctamente.`
    )
  } catch {
    // El error queda expuesto en treasuryStore.error
  } finally {
    togglingCuentaId.value = null
  }
}

watch(
  () => ({ ...filtros }),
  async (nuevosFiltros) => {
    try {
      await treasuryStore.cargarMovimientos(nuevosFiltros)
    } catch {
      // El error queda expuesto en treasuryStore.error
    }
  }
)

onMounted(() => {
  recargarTodo()
})

onUnmounted(() => {
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
})
</script>

<template>
  <div class="space-y-6">
    <!-- Cabecera ejecutiva y acciones rápidas -->
    <section class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="min-w-0">
        <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-main">
          Tesorería y Cuentas
        </h2>
        <p class="mt-0.5 text-sm text-muted">
          Control de liquidez consolidada, cuentas disponibles y libro mayor auditado.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <BaseButton variant="primary" @click="modalNuevaCuenta = true">
          <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Nueva Cuenta</span>
        </BaseButton>

        <BaseButton
          variant="secondary"
          :disabled="treasuryStore.cuentasActivas.length === 0"
          @click="modalGasto = true"
        >
          <Receipt class="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <span>Registrar Gasto</span>
        </BaseButton>

        <BaseButton
          variant="secondary"
          :disabled="treasuryStore.cuentasActivas.length < 2"
          @click="modalTransferencia = true"
        >
          <ArrowRightLeft class="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <span>Transferir</span>
        </BaseButton>
      </div>
    </section>

    <!-- Mensajes de feedback o error -->
    <div
      v-if="feedbackMensaje"
      role="status"
      class="flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ feedbackMensaje }}</span>
    </div>

    <div
      v-if="treasuryStore.error"
      role="alert"
      class="flex items-start justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <div class="flex items-start gap-2.5">
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ treasuryStore.error }}</span>
      </div>
      <button
        type="button"
        class="shrink-0 text-xs font-semibold underline hover:no-underline cursor-pointer"
        @click="recargarTodo"
      >
        Reintentar
      </button>
    </div>

    <!-- KPI Principal de Liquidez Total Consolidada -->
    <section class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <KpiCard
        class="lg:col-span-2"
        title="Liquidez Total Consolidada"
        :value="valorLiquidezKpi"
        :subtitle="subtituloLiquidez"
        :icon="Wallet"
        variant="brand"
      >
        <template #action>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-elevated px-2.5 py-1.5 text-xs font-medium text-muted hover:text-main hover:border-accent-border transition cursor-pointer"
            :aria-label="ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'"
            :title="ocultarSaldos ? 'Mostrar saldos en mostrador' : 'Ocultar saldos en mostrador'"
            @click="ocultarSaldos = !ocultarSaldos"
          >
            <EyeOff v-if="ocultarSaldos" class="h-4 w-4 text-brand" aria-hidden="true" />
            <Eye v-else class="h-4 w-4" aria-hidden="true" />
            <span class="hidden sm:inline">{{ ocultarSaldos ? 'Mostrar' : 'Ocultar' }}</span>
          </button>
        </template>
      </KpiCard>

      <div class="rounded-2xl bg-surface border border-subtle p-4 sm:p-5 flex flex-col justify-between gap-3">
        <div>
          <p class="text-xs sm:text-sm font-medium text-muted">Resumen Operativo</p>
          <p class="mt-2 tabular-nums text-2xl font-bold text-main">
            {{ treasuryStore.movimientos.length }}
          </p>
          <p class="mt-0.5 text-xs text-muted">
            Movimiento(s) visibles en el libro mayor
          </p>
        </div>

        <div class="flex items-center justify-between pt-3 border-t border-subtle text-xs">
          <span class="text-muted">Sincronización Supabase</span>
          <button
            type="button"
            :disabled="treasuryStore.loading"
            class="inline-flex items-center gap-1.5 font-semibold text-brand hover:text-brand-hover transition cursor-pointer disabled:opacity-50"
            @click="recargarTodo"
          >
            <RefreshCw
              class="h-3.5 w-3.5"
              :class="{ 'animate-spin': treasuryStore.loading }"
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Grid de tarjetas de Cuentas Bancarias -->
    <section class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-base font-semibold text-main">Cuentas Registradas</h3>
        <span class="text-xs text-muted tabular-nums">
          {{ treasuryStore.cuentas.length }} total
        </span>
      </div>

      <div
        v-if="treasuryStore.loading && treasuryStore.cuentas.length === 0"
        class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="h-40 rounded-2xl border border-subtle bg-surface p-5 animate-pulse"
        />
      </div>

      <div
        v-else-if="treasuryStore.cuentas.length === 0"
        class="rounded-2xl border border-dashed border-subtle bg-surface p-8 text-center"
      >
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <Landmark class="h-6 w-6" aria-hidden="true" />
        </div>
        <h4 class="mt-3 text-sm font-semibold text-main">No hay cuentas registradas</h4>
        <p class="mt-1 text-xs text-muted max-w-sm mx-auto">
          Crea tu primera cuenta bancaria, billetera digital o caja en efectivo para comenzar a
          registrar ingresos y gastos.
        </p>
        <div class="mt-4">
          <BaseButton size="sm" variant="primary" @click="modalNuevaCuenta = true">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Crear primera cuenta</span>
          </BaseButton>
        </div>
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <article
          v-for="cuenta in treasuryStore.cuentas"
          :key="cuenta.id"
          class="rounded-2xl bg-surface border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
          :class="
            cuenta.activa
              ? 'border-subtle hover:border-accent-border'
              : 'border-subtle/70 opacity-75'
          "
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                :class="
                  cuenta.activa
                    ? 'bg-brand-soft text-brand border-accent-border'
                    : 'bg-elevated text-muted border-subtle'
                "
              >
                <component :is="obtenerIconoCuenta(cuenta.tipo)" class="h-5 w-5" aria-hidden="true" />
              </div>

              <div class="min-w-0">
                <h4 class="text-sm font-semibold text-main truncate">
                  {{ cuenta.nombre }}
                </h4>
                <p class="text-xs text-muted truncate">
                  {{ ETIQUETA_TIPO_CUENTA[cuenta.tipo] || cuenta.tipo }}
                </p>
              </div>
            </div>

            <StatusBadge
              :variant="cuenta.activa ? 'success' : 'neutral'"
              :label="cuenta.activa ? 'Activa' : 'Inactiva'"
            />
          </div>

          <div class="space-y-1">
            <p class="text-xs text-muted truncate">
              <span class="font-medium">Cuenta:</span>
              <span class="tabular-nums ml-1">
                {{ cuenta.numero_cuenta || 'Sin número asignado' }}
              </span>
            </p>
            <p class="tabular-nums text-2xl font-bold tracking-tight text-main">
              {{ ocultarSaldos ? '$ ••••••' : formatearCOP(cuenta.saldo_actual) }}
            </p>
          </div>

          <div class="pt-3 border-t border-subtle flex items-center justify-between gap-2">
            <span class="text-[11px] text-muted">
              Creada {{ formatearFecha(cuenta.creado_en) }}
            </span>

            <button
              type="button"
              :disabled="togglingCuentaId === cuenta.id"
              @click="handleToggleEstado(cuenta)"
              class="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-muted hover:text-main hover:border-accent-border transition cursor-pointer disabled:opacity-50"
            >
              <Power class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ cuenta.activa ? 'Desactivar' : 'Activar' }}</span>
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- Sección Libro Mayor Auditado -->
    <section class="rounded-2xl bg-surface border border-subtle overflow-hidden">
      <div class="px-4 py-4 sm:px-6 border-b border-subtle space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 class="text-base font-semibold text-main">Libro Mayor Auditado</h3>
            <p class="text-xs text-muted">
              Historial inmutable de movimientos financieros (últimos 100 registros).
            </p>
          </div>

          <button
            v-if="hayFiltrosActivos"
            type="button"
            @click="limpiarFiltros"
            class="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer"
          >
            <FilterX class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpiar filtros</span>
          </button>
        </div>

        <!-- Barra de filtros -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label for="filtro-cuenta" class="block text-xs font-medium text-muted mb-1">
              Cuenta
            </label>
            <select
              id="filtro-cuenta"
              v-model="filtros.cuenta_id"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs sm:text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              <option value="">Todas las cuentas</option>
              <option v-for="cuenta in treasuryStore.cuentas" :key="cuenta.id" :value="cuenta.id">
                {{ cuenta.nombre }}
              </option>
            </select>
          </div>

          <div>
            <label for="filtro-tipo" class="block text-xs font-medium text-muted mb-1">
              Tipo de movimiento
            </label>
            <select
              id="filtro-tipo"
              v-model="filtros.tipo_movimiento"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs sm:text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              <option value="">Todos los tipos</option>
              <option v-for="tipo in TIPOS_MOVIMIENTO" :key="tipo.value" :value="tipo.value">
                {{ tipo.label }}
              </option>
            </select>
          </div>

          <div>
            <label for="filtro-desde" class="block text-xs font-medium text-muted mb-1">
              Fecha desde
            </label>
            <input
              id="filtro-desde"
              v-model="filtros.fechaDesde"
              type="date"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs sm:text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="filtro-hasta" class="block text-xs font-medium text-muted mb-1">
              Fecha hasta
            </label>
            <input
              id="filtro-hasta"
              v-model="filtros.fechaHasta"
              type="date"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs sm:text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </div>

      <!-- Estado vacío o cargando -->
      <div
        v-if="treasuryStore.loading && treasuryStore.movimientos.length === 0"
        class="p-6 space-y-3"
      >
        <div v-for="n in 4" :key="n" class="h-12 rounded-xl bg-elevated animate-pulse" />
      </div>

      <div
        v-else-if="treasuryStore.movimientos.length === 0"
        class="px-6 py-10 text-center"
      >
        <p class="text-sm font-medium text-main">Sin movimientos para los filtros seleccionados</p>
        <p class="mt-1 text-xs text-muted">
          Los ingresos por ventas, compras, abonos, gastos y transferencias aparecerán aquí.
        </p>
      </div>

      <template v-else>
        <!-- Tabla Desktop -->
        <div class="hidden md:block overflow-x-auto">
          <table class="min-w-full divide-y divide-subtle text-sm">
            <thead class="bg-elevated/60 text-xs font-semibold uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" class="px-5 py-3 text-left">Fecha</th>
                <th scope="col" class="px-5 py-3 text-left">Cuenta</th>
                <th scope="col" class="px-5 py-3 text-left">Tipo</th>
                <th scope="col" class="px-5 py-3 text-left">Descripción</th>
                <th scope="col" class="px-5 py-3 text-left">Responsable</th>
                <th scope="col" class="px-5 py-3 text-right">Monto</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-subtle">
              <tr
                v-for="mov in treasuryStore.movimientos"
                :key="mov.id"
                class="hover:bg-elevated/40 transition-colors"
              >
                <td class="px-5 py-3.5 whitespace-nowrap text-xs text-muted tabular-nums">
                  {{ formatearFecha(mov.fecha, true) }}
                </td>
                <td class="px-5 py-3.5 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <component
                      :is="obtenerIconoCuenta(mov.cuentas_bancarias?.tipo)"
                      class="h-4 w-4 text-muted shrink-0"
                      aria-hidden="true"
                    />
                    <span class="font-medium text-main">
                      {{ mov.cuentas_bancarias?.nombre || '—' }}
                    </span>
                  </div>
                </td>
                <td class="px-5 py-3.5 whitespace-nowrap">
                  <StatusBadge
                    :variant="obtenerConfigTipoMovimiento(mov.tipo_movimiento).variant"
                    :label="obtenerConfigTipoMovimiento(mov.tipo_movimiento).label"
                  />
                </td>
                <td class="px-5 py-3.5 text-main max-w-xs truncate" :title="mov.descripcion || ''">
                  {{ mov.descripcion || '—' }}
                </td>
                <td class="px-5 py-3.5 whitespace-nowrap text-muted">
                  {{ mov.perfiles_usuarios?.nombre || 'Sistema' }}
                </td>
                <td
                  class="px-5 py-3.5 whitespace-nowrap text-right font-semibold tabular-nums"
                  :class="formatearMontoMovimiento(mov).clase"
                >
                  {{ formatearMontoMovimiento(mov).texto }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Tarjetas Móvil -->
        <div class="md:hidden divide-y divide-subtle">
          <article
            v-for="mov in treasuryStore.movimientos"
            :key="mov.id"
            class="p-4 space-y-2.5"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <StatusBadge
                  :variant="obtenerConfigTipoMovimiento(mov.tipo_movimiento).variant"
                  :label="obtenerConfigTipoMovimiento(mov.tipo_movimiento).label"
                />
                <p class="mt-1.5 text-xs text-muted tabular-nums">
                  {{ formatearFecha(mov.fecha, true) }}
                </p>
              </div>

              <span
                class="tabular-nums text-base font-bold shrink-0"
                :class="formatearMontoMovimiento(mov).clase"
              >
                {{ formatearMontoMovimiento(mov).texto }}
              </span>
            </div>

            <p class="text-sm text-main">
              {{ mov.descripcion || 'Sin descripción' }}
            </p>

            <div class="flex items-center justify-between gap-2 text-xs text-muted pt-1">
              <span class="inline-flex items-center gap-1.5 truncate">
                <component
                  :is="obtenerIconoCuenta(mov.cuentas_bancarias?.tipo)"
                  class="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span class="truncate">{{ mov.cuentas_bancarias?.nombre || '—' }}</span>
              </span>
              <span class="shrink-0">Resp: {{ mov.perfiles_usuarios?.nombre || 'Sistema' }}</span>
            </div>
          </article>
        </div>
      </template>
    </section>

    <!-- Modales de Tesorería -->
    <AccountFormModal
      v-model="modalNuevaCuenta"
      @saved="mostrarFeedback('Cuenta creada exitosamente.')"
    />
    <ExpenseModal
      v-model="modalGasto"
      @saved="mostrarFeedback('Gasto operativo registrado correctamente.')"
    />
    <TransferModal
      v-model="modalTransferencia"
      @saved="mostrarFeedback('Transferencia interna realizada correctamente.')"
    />
  </div>
</template>
