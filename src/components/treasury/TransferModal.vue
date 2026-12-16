<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { AlertCircle, AlertTriangle, ArrowRightLeft } from 'lucide-vue-next'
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

const form = reactive({
  cuenta_origen: '',
  cuenta_destino: '',
  monto: '',
  descripcion: '',
})

const submitting = ref(false)
const errorMensaje = ref('')

const cuentasActivas = computed(() => treasuryStore.cuentasActivas)

const cuentasDestinoDisponibles = computed(() =>
  cuentasActivas.value.filter((cuenta) => cuenta.id !== form.cuenta_origen)
)

const cuentaOrigenObj = computed(
  () => cuentasActivas.value.find((c) => c.id === form.cuenta_origen) ?? null
)

const saldoOrigen = computed(() => Number(cuentaOrigenObj.value?.saldo_actual) || 0)

const montoNumerico = computed(() => {
  if (form.monto === '' || form.monto === null) return 0
  return Number(form.monto)
})

const montoSuperaSaldo = computed(
  () =>
    Boolean(cuentaOrigenObj.value) &&
    Number.isFinite(montoNumerico.value) &&
    montoNumerico.value > saldoOrigen.value
)

const puedeEnviar = computed(
  () =>
    cuentasActivas.value.length >= 2 &&
    Boolean(form.cuenta_origen) &&
    Boolean(form.cuenta_destino) &&
    form.cuenta_origen !== form.cuenta_destino &&
    Number.isFinite(montoNumerico.value) &&
    montoNumerico.value > 0 &&
    !montoSuperaSaldo.value &&
    !submitting.value
)

function reiniciarFormulario() {
  const activas = cuentasActivas.value
  form.cuenta_origen = activas[0]?.id ?? ''
  form.cuenta_destino = activas[1]?.id ?? ''
  form.monto = ''
  form.descripcion = ''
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

watch(
  () => form.cuenta_origen,
  (nuevoOrigen) => {
    if (form.cuenta_destino === nuevoOrigen) {
      form.cuenta_destino = cuentasDestinoDisponibles.value[0]?.id ?? ''
    }
  }
)

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (cuentasActivas.value.length < 2) {
    errorMensaje.value = 'Se necesitan al menos 2 cuentas activas para realizar una transferencia.'
    return
  }

  if (!form.cuenta_origen || !form.cuenta_destino) {
    errorMensaje.value = 'Selecciona la cuenta de origen y la cuenta de destino.'
    return
  }

  if (form.cuenta_origen === form.cuenta_destino) {
    errorMensaje.value = 'La cuenta de destino debe ser distinta a la cuenta de origen.'
    return
  }

  if (!Number.isFinite(montoNumerico.value) || montoNumerico.value <= 0) {
    errorMensaje.value = 'Ingresa un monto válido mayor a $ 0.'
    return
  }

  if (montoSuperaSaldo.value) {
    errorMensaje.value = `El monto supera el saldo disponible en origen (${formatearCOP(saldoOrigen.value)}).`
    return
  }

  submitting.value = true
  try {
    await treasuryStore.transferirEntreCuentas({
      cuenta_origen: form.cuenta_origen,
      cuenta_destino: form.cuenta_destino,
      monto: montoNumerico.value,
      descripcion: form.descripcion.trim(),
    })
    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo completar la transferencia interna.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Transferencia entre Cuentas"
    subtitle="Mueve fondos entre tus cuentas propias (ej: Caja Mostrador a Bancolombia)."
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

      <div
        v-if="cuentasActivas.length < 2"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
      >
        Necesitas al menos 2 cuentas activas para realizar transferencias internas.
      </div>

      <!-- Cuenta origen -->
      <div>
        <label for="transfer-origen" class="block text-sm font-medium text-main mb-1.5">
          Cuenta de origen <span class="text-danger">*</span>
        </label>
        <select
          id="transfer-origen"
          v-model="form.cuenta_origen"
          :disabled="submitting || cuentasActivas.length < 2"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
          <option value="" disabled>Selecciona cuenta origen...</option>
          <option v-for="cuenta in cuentasActivas" :key="cuenta.id" :value="cuenta.id">
            {{ cuenta.nombre }} ({{ cuenta.tipo }}) — {{ formatearCOP(cuenta.saldo_actual) }}
          </option>
        </select>

        <div
          v-if="cuentaOrigenObj"
          class="mt-2 flex items-center justify-between rounded-xl border border-subtle bg-elevated/60 px-3 py-2 text-xs"
        >
          <span class="text-muted">Saldo disponible en origen</span>
          <span class="tabular-nums font-semibold text-main">
            {{ formatearCOP(saldoOrigen) }}
          </span>
        </div>
      </div>

      <div class="flex justify-center -my-1">
        <span
          class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-subtle bg-elevated text-muted"
          aria-hidden="true"
        >
          <ArrowRightLeft class="h-3.5 w-3.5" />
        </span>
      </div>

      <!-- Cuenta destino -->
      <div>
        <label for="transfer-destino" class="block text-sm font-medium text-main mb-1.5">
          Cuenta de destino <span class="text-danger">*</span>
        </label>
        <select
          id="transfer-destino"
          v-model="form.cuenta_destino"
          :disabled="submitting || cuentasDestinoDisponibles.length === 0"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
          <option value="" disabled>Selecciona cuenta destino...</option>
          <option
            v-for="cuenta in cuentasDestinoDisponibles"
            :key="cuenta.id"
            :value="cuenta.id"
          >
            {{ cuenta.nombre }} ({{ cuenta.tipo }}) — {{ formatearCOP(cuenta.saldo_actual) }}
          </option>
        </select>
      </div>

      <!-- Monto -->
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <label for="transfer-monto" class="block text-sm font-medium text-main">
            Monto a transferir (COP) <span class="text-danger">*</span>
          </label>
          <span
            class="tabular-nums text-xs font-semibold"
            :class="montoSuperaSaldo ? 'text-danger' : 'text-brand'"
          >
            {{ formatearCOP(montoNumerico > 0 ? montoNumerico : 0) }}
          </span>
        </div>
        <input
          id="transfer-monto"
          v-model.number="form.monto"
          type="number"
          min="1"
          step="100"
          placeholder="Ej: 500000"
          :disabled="submitting || cuentasActivas.length < 2"
          class="tabular-nums block w-full rounded-xl border bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:outline-none focus:ring-2"
          :class="
            montoSuperaSaldo
              ? 'border-danger focus:border-danger focus:ring-danger/20'
              : 'border-subtle focus:border-brand focus:ring-brand/20'
          "
        />
      </div>

      <!-- Alerta si supera el saldo -->
      <div
        v-if="montoSuperaSaldo"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          El monto (<strong class="tabular-nums">{{ formatearCOP(montoNumerico) }}</strong>) supera
          el saldo de la cuenta origen (<strong class="tabular-nums">{{
            formatearCOP(saldoOrigen)
          }}</strong>).
        </span>
      </div>

      <!-- Descripción opcional -->
      <div>
        <label for="transfer-descripcion" class="block text-sm font-medium text-main mb-1.5">
          Descripción
          <span class="text-xs font-normal text-muted">(opcional)</span>
        </label>
        <input
          id="transfer-descripcion"
          v-model="form.descripcion"
          type="text"
          placeholder="Ej: Consignación cierre de caja"
          :disabled="submitting || cuentasActivas.length < 2"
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
        :disabled="!puedeEnviar"
      >
        Confirmar transferencia
      </BaseButton>
    </template>
  </BaseModal>
</template>
