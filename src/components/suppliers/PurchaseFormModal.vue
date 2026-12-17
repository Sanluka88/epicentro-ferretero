<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import {
  AlertCircle,
  Bell,
  PackagePlus,
  Plus,
  Search,
  Trash2,
} from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useSuppliersStore } from '@/stores/suppliersStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP, formatearCantidad } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const suppliersStore = useSuppliersStore()
const treasuryStore = useTreasuryStore()
const formId = useId()

const form = reactive({
  proveedor_id: '',
  numero_factura: '',
  cuenta_origen: '',
  notificarTelegram: true,
})

const productosCatalogo = ref([])
const cargandoProductos = ref(false)
const busquedaProducto = ref('')
const items = ref([])
const submitting = ref(false)
const errorMensaje = ref('')

const cuentasActivas = computed(() => treasuryStore.cuentasActivas)

const productosFiltrados = computed(() => {
  const termino = busquedaProducto.value.trim().toLowerCase()
  const agregadosIds = new Set(items.value.map((it) => it.producto_id))
  const disponibles = productosCatalogo.value

  const coincidencias = termino
    ? disponibles.filter(
        (prod) =>
          prod.nombre?.toLowerCase().includes(termino) ||
          prod.sku?.toLowerCase().includes(termino)
      )
    : disponibles.slice(0, 8)

  return coincidencias.slice(0, 10).map((prod) => ({
    ...prod,
    yaAgregado: agregadosIds.has(prod.id),
  }))
})

const totalCompra = computed(() =>
  items.value.reduce((acumulado, item) => {
    const cant = Number(item.cantidad) || 0
    const costo = Number(item.costo_unitario) || 0
    return acumulado + cant * costo
  }, 0)
)

const itemsValidos = computed(
  () =>
    items.value.length > 0 &&
    items.value.every((item) => {
      const cant = Number(item.cantidad)
      const costo = Number(item.costo_unitario)
      return Number.isFinite(cant) && cant > 0 && Number.isFinite(costo) && costo >= 0
    })
)

const puedeGuardar = computed(
  () => Boolean(form.proveedor_id) && itemsValidos.value && !submitting.value
)

async function inicializarModal() {
  form.proveedor_id = suppliersStore.proveedores[0]?.id ?? ''
  form.numero_factura = ''
  form.cuenta_origen = ''
  form.notificarTelegram = true
  busquedaProducto.value = ''
  items.value = []
  errorMensaje.value = ''

  cargandoProductos.value = true
  try {
    const tareas = [suppliersStore.cargarProductosActivos()]
    if (treasuryStore.cuentas.length === 0) {
      tareas.push(treasuryStore.cargarCuentas())
    }
    const [productos] = await Promise.all(tareas)
    productosCatalogo.value = productos
  } catch (err) {
    errorMensaje.value =
      err?.message || 'No se pudo cargar el catálogo de productos.'
  } finally {
    cargandoProductos.value = false
  }
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      inicializarModal()
    }
  }
)

function agregarProducto(producto) {
  const existente = items.value.find((it) => it.producto_id === producto.id)
  if (existente) {
    existente.cantidad = Number((Number(existente.cantidad) + 1).toFixed(3))
    busquedaProducto.value = ''
    return
  }

  items.value.push({
    producto_id: producto.id,
    nombre: producto.nombre,
    sku: producto.sku,
    unidad_medida: producto.unidad_medida,
    cantidad: 1,
    costo_unitario: Number(producto.costo_compra_actual) || 0,
  })
  busquedaProducto.value = ''
}

function eliminarItem(index) {
  items.value.splice(index, 1)
}

function calcularSubtotal(item) {
  const cant = Number(item.cantidad) || 0
  const costo = Number(item.costo_unitario) || 0
  return Math.max(cant, 0) * Math.max(costo, 0)
}

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!form.proveedor_id) {
    errorMensaje.value = 'Selecciona un proveedor para registrar la compra.'
    return
  }

  if (items.value.length === 0) {
    errorMensaje.value = 'Agrega al menos un producto a la orden de compra.'
    return
  }

  if (!itemsValidos.value) {
    errorMensaje.value =
      'Verifica que todos los productos tengan cantidad mayor a 0 y costo unitario válido.'
    return
  }

  submitting.value = true
  try {
    const resultado = await suppliersStore.registrarCompra({
      proveedor_id: form.proveedor_id,
      cuenta_origen: form.cuenta_origen || null,
      numero_factura: form.numero_factura.trim() || null,
      items: items.value.map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
        costo_unitario: Number(item.costo_unitario),
      })),
      notificarTelegram: form.notificarTelegram,
    })

    emit('saved', resultado)
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo registrar la compra.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Registrar Compra a Proveedor"
    subtitle="Ingresa la factura de mercancía. El stock y el costo promedio ponderado se actualizarán automáticamente."
    max-width="3xl"
    :close-on-backdrop="!submitting"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form :id="formId" class="space-y-5" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="errorMensaje"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ errorMensaje }}</span>
      </div>

      <div
        v-if="suppliersStore.proveedores.length === 0"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
      >
        No hay proveedores registrados. Crea primero un proveedor desde el directorio.
      </div>

      <!-- Datos principales de la compra -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div class="sm:col-span-2">
          <label for="compra-proveedor" class="block text-sm font-medium text-main mb-1.5">
            Proveedor <span class="text-danger">*</span>
          </label>
          <select
            id="compra-proveedor"
            v-model="form.proveedor_id"
            :disabled="submitting || suppliersStore.proveedores.length === 0"
            class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="" disabled>Selecciona un proveedor...</option>
            <option
              v-for="prov in suppliersStore.proveedores"
              :key="prov.id"
              :value="prov.id"
            >
              {{ prov.razon_social }} (NIT {{ prov.nit }})
            </option>
          </select>
        </div>

        <div>
          <label for="compra-factura" class="block text-sm font-medium text-main mb-1.5">
            N° Factura Proveedor
          </label>
          <input
            id="compra-factura"
            v-model="form.numero_factura"
            type="text"
            placeholder="Ej: FV-90812"
            :disabled="submitting"
            class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <div class="sm:col-span-3">
          <label for="compra-cuenta-sugerida" class="block text-sm font-medium text-main mb-1.5">
            Cuenta origen sugerida
            <span class="text-xs font-normal text-muted">(opcional, no descuenta saldo aún)</span>
          </label>
          <select
            id="compra-cuenta-sugerida"
            v-model="form.cuenta_origen"
            :disabled="submitting"
            class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="">Definir cuenta al confirmar transferencia</option>
            <option v-for="cuenta in cuentasActivas" :key="cuenta.id" :value="cuenta.id">
              {{ cuenta.nombre }} ({{ cuenta.tipo }}) — Saldo: {{ formatearCOP(cuenta.saldo_actual) }}
            </option>
          </select>
        </div>
      </div>

      <!-- Buscador y agregador de productos -->
      <section class="space-y-3 rounded-2xl border border-subtle bg-elevated/40 p-4">
        <div class="flex items-center justify-between gap-2">
          <label for="compra-buscar-producto" class="flex items-center gap-2 text-sm font-semibold text-main">
            <PackagePlus class="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Agregar productos de inventario</span>
          </label>
          <span class="text-xs text-muted tabular-nums">
            {{ items.length }} ítem(s) en factura
          </span>
        </div>

        <div class="relative">
          <Search
            class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            aria-hidden="true"
          />
          <input
            id="compra-buscar-producto"
            v-model="busquedaProducto"
            type="text"
            :disabled="submitting || cargandoProductos"
            placeholder="Buscar producto por nombre o SKU para agregar..."
            class="block w-full rounded-xl border border-subtle bg-surface pl-10 pr-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <!-- Resultados de búsqueda -->
        <div
          v-if="cargandoProductos"
          class="text-xs text-muted py-2 text-center"
        >
          Cargando catálogo de productos...
        </div>

        <div
          v-else-if="productosCatalogo.length === 0"
          class="rounded-xl border border-dashed border-subtle bg-surface p-4 text-center text-xs text-muted"
        >
          No se encontraron productos activos en el catálogo.
        </div>

        <div
          v-else-if="busquedaProducto.trim() || items.length === 0"
          class="max-h-48 overflow-y-auto rounded-xl border border-subtle bg-surface divide-y divide-subtle"
        >
          <div
            v-if="productosFiltrados.length === 0"
            class="px-3.5 py-3 text-xs text-muted text-center"
          >
            Sin coincidencias para "{{ busquedaProducto }}".
          </div>

          <button
            v-for="prod in productosFiltrados"
            :key="prod.id"
            type="button"
            :disabled="submitting"
            @click="agregarProducto(prod)"
            class="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-elevated/70 transition cursor-pointer"
          >
            <div class="min-w-0">
              <p class="text-sm font-medium text-main truncate">
                {{ prod.nombre }}
              </p>
              <p class="text-xs text-muted tabular-nums truncate">
                SKU: {{ prod.sku }} • Stock: {{ formatearCantidad(prod.stock_actual, prod.unidad_medida) }} • Costo actual: {{ formatearCOP(prod.costo_compra_actual) }}
              </p>
            </div>

            <span class="inline-flex items-center gap-1 rounded-lg border border-accent-border bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand shrink-0">
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ prod.yaAgregado ? '+1' : 'Agregar' }}</span>
            </span>
          </button>
        </div>

        <!-- Líneas agregadas -->
        <div v-if="items.length > 0" class="space-y-2.5 pt-1">
          <!-- Tabla Desktop -->
          <div class="hidden md:block overflow-x-auto rounded-xl border border-subtle bg-surface">
            <table class="min-w-full divide-y divide-subtle text-sm">
              <thead class="bg-elevated/70 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" class="px-3.5 py-2.5 text-left">Producto</th>
                  <th scope="col" class="px-3 py-2.5 text-right w-32">Cantidad</th>
                  <th scope="col" class="px-3 py-2.5 text-right w-40">Costo Unit. (COP)</th>
                  <th scope="col" class="px-3 py-2.5 text-right w-36">Subtotal</th>
                  <th scope="col" class="px-2 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-subtle">
                <tr v-for="(item, idx) in items" :key="item.producto_id">
                  <td class="px-3.5 py-2.5">
                    <p class="font-medium text-main leading-tight">{{ item.nombre }}</p>
                    <p class="text-xs text-muted tabular-nums">
                      {{ item.sku }} • {{ item.unidad_medida }}
                    </p>
                  </td>
                  <td class="px-3 py-2.5">
                    <input
                      v-model.number="item.cantidad"
                      type="number"
                      min="0.001"
                      step="0.001"
                      :disabled="submitting"
                      aria-label="Cantidad"
                      class="tabular-nums w-full rounded-lg border border-subtle bg-elevated px-2.5 py-1.5 text-right text-sm text-main focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </td>
                  <td class="px-3 py-2.5">
                    <input
                      v-model.number="item.costo_unitario"
                      type="number"
                      min="0"
                      step="1"
                      :disabled="submitting"
                      aria-label="Costo unitario"
                      class="tabular-nums w-full rounded-lg border border-subtle bg-elevated px-2.5 py-1.5 text-right text-sm text-main focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </td>
                  <td class="px-3 py-2.5 text-right font-semibold text-main tabular-nums whitespace-nowrap">
                    {{ formatearCOP(calcularSubtotal(item)) }}
                  </td>
                  <td class="px-2 py-2.5 text-center">
                    <button
                      type="button"
                      :disabled="submitting"
                      aria-label="Quitar producto"
                      class="rounded-lg p-1.5 text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer"
                      @click="eliminarItem(idx)"
                    >
                      <Trash2 class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Tarjetas Móvil -->
          <div class="md:hidden space-y-2.5">
            <div
              v-for="(item, idx) in items"
              :key="item.producto_id"
              class="rounded-xl border border-subtle bg-surface p-3 space-y-2.5"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-main truncate">{{ item.nombre }}</p>
                  <p class="text-xs text-muted tabular-nums">
                    {{ item.sku }} • {{ item.unidad_medida }}
                  </p>
                </div>
                <button
                  type="button"
                  :disabled="submitting"
                  aria-label="Quitar producto"
                  class="rounded-lg p-1 text-muted hover:text-danger hover:bg-danger/10 cursor-pointer"
                  @click="eliminarItem(idx)"
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] font-medium text-muted mb-1">
                    Cantidad ({{ item.unidad_medida }})
                  </label>
                  <input
                    v-model.number="item.cantidad"
                    type="number"
                    min="0.001"
                    step="0.001"
                    :disabled="submitting"
                    class="tabular-nums w-full rounded-lg border border-subtle bg-elevated px-2.5 py-1.5 text-sm text-main focus:bg-surface focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-medium text-muted mb-1">
                    Costo Unit. (COP)
                  </label>
                  <input
                    v-model.number="item.costo_unitario"
                    type="number"
                    min="0"
                    step="1"
                    :disabled="submitting"
                    class="tabular-nums w-full rounded-lg border border-subtle bg-elevated px-2.5 py-1.5 text-sm text-main focus:bg-surface focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              <div class="flex items-center justify-between pt-2 border-t border-subtle text-xs">
                <span class="text-muted">Subtotal línea</span>
                <span class="tabular-nums font-semibold text-main">
                  {{ formatearCOP(calcularSubtotal(item)) }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Resumen Total y Notificación Telegram -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-accent-border bg-brand-soft px-4 py-3.5">
        <label class="inline-flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
          <input
            v-model="form.notificarTelegram"
            type="checkbox"
            :disabled="submitting"
            class="mt-0.5 sm:mt-0 h-4 w-4 rounded border-subtle accent-amber-500 cursor-pointer"
          />
          <span class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-main">
            <Bell class="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
            <span>Enviar orden de transferencia por Telegram al guardar</span>
          </span>
        </label>

        <div class="text-left sm:text-right shrink-0">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Total de la Compra
          </p>
          <p class="tabular-nums text-2xl font-bold text-brand">
            {{ formatearCOP(totalCompra) }}
          </p>
        </div>
      </div>
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="cerrar">
        Cancelar
      </BaseButton>
      <BaseButton
        type="submit"
        :form="formId"
        variant="primary"
        :loading="submitting"
        :disabled="!puedeGuardar"
      >
        Registrar compra
      </BaseButton>
    </template>
  </BaseModal>
</template>
