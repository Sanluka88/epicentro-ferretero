<script>
// Fuente única de verdad para las unidades de medida permitidas (sin CHECK en BD).
// Agrega aquí nuevas unidades en formato { value, label }.
export const UNIDADES_OPCIONES = [
  { value: 'UNIDAD', label: 'UNIDAD — Unidad' },
  { value: 'BULTO', label: 'BULTO — Bulto' },
  { value: 'KG', label: 'KG — Kilogramo' },
  { value: 'LT', label: 'LT — Litro' },
  { value: 'ML', label: 'ML — Mililitro' },
  { value: 'M', label: 'M — Metro lineal' },
  { value: 'M2', label: 'M2 — Metro cuadrado (m²)' },
  { value: 'M3', label: 'M3 — Metro cúbico (m³)' },
]
</script>

<script setup>
import { computed, onUnmounted, reactive, ref, useId, watch } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Boxes,
  Calculator,
  ImagePlus,
  Package,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useInventoryStore } from '@/stores/inventoryStore'
import { formatearCOP, formatearPorcentaje } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  producto: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const inventoryStore = useInventoryStore()
const formId = useId()
const fileInputRef = ref(null)

const UNIDADES_PERMITIDAS = new Set(UNIDADES_OPCIONES.map((unidad) => unidad.value))
const UNIDAD_POR_DEFECTO = UNIDADES_OPCIONES[0]?.value ?? ''

function esUnidadPermitida(valor) {
  return typeof valor === 'string' && UNIDADES_PERMITIDAS.has(valor)
}

const OPCIONES_IVA = [
  { value: 0, label: '0% (Exento / Excluido)' },
  { value: 5, label: '5% (Tarifa diferencial)' },
  { value: 19, label: '19% (Tarifa general)' },
]

const form = reactive({
  sku: '',
  codigo_siigo: '',
  nombre: '',
  descripcion: '',
  unidad_medida: UNIDAD_POR_DEFECTO,
  stock_actual: 0,
  stock_minimo: 5,
  costo_compra_actual: 0,
  precio_venta_base: 0,
  margen_minimo_porcentaje: 10,
  porcentaje_iva: 19,
  foto_url: '',
  activo: true,
})

const archivoImagen = ref(null)
const previewObjectUrl = ref('')
const errorImagenLocal = ref(false)
const submitting = ref(false)
const errorMensaje = ref('')
const unidadOriginalNoPermitida = ref('')

const esEdicion = computed(() => Boolean(props.producto?.id))

const tituloModal = computed(() =>
  esEdicion.value ? 'Editar Producto' : 'Nuevo Producto'
)

const subtituloModal = computed(() =>
  esEdicion.value
    ? 'Actualiza existencias, ficha técnica y parámetros de rentabilidad del catálogo.'
    : 'Registra una referencia multi-unidad con su escudo de margen para el punto de venta.'
)

const previewSrc = computed(() => previewObjectUrl.value || form.foto_url || '')

const costoNumerico = computed(() => Math.max(0, Number(form.costo_compra_actual) || 0))
const precioVentaNumerico = computed(() => Math.max(0, Number(form.precio_venta_base) || 0))
const margenMinimoNumerico = computed(() => Math.max(0, Number(form.margen_minimo_porcentaje) || 0))

const precioPiso = computed(() => {
  return costoNumerico.value * (1 + margenMinimoNumerico.value / 100)
})

const margenBaseActual = computed(() => {
  if (costoNumerico.value <= 0) {
    return null
  }
  return ((precioVentaNumerico.value - costoNumerico.value) / costoNumerico.value) * 100
})

const precioBajoPiso = computed(() => {
  return costoNumerico.value > 0 && precioVentaNumerico.value < precioPiso.value
})

const precioConIvaEstimado = computed(() => {
  const iva = Number(form.porcentaje_iva) || 0
  return precioVentaNumerico.value * (1 + iva / 100)
})

function limpiarPreviewArchivo() {
  if (previewObjectUrl.value) {
    URL.revokeObjectURL(previewObjectUrl.value)
    previewObjectUrl.value = ''
  }
  archivoImagen.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

function cargarDesdeProps() {
  errorMensaje.value = ''
  errorImagenLocal.value = false
  unidadOriginalNoPermitida.value = ''
  limpiarPreviewArchivo()

  if (props.producto) {
    form.sku = props.producto.sku ?? ''
    form.codigo_siigo = props.producto.codigo_siigo ?? ''
    form.nombre = props.producto.nombre ?? ''
    form.descripcion = props.producto.descripcion ?? ''
    const unidadProducto = props.producto.unidad_medida ?? ''
    if (esUnidadPermitida(unidadProducto)) {
      form.unidad_medida = unidadProducto
    } else {
      form.unidad_medida = ''
      unidadOriginalNoPermitida.value = unidadProducto
    }
    form.stock_actual = Number(props.producto.stock_actual ?? 0)
    form.stock_minimo = Number(props.producto.stock_minimo ?? 5)
    form.costo_compra_actual = Number(props.producto.costo_compra_actual ?? 0)
    form.precio_venta_base = Number(props.producto.precio_venta_base ?? 0)
    form.margen_minimo_porcentaje = Number(props.producto.margen_minimo_porcentaje ?? 10)
    form.porcentaje_iva = Number(props.producto.porcentaje_iva ?? 0)
    form.foto_url = props.producto.foto_url ?? ''
    form.activo = props.producto.activo !== undefined ? Boolean(props.producto.activo) : true
  } else {
    form.sku = ''
    form.codigo_siigo = ''
    form.nombre = ''
    form.descripcion = ''
    form.unidad_medida = UNIDAD_POR_DEFECTO
    form.stock_actual = 0
    form.stock_minimo = 5
    form.costo_compra_actual = 0
    form.precio_venta_base = 0
    form.margen_minimo_porcentaje = 10
    form.porcentaje_iva = 19
    form.foto_url = ''
    form.activo = true
  }
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      cargarDesdeProps()
    } else {
      limpiarPreviewArchivo()
    }
  }
)

onUnmounted(() => {
  limpiarPreviewArchivo()
})

function handleSeleccionarImagen(event) {
  const file = event.target.files?.[0]
  if (!file) return

  if (!file.type.startsWith('image/')) {
    errorMensaje.value = 'El archivo seleccionado debe ser una imagen válida (JPG, PNG, WEBP).'
    if (fileInputRef.value) fileInputRef.value.value = ''
    return
  }

  errorMensaje.value = ''
  errorImagenLocal.value = false
  if (previewObjectUrl.value) {
    URL.revokeObjectURL(previewObjectUrl.value)
  }
  archivoImagen.value = file
  previewObjectUrl.value = URL.createObjectURL(file)
}

function quitarImagen() {
  limpiarPreviewArchivo()
  form.foto_url = ''
  errorImagenLocal.value = false
}

function aplicarPrecioPiso() {
  form.precio_venta_base = Math.ceil(precioPiso.value)
}

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

function mapearErrorGuardado(err) {
  const mensaje = err?.message || ''
  if (mensaje.toLowerCase().includes('duplicate key') || mensaje.toLowerCase().includes('productos_sku_key')) {
    return 'Ya existe otro producto registrado con ese SKU / Código de barras.'
  }
  return mensaje || 'No se pudo guardar el producto.'
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!form.sku.trim()) {
    errorMensaje.value = 'El SKU o código de barras es obligatorio.'
    return
  }

  if (!form.nombre.trim()) {
    errorMensaje.value = 'El nombre del producto es obligatorio.'
    return
  }

  if (!esUnidadPermitida(form.unidad_medida)) {
    errorMensaje.value = 'Selecciona una unidad de medida válida de la lista predefinida.'
    return
  }

  if (Number(form.stock_actual) < 0 || Number(form.stock_minimo) < 0) {
    errorMensaje.value = 'Las existencias y el stock mínimo no pueden ser negativos.'
    return
  }

  if (Number(form.costo_compra_actual) < 0 || Number(form.precio_venta_base) < 0) {
    errorMensaje.value = 'El costo de compra y el precio de venta no pueden ser negativos.'
    return
  }

  if (Number(form.margen_minimo_porcentaje) < 0) {
    errorMensaje.value = 'El margen mínimo permitido no puede ser negativo.'
    return
  }

  submitting.value = true
  try {
    await inventoryStore.guardarProducto(
      {
        sku: form.sku.trim(),
        codigo_siigo: form.codigo_siigo.trim(),
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        unidad_medida: form.unidad_medida,
        stock_actual: form.stock_actual,
        stock_minimo: form.stock_minimo,
        costo_compra_actual: form.costo_compra_actual,
        precio_venta_base: form.precio_venta_base,
        margen_minimo_porcentaje: form.margen_minimo_porcentaje,
        porcentaje_iva: form.porcentaje_iva,
        foto_url: form.foto_url,
        file: archivoImagen.value,
        activo: form.activo,
      },
      props.producto?.id ?? null
    )

    emit('saved', { esEdicion: esEdicion.value })
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = mapearErrorGuardado(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="tituloModal"
    :subtitle="subtituloModal"
    max-width="2xl"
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

      <!-- Sección 1: Identificación, Foto y Catálogo -->
      <section class="space-y-4 rounded-2xl border border-subtle bg-elevated/40 p-4">
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
          <Package class="h-4 w-4" aria-hidden="true" />
          <span>Identificación y Catálogo</span>
        </div>

        <div class="flex flex-col sm:flex-row gap-4 items-start">
          <!-- Vista previa cuadrada de foto -->
          <div class="flex flex-col items-center gap-2 shrink-0 w-full sm:w-auto">
            <div
              class="relative h-28 w-28 rounded-2xl border border-dashed border-subtle bg-surface overflow-hidden flex items-center justify-center group"
            >
              <img
                v-if="previewSrc && !errorImagenLocal"
                :src="previewSrc"
                alt="Vista previa del producto"
                class="h-full w-full object-cover"
                @error="errorImagenLocal = true"
              />
              <div v-else class="flex flex-col items-center gap-1 text-muted p-2 text-center">
                <ImagePlus class="h-7 w-7 opacity-70" aria-hidden="true" />
                <span class="text-[11px] leading-tight">Sin foto</span>
              </div>
            </div>

            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              :disabled="submitting"
              @change="handleSeleccionarImagen"
            />

            <div class="flex items-center gap-1.5">
              <button
                type="button"
                :disabled="submitting"
                class="inline-flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer disabled:opacity-50"
                @click="fileInputRef?.click()"
              >
                <Upload class="h-3.5 w-3.5" aria-hidden="true" />
                <span>{{ previewSrc ? 'Cambiar' : 'Subir foto' }}</span>
              </button>

              <button
                v-if="previewSrc"
                type="button"
                :disabled="submitting"
                title="Quitar imagen"
                class="inline-flex items-center justify-center rounded-lg border border-subtle bg-surface p-1.5 text-muted hover:text-danger hover:border-danger/40 transition cursor-pointer disabled:opacity-50"
                @click="quitarImagen"
              >
                <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <!-- Campos principales -->
          <div class="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label for="prod-sku" class="block text-sm font-medium text-main mb-1.5">
                SKU / Código de barras <span class="text-danger">*</span>
              </label>
              <input
                id="prod-sku"
                v-model="form.sku"
                type="text"
                placeholder="Ej: FER-CEM-50KG"
                :disabled="submitting"
                class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div>
              <label for="prod-siigo" class="block text-sm font-medium text-main mb-1.5">
                Código Siigo <span class="text-xs font-normal text-muted">(opcional)</span>
              </label>
              <input
                id="prod-siigo"
                v-model="form.codigo_siigo"
                type="text"
                placeholder="Ej: 10045"
                :disabled="submitting"
                class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div class="sm:col-span-2">
              <label for="prod-nombre" class="block text-sm font-medium text-main mb-1.5">
                Nombre del producto <span class="text-danger">*</span>
              </label>
              <input
                id="prod-nombre"
                v-model="form.nombre"
                type="text"
                placeholder="Ej: Cemento Gris Uso General Argos x 50 Kg"
                :disabled="submitting"
                class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div>
              <label for="prod-unidad" class="block text-sm font-medium text-main mb-1.5">
                Unidad de medida <span class="text-danger">*</span>
              </label>
              <select
                id="prod-unidad"
                v-model="form.unidad_medida"
                required
                :disabled="submitting"
                :class="[
                  'block w-full rounded-xl border bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:outline-none focus:ring-2',
                  unidadOriginalNoPermitida && !esUnidadPermitida(form.unidad_medida)
                    ? 'border-danger focus:border-danger focus:ring-danger/25'
                    : 'border-subtle focus:border-brand focus:ring-brand/20',
                ]"
              >
                <option value="" disabled>
                  Selecciona una unidad...
                </option>
                <option
                  v-for="unidad in UNIDADES_OPCIONES"
                  :key="unidad.value"
                  :value="unidad.value"
                >
                  {{ unidad.label }}
                </option>
              </select>
              <p
                v-if="unidadOriginalNoPermitida && !esUnidadPermitida(form.unidad_medida)"
                class="mt-1 text-xs text-danger"
              >
                La unidad registrada («{{ unidadOriginalNoPermitida }}») no está en las opciones predefinidas. Selecciona una de la lista.
              </p>
            </div>

            <div class="sm:col-span-2">
              <label for="prod-descripcion" class="block text-sm font-medium text-main mb-1.5">
                Descripción <span class="text-xs font-normal text-muted">(opcional)</span>
              </label>
              <textarea
                id="prod-descripcion"
                v-model="form.descripcion"
                rows="2"
                placeholder="Especificaciones técnicas, marca, presentación o calibre..."
                :disabled="submitting"
                class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 resize-none"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Sección 2: Existencias Fraccionadas -->
      <section class="space-y-3.5 rounded-2xl border border-subtle bg-elevated/40 p-4">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
            <Boxes class="h-4 w-4" aria-hidden="true" />
            <span>Existencias (Soporta hasta 3 decimales)</span>
          </div>
          <span class="text-[11px] font-medium text-muted">
            Unidad: <strong class="text-main">{{ form.unidad_medida || 'Sin seleccionar' }}</strong>
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label for="prod-stock-actual" class="block text-sm font-medium text-main mb-1.5">
              Stock actual
            </label>
            <input
              id="prod-stock-actual"
              v-model.number="form.stock_actual"
              type="number"
              step="0.001"
              min="0"
              placeholder="0.000"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prod-stock-minimo" class="block text-sm font-medium text-main mb-1.5">
              Stock mínimo de alerta
            </label>
            <input
              id="prod-stock-minimo"
              v-model.number="form.stock_minimo"
              type="number"
              step="0.001"
              min="0"
              placeholder="5"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </section>

      <!-- Sección 3: Calculadora Financiera y Rentabilidad en Vivo -->
      <section class="space-y-4 rounded-2xl border border-accent-border bg-brand-soft/40 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
            <Calculator class="h-4 w-4" aria-hidden="true" />
            <span>Calculadora Financiera y Rentabilidad en Vivo</span>
          </div>
          <span class="text-[11px] text-muted">
            Valores base antes de IVA para POS y Escudo de Margen
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label for="prod-costo" class="block text-sm font-medium text-main mb-1.5">
              Costo de compra actual (COP)
            </label>
            <input
              id="prod-costo"
              v-model.number="form.costo_compra_actual"
              type="number"
              step="1"
              min="0"
              placeholder="0"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prod-precio-venta" class="block text-sm font-medium text-main mb-1.5">
              Precio de venta base (COP)
            </label>
            <input
              id="prod-precio-venta"
              v-model.number="form.precio_venta_base"
              type="number"
              step="1"
              min="0"
              placeholder="0"
              :disabled="submitting"
              :class="[
                'tabular-nums block w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:outline-none focus:ring-2',
                precioBajoPiso
                  ? 'border-danger focus:border-danger focus:ring-danger/25'
                  : 'border-subtle focus:border-brand focus:ring-brand/20',
              ]"
            />
          </div>

          <div>
            <label for="prod-margen-minimo" class="block text-sm font-medium text-main mb-1.5">
              Margen mínimo permitido (%)
            </label>
            <input
              id="prod-margen-minimo"
              v-model.number="form.margen_minimo_porcentaje"
              type="number"
              step="0.1"
              min="0"
              placeholder="10"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prod-iva" class="block text-sm font-medium text-main mb-1.5">
              Porcentaje IVA
            </label>
            <select
              id="prod-iva"
              v-model.number="form.porcentaje_iva"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-sm text-main transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              <option
                v-for="opcion in OPCIONES_IVA"
                :key="opcion.value"
                :value="opcion.value"
              >
                {{ opcion.label }}
              </option>
            </select>
          </div>
        </div>

        <!-- Panel de resultados reactivos en vivo -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div class="rounded-xl border border-subtle bg-surface p-3">
            <div class="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <ShieldCheck class="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
              <span>Precio Piso (Escudo)</span>
            </div>
            <p class="mt-1 text-lg font-bold text-brand tabular-nums">
              {{ formatearCOP(precioPiso) }}
            </p>
            <p class="text-[11px] text-muted tabular-nums">
              Mínimo con {{ formatearPorcentaje(margenMinimoNumerico) }}
            </p>
          </div>

          <div class="rounded-xl border border-subtle bg-surface p-3">
            <p class="text-[11px] font-medium text-muted">Margen Base Actual</p>
            <p
              class="mt-1 text-lg font-bold tabular-nums"
              :class="
                margenBaseActual === null
                  ? 'text-muted'
                  : precioBajoPiso
                    ? 'text-danger'
                    : 'text-success'
              "
            >
              {{
                margenBaseActual === null
                  ? '—'
                  : formatearPorcentaje(margenBaseActual)
              }}
            </p>
            <p class="text-[11px] text-muted tabular-nums">
              {{
                costoNumerico > 0
                  ? `Utilidad: ${formatearCOP(precioVentaNumerico - costoNumerico)}`
                  : 'Ingresa costo para calcular'
              }}
            </p>
          </div>

          <div class="rounded-xl border border-subtle bg-surface p-3">
            <p class="text-[11px] font-medium text-muted">Referencia IVA incluido</p>
            <p class="mt-1 text-lg font-bold text-main tabular-nums">
              {{ formatearCOP(precioConIvaEstimado) }}
            </p>
            <p class="text-[11px] text-muted tabular-nums">
              Base + {{ Number(form.porcentaje_iva) || 0 }}% IVA
            </p>
          </div>
        </div>

        <!-- Alerta roja si precio_venta_base < precioPiso -->
        <div
          v-if="precioBajoPiso"
          role="alert"
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
        >
          <div class="flex items-start gap-2">
            <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Advertencia de rentabilidad:</strong> El precio de venta base
              (<span class="tabular-nums font-semibold">{{ formatearCOP(precioVentaNumerico) }}</span>)
              está por debajo del precio piso permitido
              (<span class="tabular-nums font-semibold">{{ formatearCOP(precioPiso) }}</span>).
              El POS exigirá PIN de administrador en cada venta.
            </span>
          </div>

          <button
            type="button"
            class="shrink-0 self-start sm:self-center rounded-lg border border-danger/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger hover:bg-danger hover:text-white transition cursor-pointer"
            @click="aplicarPrecioPiso"
          >
            Ajustar al piso
          </button>
        </div>
      </section>
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="cerrar">
        Cancelar
      </BaseButton>
      <BaseButton type="submit" :form="formId" variant="primary" :loading="submitting">
        {{ esEdicion ? 'Guardar Cambios' : 'Crear Producto' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
