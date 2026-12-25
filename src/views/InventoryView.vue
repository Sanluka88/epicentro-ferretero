<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-vue-next'
import ProductFormModal, { UNIDADES_OPCIONES } from '@/components/inventory/ProductFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { useAuthStore } from '@/stores/authStore'
import { useInventoryStore } from '@/stores/inventoryStore'
import { formatearCOP, formatearCantidad, formatearPorcentaje } from '@/utils/formatters'

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const busqueda = ref('')
const filtroUnidad = ref('TODAS')
const soloStockBajo = ref(false)

const modalProductoAbierto = ref(false)
const productoEditando = ref(null)
const procesandoEstadoId = ref(null)
const imagenesConError = ref(new Set())

const feedbackMensaje = ref('')
const feedbackTipo = ref('success')
let feedbackTimer = null

const baseProductosVisibles = computed(() =>
  authStore.esAdmin ? inventoryStore.productos : inventoryStore.productosActivos
)

const unidadesFiltro = computed(() => {
  const predefinidas = UNIDADES_OPCIONES.map((unidad) => unidad.value)
  const existentes = baseProductosVisibles.value
    .map((producto) => producto.unidad_medida)
    .filter(Boolean)
  return Array.from(new Set([...predefinidas, ...existentes]))
})

const productosFiltrados = computed(() => {
  const termino = busqueda.value.trim().toLowerCase()

  return baseProductosVisibles.value.filter((producto) => {
    if (filtroUnidad.value !== 'TODAS' && producto.unidad_medida !== filtroUnidad.value) {
      return false
    }

    if (soloStockBajo.value && !esStockBajo(producto)) {
      return false
    }

    if (!termino) return true

    const nombre = (producto.nombre || '').toLowerCase()
    const sku = (producto.sku || '').toLowerCase()
    const codigoSiigo = (producto.codigo_siigo || '').toLowerCase()

    return (
      nombre.includes(termino) ||
      sku.includes(termino) ||
      codigoSiigo.includes(termino)
    )
  })
})

const hayFiltrosActivos = computed(
  () =>
    busqueda.value.trim() !== '' ||
    filtroUnidad.value !== 'TODAS' ||
    soloStockBajo.value
)

function esStockBajo(producto) {
  return (
    producto.activo === true &&
    Number(producto.stock_actual) <= Number(producto.stock_minimo)
  )
}

function calcularPrecioPiso(producto) {
  const costo = Number(producto.costo_compra_actual) || 0
  const margenMin = Number(producto.margen_minimo_porcentaje) || 0
  return costo * (1 + margenMin / 100)
}

function precioDebajoDelPiso(producto) {
  const costo = Number(producto.costo_compra_actual) || 0
  if (costo <= 0) return false
  return Number(producto.precio_venta_base) < calcularPrecioPiso(producto)
}

function mostrarFeedback(mensaje, tipo = 'success') {
  feedbackMensaje.value = mensaje
  feedbackTipo.value = tipo
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
  feedbackTimer = setTimeout(() => {
    feedbackMensaje.value = ''
  }, 4500)
}

function marcarImagenError(productoId) {
  const siguiente = new Set(imagenesConError.value)
  siguiente.add(productoId)
  imagenesConError.value = siguiente
}

function puedeMostrarFoto(producto) {
  return Boolean(producto.foto_url) && !imagenesConError.value.has(producto.id)
}

function limpiarFiltros() {
  busqueda.value = ''
  filtroUnidad.value = 'TODAS'
  soloStockBajo.value = false
}

async function recargarProductos() {
  try {
    imagenesConError.value = new Set()
    await inventoryStore.cargarProductos()
  } catch {
    // Error manejado por inventoryStore.error
  }
}

function abrirNuevoProducto() {
  if (!authStore.esAdmin) return
  productoEditando.value = null
  modalProductoAbierto.value = true
}

function abrirEditarProducto(producto) {
  if (!authStore.esAdmin) return
  productoEditando.value = producto
  modalProductoAbierto.value = true
}

function handleProductoGuardado({ esEdicion }) {
  imagenesConError.value = new Set()
  mostrarFeedback(
    esEdicion
      ? 'Producto actualizado correctamente en el catálogo.'
      : 'Producto registrado exitosamente en el inventario.'
  )
}

async function handleToggleEstado(producto) {
  if (!authStore.esAdmin || procesandoEstadoId.value) return

  procesandoEstadoId.value = producto.id
  const nuevoEstado = !producto.activo
  try {
    await inventoryStore.toggleEstadoProducto(producto.id, nuevoEstado)
    mostrarFeedback(
      nuevoEstado
        ? `"${producto.nombre}" fue reactivado en el catálogo.`
        : `"${producto.nombre}" fue desactivado del catálogo.`
    )
  } catch (err) {
    mostrarFeedback(
      err?.message || 'No se pudo actualizar el estado del producto.',
      'warning'
    )
  } finally {
    procesandoEstadoId.value = null
  }
}

onMounted(() => {
  recargarProductos()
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
          Inventario Multi-Unidad
        </h2>
        <p class="mt-0.5 text-sm text-muted">
          {{
            authStore.esAdmin
              ? 'Catálogo maestro, existencias fraccionadas, costos, precios piso y control de stock mínimo.'
              : 'Consulta en tiempo real de referencias disponibles, unidades, existencias y precios de venta.'
          }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <BaseButton
          variant="secondary"
          :disabled="inventoryStore.loading"
          @click="recargarProductos"
        >
          <RefreshCw
            class="h-4 w-4 shrink-0"
            :class="{ 'animate-spin': inventoryStore.loading }"
            aria-hidden="true"
          />
          <span>Actualizar</span>
        </BaseButton>

        <BaseButton
          v-if="authStore.esAdmin"
          variant="primary"
          @click="abrirNuevoProducto"
        >
          <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Nuevo Producto</span>
        </BaseButton>
      </div>
    </section>

    <!-- Banner de feedback -->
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

    <!-- Error de carga -->
    <div
      v-if="inventoryStore.error"
      role="alert"
      class="flex items-start justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <div class="flex items-start gap-2.5">
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ inventoryStore.error }}</span>
      </div>
      <button
        type="button"
        class="shrink-0 text-xs font-semibold underline hover:no-underline cursor-pointer"
        @click="recargarProductos"
      >
        Reintentar
      </button>
    </div>

    <!-- 3 KPIs superiores (solo ADMIN) -->
    <section
      v-if="authStore.esAdmin"
      class="grid grid-cols-1 md:grid-cols-3 gap-4"
    >
      <KpiCard
        title="Total Referencias Activas"
        :value="inventoryStore.productosActivos.length"
        :subtitle="`${inventoryStore.productos.length} referencia(s) totales en catálogo`"
        :icon="Package"
        variant="brand"
      />

      <KpiCard
        title="Alertas de Stock Bajo"
        :value="inventoryStore.productosStockBajo.length"
        :subtitle="
          inventoryStore.productosStockBajo.length > 0
            ? 'Referencias activas en o por debajo del mínimo'
            : 'Todas las referencias activas con stock saludable'
        "
        :icon="AlertTriangle"
        :variant="inventoryStore.productosStockBajo.length > 0 ? 'danger' : 'success'"
      >
        <template #action>
          <button
            v-if="inventoryStore.productosStockBajo.length > 0"
            type="button"
            class="inline-flex items-center rounded-xl border px-2.5 py-1 text-xs font-semibold transition cursor-pointer"
            :class="
              soloStockBajo
                ? 'border-danger/40 bg-danger/15 text-danger'
                : 'border-subtle bg-elevated text-muted hover:text-main'
            "
            @click="soloStockBajo = !soloStockBajo"
          >
            {{ soloStockBajo ? 'Viendo alertas' : 'Filtrar' }}
          </button>
        </template>
      </KpiCard>

      <KpiCard
        title="Valorización al Costo"
        :value="formatearCOP(inventoryStore.valorTotalInventario)"
        subtitle="Capital invertido en existencias activas"
        :icon="Wallet"
        variant="success"
      />
    </section>

    <!-- Contenedor principal: Barra de filtros + Tabla/Tarjetas -->
    <section class="rounded-2xl bg-surface border border-subtle overflow-hidden">
      <!-- Barra de búsqueda y filtros -->
      <div class="px-4 py-4 sm:px-6 border-b border-subtle space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <!-- Búsqueda rápida -->
          <div class="relative w-full lg:max-w-md">
            <Search
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              v-model="busqueda"
              type="text"
              placeholder="Buscar por nombre, SKU o código Siigo..."
              class="block w-full rounded-xl border border-subtle bg-elevated pl-10 pr-9 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <button
              v-if="busqueda"
              type="button"
              aria-label="Limpiar búsqueda"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:text-main hover:bg-surface transition cursor-pointer"
              @click="busqueda = ''"
            >
              <X class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <!-- Filtros derechos: Unidad + Toggle Solo Stock Bajo -->
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="flex items-center gap-2">
              <label for="filtro-unidad" class="text-xs font-medium text-muted whitespace-nowrap">
                Unidad:
              </label>
              <select
                id="filtro-unidad"
                v-model="filtroUnidad"
                class="rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs sm:text-sm font-medium text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="TODAS">Todas las unidades</option>
                <option
                  v-for="unidad in unidadesFiltro"
                  :key="unidad"
                  :value="unidad"
                >
                  {{ unidad }}
                </option>
              </select>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="soloStockBajo"
              @click="soloStockBajo = !soloStockBajo"
              :class="[
                'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer',
                soloStockBajo
                  ? 'border-danger/40 bg-danger/10 text-danger'
                  : 'border-subtle bg-elevated text-muted hover:text-main hover:border-accent-border',
              ]"
            >
              <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Solo Stock Bajo</span>
              <span
                class="tabular-nums rounded-full px-1.5 py-0.5 text-[11px]"
                :class="soloStockBajo ? 'bg-danger/20 text-danger' : 'bg-surface text-muted'"
              >
                {{ inventoryStore.productosStockBajo.length }}
              </span>
            </button>

            <button
              v-if="hayFiltrosActivos"
              type="button"
              class="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-muted hover:text-main transition cursor-pointer"
              @click="limpiarFiltros"
            >
              <X class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between text-xs text-muted">
          <span class="tabular-nums">
            Mostrando <strong class="text-main">{{ productosFiltrados.length }}</strong> de
            <strong class="text-main">{{ baseProductosVisibles.length }}</strong> referencia(s)
          </span>
        </div>
      </div>

      <!-- Estado de carga inicial -->
      <div
        v-if="inventoryStore.loading && inventoryStore.productos.length === 0"
        class="p-6 space-y-3"
      >
        <div v-for="n in 5" :key="n" class="h-14 rounded-xl bg-elevated animate-pulse" />
      </div>

      <!-- Estado vacío -->
      <div
        v-else-if="productosFiltrados.length === 0"
        class="px-6 py-12 text-center"
      >
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <Package class="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 class="mt-3 text-sm font-semibold text-main">
          {{
            baseProductosVisibles.length === 0
              ? 'Aún no hay productos registrados en el inventario'
              : 'No se encontraron productos con esos criterios'
          }}
        </h3>
        <p class="mt-1 text-xs text-muted max-w-sm mx-auto">
          {{
            baseProductosVisibles.length === 0
              ? 'Crea la primera referencia con su unidad de medida, stock inicial y precio piso.'
              : 'Prueba limpiando la búsqueda o ajustando los filtros de unidad y stock bajo.'
          }}
        </p>
        <div class="mt-4 flex justify-center gap-2">
          <BaseButton
            v-if="hayFiltrosActivos"
            size="sm"
            variant="secondary"
            @click="limpiarFiltros"
          >
            Limpiar filtros
          </BaseButton>
          <BaseButton
            v-else-if="authStore.esAdmin"
            size="sm"
            variant="primary"
            @click="abrirNuevoProducto"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Nuevo Producto</span>
          </BaseButton>
        </div>
      </div>

      <template v-else>
        <!-- Tabla Desktop -->
        <div class="hidden md:block overflow-x-auto">
          <table class="min-w-full divide-y divide-subtle text-sm">
            <thead class="bg-elevated/60 text-xs font-semibold uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" class="px-5 py-3 text-left">Producto</th>
                <th scope="col" class="px-4 py-3 text-left">Unidad</th>
                <th scope="col" class="px-4 py-3 text-left">Stock Actual</th>
                <th
                  v-if="authStore.esAdmin"
                  scope="col"
                  class="px-4 py-3 text-right"
                >
                  Costo Compra
                </th>
                <th scope="col" class="px-4 py-3 text-right">Precio Venta Base</th>
                <th
                  v-if="authStore.esAdmin"
                  scope="col"
                  class="px-4 py-3 text-right"
                >
                  Precio Piso Mín.
                </th>
                <th scope="col" class="px-4 py-3 text-right">IVA</th>
                <th
                  v-if="authStore.esAdmin"
                  scope="col"
                  class="px-5 py-3 text-right"
                >
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody class="divide-y divide-subtle">
              <tr
                v-for="producto in productosFiltrados"
                :key="producto.id"
                :class="[
                  'transition-colors hover:bg-elevated/40',
                  !producto.activo ? 'opacity-60' : '',
                ]"
              >
                <!-- Producto: Foto + Nombre + SKU -->
                <td class="px-5 py-3.5">
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      class="h-11 w-11 shrink-0 rounded-xl border border-subtle bg-elevated overflow-hidden flex items-center justify-center"
                    >
                      <img
                        v-if="puedeMostrarFoto(producto)"
                        :src="producto.foto_url"
                        :alt="producto.nombre"
                        class="h-full w-full object-cover"
                        loading="lazy"
                        @error="marcarImagenError(producto.id)"
                      />
                      <Package
                        v-else
                        class="h-5 w-5 text-muted"
                        aria-hidden="true"
                      />
                    </div>

                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="font-semibold text-main truncate max-w-xs">
                          {{ producto.nombre }}
                        </p>
                        <StatusBadge
                          v-if="!producto.activo"
                          variant="neutral"
                          label="INACTIVO"
                        />
                      </div>
                      <div class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums">
                        <span>SKU: {{ producto.sku }}</span>
                        <span v-if="producto.codigo_siigo" class="text-muted/80">
                          • Siigo: {{ producto.codigo_siigo }}
                        </span>
                      </div>
                    </div>
                  </div>
                </td>

                <!-- Unidad -->
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <span
                    class="inline-flex items-center rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-semibold text-main"
                  >
                    {{ producto.unidad_medida }}
                  </span>
                </td>

                <!-- Stock Actual + Badge OK / STOCK BAJO -->
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-main tabular-nums">
                      {{ formatearCantidad(producto.stock_actual) }}
                    </span>
                    <StatusBadge
                      v-if="producto.activo"
                      :variant="esStockBajo(producto) ? 'danger' : 'success'"
                      :label="esStockBajo(producto) ? 'STOCK BAJO' : 'OK'"
                    />
                  </div>
                  <p class="mt-0.5 text-[11px] text-muted tabular-nums">
                    Mín: {{ formatearCantidad(producto.stock_minimo, producto.unidad_medida) }}
                  </p>
                </td>

                <!-- Costo Compra (solo ADMIN) -->
                <td
                  v-if="authStore.esAdmin"
                  class="px-4 py-3.5 whitespace-nowrap text-right text-muted tabular-nums"
                >
                  {{ formatearCOP(producto.costo_compra_actual) }}
                </td>

                <!-- Precio Venta Base -->
                <td class="px-4 py-3.5 whitespace-nowrap text-right">
                  <span
                    class="font-bold tabular-nums"
                    :class="
                      authStore.esAdmin && precioDebajoDelPiso(producto)
                        ? 'text-danger'
                        : 'text-main'
                    "
                  >
                    {{ formatearCOP(producto.precio_venta_base) }}
                  </span>
                </td>

                <!-- Precio Piso Mínimo (solo ADMIN) -->
                <td
                  v-if="authStore.esAdmin"
                  class="px-4 py-3.5 whitespace-nowrap text-right"
                >
                  <p class="font-semibold text-brand tabular-nums">
                    {{ formatearCOP(calcularPrecioPiso(producto)) }}
                  </p>
                  <p class="text-[11px] text-muted tabular-nums">
                    Mín {{ formatearPorcentaje(producto.margen_minimo_porcentaje) }}
                  </p>
                </td>

                <!-- IVA -->
                <td class="px-4 py-3.5 whitespace-nowrap text-right text-muted tabular-nums">
                  {{ Number(producto.porcentaje_iva ?? 0) }}%
                </td>

                <!-- Acciones (solo ADMIN) -->
                <td
                  v-if="authStore.esAdmin"
                  class="px-5 py-3.5 whitespace-nowrap text-right"
                >
                  <div class="inline-flex items-center justify-end gap-1.5">
                    <BaseButton
                      size="sm"
                      variant="secondary"
                      @click="abrirEditarProducto(producto)"
                    >
                      <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </BaseButton>

                    <BaseButton
                      size="sm"
                      :variant="producto.activo ? 'ghost' : 'secondary'"
                      :loading="procesandoEstadoId === producto.id"
                      :disabled="procesandoEstadoId === producto.id"
                      :title="producto.activo ? 'Desactivar producto' : 'Activar producto'"
                      @click="handleToggleEstado(producto)"
                    >
                      <Power
                        class="h-3.5 w-3.5"
                        :class="producto.activo ? 'text-danger' : 'text-success'"
                        aria-hidden="true"
                      />
                      <span>{{ producto.activo ? 'Desactivar' : 'Activar' }}</span>
                    </BaseButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Tarjetas Móvil -->
        <div class="md:hidden divide-y divide-subtle">
          <article
            v-for="producto in productosFiltrados"
            :key="producto.id"
            :class="['p-4 space-y-3', !producto.activo ? 'opacity-65' : '']"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="h-12 w-12 shrink-0 rounded-xl border border-subtle bg-elevated overflow-hidden flex items-center justify-center"
                >
                  <img
                    v-if="puedeMostrarFoto(producto)"
                    :src="producto.foto_url"
                    :alt="producto.nombre"
                    class="h-full w-full object-cover"
                    loading="lazy"
                    @error="marcarImagenError(producto.id)"
                  />
                  <Package
                    v-else
                    class="h-5 w-5 text-muted"
                    aria-hidden="true"
                  />
                </div>

                <div class="min-w-0">
                  <p class="font-semibold text-main leading-snug">
                    {{ producto.nombre }}
                  </p>
                  <p class="mt-0.5 text-xs text-muted tabular-nums">
                    SKU: {{ producto.sku }}
                    <span v-if="producto.codigo_siigo"> • Siigo: {{ producto.codigo_siigo }}</span>
                  </p>
                </div>
              </div>

              <span
                class="shrink-0 rounded-lg border border-subtle bg-elevated px-2 py-0.5 text-[11px] font-semibold text-main"
              >
                {{ producto.unidad_medida }}
              </span>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-xs text-muted">Stock:</span>
                <span class="text-sm font-bold text-main tabular-nums">
                  {{ formatearCantidad(producto.stock_actual, producto.unidad_medida) }}
                </span>
                <StatusBadge
                  v-if="producto.activo"
                  :variant="esStockBajo(producto) ? 'danger' : 'success'"
                  :label="esStockBajo(producto) ? 'STOCK BAJO' : 'OK'"
                />
                <StatusBadge
                  v-else
                  variant="neutral"
                  label="INACTIVO"
                />
              </div>

              <span class="text-xs text-muted tabular-nums">
                IVA {{ Number(producto.porcentaje_iva ?? 0) }}%
              </span>
            </div>

            <div
              class="grid gap-2 rounded-xl border border-subtle bg-elevated/50 p-3 text-xs"
              :class="authStore.esAdmin ? 'grid-cols-3' : 'grid-cols-2'"
            >
              <div v-if="authStore.esAdmin">
                <p class="text-muted">Costo</p>
                <p class="mt-0.5 font-semibold text-main tabular-nums">
                  {{ formatearCOP(producto.costo_compra_actual) }}
                </p>
              </div>

              <div>
                <p class="text-muted">Precio Base</p>
                <p
                  class="mt-0.5 font-bold tabular-nums"
                  :class="
                    authStore.esAdmin && precioDebajoDelPiso(producto)
                      ? 'text-danger'
                      : 'text-main'
                  "
                >
                  {{ formatearCOP(producto.precio_venta_base) }}
                </p>
              </div>

              <div v-if="authStore.esAdmin">
                <p class="text-muted">Precio Piso</p>
                <p class="mt-0.5 font-semibold text-brand tabular-nums">
                  {{ formatearCOP(calcularPrecioPiso(producto)) }}
                </p>
              </div>

              <div v-else>
                <p class="text-muted">Stock Mín.</p>
                <p class="mt-0.5 font-semibold text-main tabular-nums">
                  {{ formatearCantidad(producto.stock_minimo, producto.unidad_medida) }}
                </p>
              </div>
            </div>

            <div
              v-if="authStore.esAdmin"
              class="flex items-center justify-end gap-2 pt-1"
            >
              <BaseButton
                size="sm"
                variant="secondary"
                @click="abrirEditarProducto(producto)"
              >
                <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
                <span>Editar</span>
              </BaseButton>

              <BaseButton
                size="sm"
                variant="ghost"
                :loading="procesandoEstadoId === producto.id"
                :disabled="procesandoEstadoId === producto.id"
                @click="handleToggleEstado(producto)"
              >
                <Power
                  class="h-3.5 w-3.5"
                  :class="producto.activo ? 'text-danger' : 'text-success'"
                  aria-hidden="true"
                />
                <span>{{ producto.activo ? 'Desactivar' : 'Activar' }}</span>
              </BaseButton>
            </div>
          </article>
        </div>
      </template>
    </section>

    <!-- Modal Crear / Editar Producto (solo ADMIN) -->
    <ProductFormModal
      v-if="authStore.esAdmin"
      v-model="modalProductoAbierto"
      :producto="productoEditando"
      @saved="handleProductoGuardado"
    />
  </div>
</template>
