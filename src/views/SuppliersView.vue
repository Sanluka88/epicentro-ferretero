<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  Mail,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Wallet,
} from 'lucide-vue-next'
import PayPurchaseModal from '@/components/suppliers/PayPurchaseModal.vue'
import PurchaseFormModal from '@/components/suppliers/PurchaseFormModal.vue'
import SupplierDocsModal from '@/components/suppliers/SupplierDocsModal.vue'
import SupplierFormModal from '@/components/suppliers/SupplierFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { useSuppliersStore } from '@/stores/suppliersStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP, formatearCantidad, formatearFecha } from '@/utils/formatters'

const suppliersStore = useSuppliersStore()
const treasuryStore = useTreasuryStore()

const pestanaActiva = ref('compras')
const filtroEstado = ref('TODOS')
const busquedaCompras = ref('')
const busquedaProveedores = ref('')
const comprasExpandidas = ref(new Set())

const modalProveedor = ref(false)
const proveedorEditando = ref(null)

const modalDocs = ref(false)
const proveedorDocs = ref(null)

const modalCompra = ref(false)

const modalPago = ref(false)
const compraAPagar = ref(null)

const feedbackMensaje = ref('')
const feedbackTipo = ref('success')
let feedbackTimer = null

const FILTROS_ESTADO = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'PENDIENTE_TRANSFERENCIA', label: 'Pendientes de transferencia' },
  { value: 'PAGADO', label: 'Pagadas' },
]

const conteoEstados = computed(() => {
  const todas = suppliersStore.compras.length
  const pendientes = suppliersStore.comprasPendientesCount
  const pagadas = todas - pendientes
  return {
    TODOS: todas,
    PENDIENTE_TRANSFERENCIA: pendientes,
    PAGADO: pagadas,
  }
})

const comprasFiltradas = computed(() => {
  const termino = busquedaCompras.value.trim().toLowerCase()

  return suppliersStore.compras.filter((compra) => {
    if (filtroEstado.value !== 'TODOS' && compra.estado_pago !== filtroEstado.value) {
      return false
    }

    if (!termino) return true

    const factura = (compra.numero_factura_proveedor || '').toLowerCase()
    const proveedor = (compra.proveedores?.razon_social || '').toLowerCase()
    const nit = (compra.proveedores?.nit || '').toLowerCase()
    const coincideProducto = (compra.detalle_compras ?? []).some((det) => {
      const nombre = (det.productos?.nombre || '').toLowerCase()
      const sku = (det.productos?.sku || '').toLowerCase()
      return nombre.includes(termino) || sku.includes(termino)
    })

    return (
      factura.includes(termino) ||
      proveedor.includes(termino) ||
      nit.includes(termino) ||
      coincideProducto
    )
  })
})

const proveedoresFiltrados = computed(() => {
  const termino = busquedaProveedores.value.trim().toLowerCase()
  if (!termino) return suppliersStore.proveedores

  return suppliersStore.proveedores.filter(
    (prov) =>
      (prov.razon_social || '').toLowerCase().includes(termino) ||
      (prov.nit || '').toLowerCase().includes(termino)
  )
})

function mostrarFeedback(mensaje, tipo = 'success') {
  feedbackMensaje.value = mensaje
  feedbackTipo.value = tipo
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
  feedbackTimer = setTimeout(() => {
    feedbackMensaje.value = ''
  }, 5000)
}

async function recargarTodo() {
  try {
    await Promise.all([
      suppliersStore.cargarProveedores(),
      suppliersStore.cargarCompras(),
      treasuryStore.cargarCuentas(),
    ])
  } catch {
    // Error expuesto en suppliersStore.error
  }
}

function toggleDetalleCompra(compraId) {
  const siguiente = new Set(comprasExpandidas.value)
  if (siguiente.has(compraId)) {
    siguiente.delete(compraId)
  } else {
    siguiente.add(compraId)
  }
  comprasExpandidas.value = siguiente
}

function estaExpandida(compraId) {
  return comprasExpandidas.value.has(compraId)
}

function resumirItems(detalles = []) {
  if (!detalles.length) return 'Sin ítems registrados'
  const primero = detalles[0]?.productos?.nombre || 'Producto'
  if (detalles.length === 1) {
    return `${formatearCantidad(detalles[0].cantidad, detalles[0].productos?.unidad_medida)} • ${primero}`
  }
  return `${detalles.length} productos (${primero} +${detalles.length - 1})`
}

function abrirNuevoProveedor() {
  proveedorEditando.value = null
  modalProveedor.value = true
}

function abrirEditarProveedor(proveedor) {
  proveedorEditando.value = proveedor
  modalProveedor.value = true
}

function abrirDocsProveedor(proveedor) {
  proveedorDocs.value = proveedor
  modalDocs.value = true
}

function abrirPagoCompra(compra) {
  compraAPagar.value = compra
  modalPago.value = true
}

function handleProveedorGuardado({ esEdicion }) {
  mostrarFeedback(
    esEdicion
      ? 'Datos del proveedor actualizados correctamente.'
      : 'Proveedor registrado exitosamente.'
  )
}

function handleCompraGuardada(resultado) {
  pestanaActiva.value = 'compras'
  if (resultado?.telegramError) {
    mostrarFeedback(
      `Compra registrada y stock actualizado, pero no se pudo notificar por Telegram: ${resultado.telegramError}`,
      'warning'
    )
    return
  }

  mostrarFeedback(
    resultado?.telegramEnviado
      ? 'Compra registrada, stock/costos actualizados y orden enviada por Telegram.'
      : 'Compra registrada y stock/costos promedio actualizados correctamente.'
  )
}

function handlePagoConfirmado() {
  mostrarFeedback('Pago confirmado y egreso registrado en Tesorería.')
}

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
    <!-- Cabecera ejecutiva -->
    <section class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="min-w-0">
        <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-main">
          Proveedores y Compras
        </h2>
        <p class="mt-0.5 text-sm text-muted">
          Directorio de proveedores, bóveda documental legal, abastecimiento y control de transferencias.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <BaseButton variant="secondary" @click="abrirNuevoProveedor">
          <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Nuevo Proveedor</span>
        </BaseButton>

        <BaseButton variant="primary" @click="modalCompra = true">
          <ShoppingBag class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Registrar Compra</span>
        </BaseButton>
      </div>
    </section>

    <!-- Mensajes de estado -->
    <div
      v-if="feedbackMensaje"
      role="status"
      class="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm"
      :class="
        feedbackTipo === 'warning'
          ? 'border-warning/30 bg-warning/10 text-warning'
          : 'border-success/30 bg-success/10 text-success'
      "
    >
      <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ feedbackMensaje }}</span>
    </div>

    <div
      v-if="suppliersStore.error"
      role="alert"
      class="flex items-start justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <div class="flex items-start gap-2.5">
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ suppliersStore.error }}</span>
      </div>
      <button
        type="button"
        class="shrink-0 text-xs font-semibold underline hover:no-underline cursor-pointer"
        @click="recargarTodo"
      >
        Reintentar
      </button>
    </div>

    <!-- KPIs de Cuentas por Pagar -->
    <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <KpiCard
        title="Total Cuentas por Pagar"
        :value="formatearCOP(suppliersStore.totalPorPagar)"
        subtitle="Saldo acumulado en órdenes pendientes de transferencia"
        :icon="Wallet"
        :variant="suppliersStore.totalPorPagar > 0 ? 'warning' : 'success'"
      />

      <KpiCard
        title="Compras Pendientes de Transferencia"
        :value="suppliersStore.comprasPendientesCount"
        :subtitle="`${suppliersStore.proveedores.length} proveedor(es) en directorio • ${suppliersStore.compras.length} orden(es) históricas`"
        :icon="Clock"
        :variant="suppliersStore.comprasPendientesCount > 0 ? 'warning' : 'default'"
      >
        <template #action>
          <button
            type="button"
            :disabled="suppliersStore.loading"
            class="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-elevated px-2.5 py-1.5 text-xs font-medium text-muted hover:text-main hover:border-accent-border transition cursor-pointer disabled:opacity-50"
            @click="recargarTodo"
          >
            <RefreshCw
              class="h-3.5 w-3.5"
              :class="{ 'animate-spin': suppliersStore.loading }"
              aria-hidden="true"
            />
            <span class="hidden sm:inline">Actualizar</span>
          </button>
        </template>
      </KpiCard>
    </section>

    <!-- Navegación por 2 pestañas internas -->
    <section class="rounded-2xl bg-surface border border-subtle overflow-hidden">
      <div class="px-4 pt-3 sm:px-6 border-b border-subtle flex flex-wrap items-center justify-between gap-3">
        <nav class="flex items-center gap-1.5" aria-label="Secciones de proveedores y compras">
          <button
            type="button"
            @click="pestanaActiva = 'compras'"
            :class="[
              'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer -mb-px',
              pestanaActiva === 'compras'
                ? 'border-brand text-brand'
                : 'border-transparent text-muted hover:text-main',
            ]"
          >
            <Receipt class="h-4 w-4" aria-hidden="true" />
            <span>Órdenes de Compra</span>
            <span
              class="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold"
              :class="
                pestanaActiva === 'compras'
                  ? 'bg-brand-soft text-brand'
                  : 'bg-elevated text-muted'
              "
            >
              {{ suppliersStore.compras.length }}
            </span>
          </button>

          <button
            type="button"
            @click="pestanaActiva = 'proveedores'"
            :class="[
              'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer -mb-px',
              pestanaActiva === 'proveedores'
                ? 'border-brand text-brand'
                : 'border-transparent text-muted hover:text-main',
            ]"
          >
            <Building2 class="h-4 w-4" aria-hidden="true" />
            <span>Directorio de Proveedores</span>
            <span
              class="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold"
              :class="
                pestanaActiva === 'proveedores'
                  ? 'bg-brand-soft text-brand'
                  : 'bg-elevated text-muted'
              "
            >
              {{ suppliersStore.proveedores.length }}
            </span>
          </button>
        </nav>
      </div>

      <!-- PESTAÑA 1: ÓRDENES DE COMPRA -->
      <div v-if="pestanaActiva === 'compras'">
        <!-- Filtros y Buscador -->
        <div class="px-4 py-4 sm:px-6 border-b border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="filtro in FILTROS_ESTADO"
              :key="filtro.value"
              type="button"
              @click="filtroEstado = filtro.value"
              :class="[
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
                filtroEstado === filtro.value
                  ? 'bg-brand-soft text-brand border-accent-border'
                  : 'bg-elevated text-muted border-subtle hover:text-main hover:border-accent-border',
              ]"
            >
              <span>{{ filtro.label }}</span>
              <span class="tabular-nums opacity-80">
                ({{ conteoEstados[filtro.value] }})
              </span>
            </button>
          </div>

          <div class="relative w-full lg:w-80">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              v-model="busquedaCompras"
              type="text"
              placeholder="Buscar factura, proveedor, NIT o producto..."
              class="block w-full rounded-xl border border-subtle bg-elevated pl-9 pr-3.5 py-2 text-xs sm:text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <!-- Estado cargando / vacío -->
        <div
          v-if="suppliersStore.loading && suppliersStore.compras.length === 0"
          class="p-6 space-y-3"
        >
          <div v-for="n in 4" :key="n" class="h-14 rounded-xl bg-elevated animate-pulse" />
        </div>

        <div
          v-else-if="comprasFiltradas.length === 0"
          class="px-6 py-12 text-center"
        >
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <ShoppingBag class="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 class="mt-3 text-sm font-semibold text-main">
            {{
              suppliersStore.compras.length === 0
                ? 'Aún no hay órdenes de compra registradas'
                : 'No hay compras que coincidan con el filtro'
            }}
          </h3>
          <p class="mt-1 text-xs text-muted max-w-sm mx-auto">
            {{
              suppliersStore.compras.length === 0
                ? 'Registra la primera factura de compra para actualizar stock y calcular el costo promedio ponderado.'
                : 'Prueba limpiando el buscador o seleccionando otro estado de pago.'
            }}
          </p>
          <div v-if="suppliersStore.compras.length === 0" class="mt-4">
            <BaseButton size="sm" variant="primary" @click="modalCompra = true">
              <Plus class="h-4 w-4" aria-hidden="true" />
              <span>Registrar Compra</span>
            </BaseButton>
          </div>
        </div>

        <template v-else>
          <!-- Tabla Desktop -->
          <div class="hidden md:block overflow-x-auto">
            <table class="min-w-full divide-y divide-subtle text-sm">
              <thead class="bg-elevated/60 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" class="px-5 py-3 text-left">Fecha</th>
                  <th scope="col" class="px-5 py-3 text-left">N° Factura</th>
                  <th scope="col" class="px-5 py-3 text-left">Proveedor</th>
                  <th scope="col" class="px-5 py-3 text-left">Ítems</th>
                  <th scope="col" class="px-5 py-3 text-right">Total</th>
                  <th scope="col" class="px-5 py-3 text-left">Estado</th>
                  <th scope="col" class="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-subtle">
                <template v-for="compra in comprasFiltradas" :key="compra.id">
                  <tr class="hover:bg-elevated/40 transition-colors">
                    <td class="px-5 py-3.5 whitespace-nowrap text-xs text-muted tabular-nums">
                      {{ formatearFecha(compra.fecha_compra, true) }}
                    </td>

                    <td class="px-5 py-3.5 whitespace-nowrap">
                      <div class="flex items-center gap-1.5">
                        <span class="font-semibold text-main tabular-nums">
                          {{ compra.numero_factura_proveedor || 'Sin N°' }}
                        </span>
                        <span
                          v-if="compra.notificado_telegram"
                          title="Orden notificada por Telegram"
                          class="inline-flex items-center rounded-md bg-brand-soft p-1 text-brand"
                        >
                          <Bell class="h-3 w-3" aria-hidden="true" />
                        </span>
                      </div>
                      <p class="text-[11px] text-muted">
                        Reg: {{ compra.perfiles_usuarios?.nombre || 'Admin' }}
                      </p>
                    </td>

                    <td class="px-5 py-3.5">
                      <p class="font-medium text-main">
                        {{ compra.proveedores?.razon_social || '—' }}
                      </p>
                      <p class="text-xs text-muted tabular-nums">
                        NIT {{ compra.proveedores?.nit || 'N/A' }}
                      </p>
                    </td>

                    <td class="px-5 py-3.5 max-w-xs">
                      <button
                        type="button"
                        @click="toggleDetalleCompra(compra.id)"
                        class="inline-flex items-center gap-1.5 text-left text-xs font-medium text-main hover:text-brand transition cursor-pointer"
                      >
                        <Package class="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                        <span class="truncate">{{ resumirItems(compra.detalle_compras) }}</span>
                        <ChevronUp
                          v-if="estaExpandida(compra.id)"
                          class="h-3.5 w-3.5 text-brand shrink-0"
                          aria-hidden="true"
                        />
                        <ChevronDown
                          v-else
                          class="h-3.5 w-3.5 text-muted shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    </td>

                    <td class="px-5 py-3.5 whitespace-nowrap text-right font-bold text-main tabular-nums">
                      {{ formatearCOP(compra.total_pagado) }}
                    </td>

                    <td class="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge
                        :variant="
                          compra.estado_pago === 'PAGADO' ? 'success' : 'warning'
                        "
                        :label="
                          compra.estado_pago === 'PAGADO'
                            ? 'PAGADO'
                            : 'PENDIENTE TRANSFERENCIA'
                        "
                      />
                    </td>

                    <td class="px-5 py-3.5 whitespace-nowrap text-right">
                      <BaseButton
                        v-if="compra.estado_pago === 'PENDIENTE_TRANSFERENCIA'"
                        size="sm"
                        variant="primary"
                        @click="abrirPagoCompra(compra)"
                      >
                        <CreditCard class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Confirmar Pago</span>
                      </BaseButton>
                      <span
                        v-else
                        class="text-xs text-muted"
                      >
                        {{ compra.cuentas_bancarias?.nombre || 'Transferido' }}
                      </span>
                    </td>
                  </tr>

                  <!-- Fila expandible con detalle de ítems -->
                  <tr v-if="estaExpandida(compra.id)" class="bg-elevated/35">
                    <td colspan="7" class="px-6 py-3.5">
                      <div class="rounded-xl border border-subtle bg-surface overflow-hidden">
                        <div class="px-4 py-2 bg-elevated/60 border-b border-subtle flex items-center justify-between text-xs font-semibold text-muted">
                          <span>Detalle de productos recibidos</span>
                          <span class="tabular-nums">
                            {{ (compra.detalle_compras ?? []).length }} línea(s)
                          </span>
                        </div>
                        <div class="divide-y divide-subtle">
                          <div
                            v-for="det in compra.detalle_compras"
                            :key="det.id"
                            class="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
                          >
                            <div class="min-w-0">
                              <p class="font-medium text-main truncate">
                                {{ det.productos?.nombre || 'Producto' }}
                              </p>
                              <p class="text-muted tabular-nums">
                                SKU: {{ det.productos?.sku || 'N/A' }}
                              </p>
                            </div>
                            <div class="flex items-center gap-6 shrink-0 tabular-nums">
                              <span class="text-muted">
                                {{ formatearCantidad(det.cantidad, det.productos?.unidad_medida) }} ×
                                {{ formatearCOP(det.costo_unitario_compra) }}
                              </span>
                              <span class="font-semibold text-main min-w-24 text-right">
                                {{
                                  formatearCOP(
                                    (Number(det.cantidad) || 0) *
                                      (Number(det.costo_unitario_compra) || 0)
                                  )
                                }}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <!-- Tarjetas Móvil -->
          <div class="md:hidden divide-y divide-subtle">
            <article
              v-for="compra in comprasFiltradas"
              :key="compra.id"
              class="p-4 space-y-3"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <StatusBadge
                    :variant="compra.estado_pago === 'PAGADO' ? 'success' : 'warning'"
                    :label="
                      compra.estado_pago === 'PAGADO'
                        ? 'PAGADO'
                        : 'PENDIENTE TRANSFERENCIA'
                    "
                  />
                  <p class="mt-1.5 text-xs text-muted tabular-nums">
                    {{ formatearFecha(compra.fecha_compra, true) }}
                  </p>
                </div>

                <span class="tabular-nums text-lg font-bold text-main shrink-0">
                  {{ formatearCOP(compra.total_pagado) }}
                </span>
              </div>

              <div>
                <p class="text-sm font-semibold text-main">
                  {{ compra.proveedores?.razon_social || '—' }}
                </p>
                <p class="text-xs text-muted tabular-nums">
                  Factura: <strong class="text-main">{{ compra.numero_factura_proveedor || 'Sin N°' }}</strong> •
                  NIT {{ compra.proveedores?.nit || 'N/A' }}
                </p>
              </div>

              <button
                type="button"
                @click="toggleDetalleCompra(compra.id)"
                class="w-full flex items-center justify-between rounded-xl border border-subtle bg-elevated/50 px-3 py-2 text-xs font-medium text-main cursor-pointer"
              >
                <span class="truncate">{{ resumirItems(compra.detalle_compras) }}</span>
                <ChevronUp v-if="estaExpandida(compra.id)" class="h-4 w-4 text-brand shrink-0" />
                <ChevronDown v-else class="h-4 w-4 text-muted shrink-0" />
              </button>

              <div
                v-if="estaExpandida(compra.id)"
                class="rounded-xl border border-subtle bg-elevated/30 p-3 space-y-2 text-xs"
              >
                <div
                  v-for="det in compra.detalle_compras"
                  :key="det.id"
                  class="flex items-center justify-between gap-2"
                >
                  <span class="text-main truncate">{{ det.productos?.nombre || 'Producto' }}</span>
                  <span class="tabular-nums text-muted shrink-0">
                    {{ formatearCantidad(det.cantidad, det.productos?.unidad_medida) }} •
                    {{ formatearCOP(det.costo_unitario_compra) }}
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="text-xs text-muted">
                  {{
                    compra.estado_pago === 'PAGADO'
                      ? `Pagado con ${compra.cuentas_bancarias?.nombre || 'Banco'}`
                      : `Reg: ${compra.perfiles_usuarios?.nombre || 'Admin'}`
                  }}
                </span>

                <BaseButton
                  v-if="compra.estado_pago === 'PENDIENTE_TRANSFERENCIA'"
                  size="sm"
                  variant="primary"
                  @click="abrirPagoCompra(compra)"
                >
                  <CreditCard class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Confirmar Pago</span>
                </BaseButton>
              </div>
            </article>
          </div>
        </template>
      </div>

      <!-- PESTAÑA 2: DIRECTORIO DE PROVEEDORES -->
      <div v-else>
        <div class="px-4 py-4 sm:px-6 border-b border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p class="text-xs text-muted">
            Administra datos comerciales, cuentas bancarias para transferencias y documentos legales en PDF.
          </p>

          <div class="relative w-full sm:w-80">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              v-model="busquedaProveedores"
              type="text"
              placeholder="Buscar por razón social o NIT..."
              class="block w-full rounded-xl border border-subtle bg-elevated pl-9 pr-3.5 py-2 text-xs sm:text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <div
          v-if="suppliersStore.loading && suppliersStore.proveedores.length === 0"
          class="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          <div v-for="n in 3" :key="n" class="h-48 rounded-2xl bg-elevated animate-pulse" />
        </div>

        <div
          v-else-if="proveedoresFiltrados.length === 0"
          class="px-6 py-12 text-center"
        >
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <Building2 class="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 class="mt-3 text-sm font-semibold text-main">
            {{
              suppliersStore.proveedores.length === 0
                ? 'No hay proveedores registrados'
                : 'No se encontraron proveedores'
            }}
          </h3>
          <p class="mt-1 text-xs text-muted max-w-sm mx-auto">
            {{
              suppliersStore.proveedores.length === 0
                ? 'Agrega tus proveedores con sus datos bancarios y documentos legales (RUT, Cámara de Comercio).'
                : `Sin resultados para "${busquedaProveedores}".`
            }}
          </p>
          <div v-if="suppliersStore.proveedores.length === 0" class="mt-4">
            <BaseButton size="sm" variant="primary" @click="abrirNuevoProveedor">
              <Plus class="h-4 w-4" aria-hidden="true" />
              <span>Crear primer proveedor</span>
            </BaseButton>
          </div>
        </div>

        <div v-else class="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <article
            v-for="prov in proveedoresFiltrados"
            :key="prov.id"
            class="rounded-2xl bg-elevated/35 border border-subtle hover:border-accent-border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div class="space-y-3">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-start gap-3 min-w-0">
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-brand-soft text-brand">
                    <Building2 class="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div class="min-w-0">
                    <h3 class="text-sm font-semibold text-main truncate" :title="prov.razon_social">
                      {{ prov.razon_social }}
                    </h3>
                    <p class="text-xs text-muted tabular-nums">
                      NIT {{ prov.nit }}
                    </p>
                  </div>
                </div>

                <StatusBadge
                  :variant="prov.documentos_legales?.length ? 'success' : 'neutral'"
                  :label="`${prov.documentos_legales?.length || 0} doc(s)`"
                  :dot="false"
                />
              </div>

              <!-- Contacto -->
              <div class="space-y-1 text-xs text-muted">
                <p class="flex items-center gap-2 truncate">
                  <Phone class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span class="tabular-nums">{{ prov.telefono || 'Sin teléfono' }}</span>
                </p>
                <p class="flex items-center gap-2 truncate">
                  <Mail class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span class="truncate">{{ prov.email || 'Sin correo registrado' }}</span>
                </p>
              </div>

              <!-- Resumen Bancario -->
              <div class="rounded-xl border border-subtle bg-surface p-3 space-y-1 text-xs">
                <div class="flex items-center gap-1.5 font-semibold text-main">
                  <Landmark class="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                  <span>{{ prov.banco_nombre || 'Banco no registrado' }}</span>
                  <span v-if="prov.tipo_cuenta" class="text-muted font-normal">
                    ({{ prov.tipo_cuenta }})
                  </span>
                </div>
                <p class="text-muted tabular-nums">
                  Cta:
                  <strong class="text-main font-medium">{{
                    prov.numero_cuenta || 'Sin número'
                  }}</strong>
                </p>
                <p v-if="prov.titular_cuenta" class="text-muted truncate">
                  Titular: {{ prov.titular_cuenta }}
                </p>
              </div>
            </div>

            <div class="pt-3 border-t border-subtle flex flex-wrap items-center justify-between gap-2">
              <BaseButton
                size="sm"
                variant="secondary"
                @click="abrirDocsProveedor(prov)"
              >
                <FileText class="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span>Documentos Legales (PDF)</span>
              </BaseButton>

              <BaseButton
                size="sm"
                variant="ghost"
                @click="abrirEditarProveedor(prov)"
              >
                <Pencil class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Editar</span>
              </BaseButton>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- Modales de Proveedores y Compras -->
    <SupplierFormModal
      v-model="modalProveedor"
      :proveedor="proveedorEditando"
      @saved="handleProveedorGuardado"
    />

    <SupplierDocsModal
      v-model="modalDocs"
      :proveedor="proveedorDocs"
    />

    <PurchaseFormModal
      v-model="modalCompra"
      @saved="handleCompraGuardada"
    />

    <PayPurchaseModal
      v-model="modalPago"
      :compra="compraAPagar"
      @saved="handlePagoConfirmado"
    />
  </div>
</template>
