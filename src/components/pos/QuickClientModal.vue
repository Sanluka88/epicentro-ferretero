<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { AlertCircle, UserPlus } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useCartStore } from '@/stores/cartStore'
import { formatearCOP } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue', 'created'])

const cartStore = useCartStore()
const formId = useId()

const TIPOS_DOCUMENTO = ['CC', 'NIT', 'CE', 'PASAPORTE']

const form = reactive({
  tipo_documento: 'CC',
  numero_documento: '',
  nombre_completo: '',
  telefono: '',
  direccion: '',
  cupo_credito: 0,
})

const submitting = ref(false)
const errorMensaje = ref('')

const cupoNumerico = computed(() => {
  const val = Number(form.cupo_credito)
  return Number.isFinite(val) && val >= 0 ? val : 0
})

const puedeGuardar = computed(
  () =>
    Boolean(form.numero_documento.trim()) &&
    Boolean(form.nombre_completo.trim()) &&
    Number(form.cupo_credito) >= 0 &&
    !submitting.value
)

function reiniciarFormulario() {
  form.tipo_documento = 'CC'
  form.numero_documento = ''
  form.nombre_completo = ''
  form.telefono = ''
  form.direccion = ''
  form.cupo_credito = 0
  errorMensaje.value = ''
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      reiniciarFormulario()
    }
  }
)

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!form.numero_documento.trim()) {
    errorMensaje.value = 'El número de documento es obligatorio.'
    return
  }

  if (!form.nombre_completo.trim()) {
    errorMensaje.value = 'El nombre completo o razón social es obligatorio.'
    return
  }

  if (!Number.isFinite(Number(form.cupo_credito)) || Number(form.cupo_credito) < 0) {
    errorMensaje.value = 'El cupo de crédito debe ser mayor o igual a $ 0.'
    return
  }

  submitting.value = true
  try {
    const cliente = await cartStore.crearClienteRapido({
      tipo_documento: form.tipo_documento,
      numero_documento: form.numero_documento.trim(),
      nombre_completo: form.nombre_completo.trim(),
      telefono: form.telefono.trim() || null,
      direccion: form.direccion.trim() || null,
      cupo_credito: cupoNumerico.value,
    })

    emit('created', cliente)
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value =
      err?.message || 'No se pudo registrar el cliente. Verifica si el documento ya existe.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Nuevo Cliente Rápido"
    subtitle="Registra un cliente en mostrador y selecciónalo automáticamente para esta venta."
    max-width="md"
    :close-on-backdrop="!submitting"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form :id="formId" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="errorMensaje"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ errorMensaje }}</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label for="qc-tipo-doc" class="block text-sm font-medium text-main mb-1.5">
            Tipo Doc. <span class="text-danger">*</span>
          </label>
          <select
            id="qc-tipo-doc"
            v-model="form.tipo_documento"
            :disabled="submitting"
            class="block w-full rounded-xl border border-subtle bg-elevated px-3 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option v-for="tipo in TIPOS_DOCUMENTO" :key="tipo" :value="tipo">
              {{ tipo }}
            </option>
          </select>
        </div>

        <div class="sm:col-span-2">
          <label for="qc-num-doc" class="block text-sm font-medium text-main mb-1.5">
            Número de documento <span class="text-danger">*</span>
          </label>
          <input
            id="qc-num-doc"
            v-model="form.numero_documento"
            type="text"
            placeholder="Ej: 1098765432"
            :disabled="submitting"
            class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      <div>
        <label for="qc-nombre" class="block text-sm font-medium text-main mb-1.5">
          Nombre completo / Razón social <span class="text-danger">*</span>
        </label>
        <input
          id="qc-nombre"
          v-model="form.nombre_completo"
          type="text"
          placeholder="Ej: Carlos Andrés Gómez / Constructora Norte SAS"
          :disabled="submitting"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label for="qc-telefono" class="block text-sm font-medium text-main mb-1.5">
            Teléfono / WhatsApp
          </label>
          <input
            id="qc-telefono"
            v-model="form.telefono"
            type="tel"
            placeholder="Ej: 3001234567"
            :disabled="submitting"
            class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <div>
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <label for="qc-cupo" class="block text-sm font-medium text-main">
              Cupo crédito (COP)
            </label>
            <span class="tabular-nums text-xs font-semibold text-brand">
              {{ formatearCOP(cupoNumerico) }}
            </span>
          </div>
          <input
            id="qc-cupo"
            v-model.number="form.cupo_credito"
            type="number"
            min="0"
            step="10000"
            placeholder="0"
            :disabled="submitting"
            class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      <div>
        <label for="qc-direccion" class="block text-sm font-medium text-main mb-1.5">
          Dirección de obra o entrega
        </label>
        <input
          id="qc-direccion"
          v-model="form.direccion"
          type="text"
          placeholder="Ej: Calle 45 # 12-30, Barrio Centro"
          :disabled="submitting"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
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
        <UserPlus class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Guardar y Seleccionar</span>
      </BaseButton>
    </template>
  </BaseModal>
</template>
