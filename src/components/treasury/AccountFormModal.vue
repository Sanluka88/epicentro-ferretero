<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { AlertCircle, Banknote, Landmark, Smartphone } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const treasuryStore = useTreasuryStore()
const formId = useId()

const TIPOS_CUENTA = [
  { value: 'BANCO', label: 'Banco', icon: Landmark },
  { value: 'BILLETERA', label: 'Billetera', icon: Smartphone },
  { value: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
]

const form = reactive({
  nombre: '',
  tipo: 'BANCO',
  numero_cuenta: '',
  saldo_actual: 0,
})

const submitting = ref(false)
const errorMensaje = ref('')

const saldoNumerico = computed(() => {
  if (form.saldo_actual === '' || form.saldo_actual === null) return 0
  return Number(form.saldo_actual)
})

const saldoInvalido = computed(
  () => !Number.isFinite(saldoNumerico.value) || saldoNumerico.value < 0
)

function reiniciarFormulario() {
  form.nombre = ''
  form.tipo = 'BANCO'
  form.numero_cuenta = ''
  form.saldo_actual = 0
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

  if (!form.nombre.trim()) {
    errorMensaje.value = 'Ingresa el nombre de la cuenta (ej: Bancolombia, Caja Mostrador).'
    return
  }

  if (saldoInvalido.value) {
    errorMensaje.value = 'El saldo inicial debe ser un valor numérico mayor o igual a $ 0.'
    return
  }

  submitting.value = true
  try {
    await treasuryStore.crearCuenta({
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      numero_cuenta: form.numero_cuenta.trim(),
      saldo_actual: saldoNumerico.value,
    })
    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo crear la cuenta bancaria.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Nueva Cuenta"
    subtitle="Registra una cuenta bancaria, billetera digital o caja de efectivo."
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

      <!-- Tipo de cuenta -->
      <div>
        <span class="block text-xs font-medium text-muted mb-2">Tipo de cuenta</span>
        <div class="grid grid-cols-3 gap-2.5">
          <button
            v-for="item in TIPOS_CUENTA"
            :key="item.value"
            type="button"
            :disabled="submitting"
            @click="form.tipo = item.value"
            :class="[
              'flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer',
              form.tipo === item.value
                ? 'bg-brand-soft text-brand border-accent-border ring-1 ring-brand/30'
                : 'bg-elevated text-muted border-subtle hover:text-main hover:border-accent-border',
            ]"
          >
            <component :is="item.icon" class="h-4 w-4" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </div>

      <!-- Nombre de la cuenta -->
      <div>
        <label for="cuenta-nombre" class="block text-sm font-medium text-main mb-1.5">
          Nombre de la cuenta <span class="text-danger">*</span>
        </label>
        <input
          id="cuenta-nombre"
          v-model="form.nombre"
          type="text"
          placeholder="Ej: Bancolombia Corriente, Nequi, Caja Mostrador"
          :disabled="submitting"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
      </div>

      <!-- Número de cuenta -->
      <div>
        <label for="cuenta-numero" class="block text-sm font-medium text-main mb-1.5">
          Número de cuenta / línea
          <span class="text-xs font-normal text-muted">(opcional)</span>
        </label>
        <input
          id="cuenta-numero"
          v-model="form.numero_cuenta"
          type="text"
          :placeholder="
            form.tipo === 'EFECTIVO'
              ? 'Ej: Caja principal #1'
              : form.tipo === 'BILLETERA'
                ? 'Ej: 300 123 4567'
                : 'Ej: 001-482910-02'
          "
          :disabled="submitting"
          class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
      </div>

      <!-- Saldo inicial -->
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <label for="cuenta-saldo" class="block text-sm font-medium text-main">
            Saldo inicial (COP)
          </label>
          <span class="tabular-nums text-xs font-semibold text-brand">
            {{ formatearCOP(saldoInvalido ? 0 : saldoNumerico) }}
          </span>
        </div>
        <input
          id="cuenta-saldo"
          v-model.number="form.saldo_actual"
          type="number"
          min="0"
          step="100"
          placeholder="0"
          :disabled="submitting"
          class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
      </div>
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="cerrar">
        Cancelar
      </BaseButton>
      <BaseButton type="submit" :form="formId" variant="primary" :loading="submitting">
        Crear cuenta
      </BaseButton>
    </template>
  </BaseModal>
</template>
