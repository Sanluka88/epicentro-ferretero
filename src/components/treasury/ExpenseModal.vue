<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { AlertCircle, AlertTriangle } from 'lucide-vue-next'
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
  cuenta_id: '',
  monto: '',
  descripcion: '',
})

const submitting = ref(false)
const errorMensaje = ref('')

const cuentasActivas = computed(() => treasuryStore.cuentasActivas)

const cuentaSeleccionada = computed(() =>
  cuentasActivas.value.find((c) => c.id === form.cuenta_id) ?? null
)

const saldoDisponible = computed(() => Number(cuentaSeleccionada.value?.saldo_actual) || 0)

const montoNumerico = computed(() => {
  if (form.monto === '' || form.monto === null) return 0
  return Number(form.monto)
})

const montoSuperaSaldo = computed(
  () =>
    Boolean(cuentaSeleccionada.value) &&
    Number.isFinite(montoNumerico.value) &&
    montoNumerico.value > saldoDisponible.value
)

const puedeEnviar = computed(
  () =>
    Boolean(form.cuenta_id) &&
    Number.isFinite(montoNumerico.value) &&
    montoNumerico.value > 0 &&
    !montoSuperaSaldo.value &&
    Boolean(form.descripcion.trim()) &&
    !submitting.value
)

function reiniciarFormulario() {
  form.cuenta_id = cuentasActivas.value[0]?.id ?? ''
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

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!form.cuenta_id) {
    errorMensaje.value = 'Selecciona la cuenta desde donde se realizará el gasto.'
    return
  }

  if (!Number.isFinite(montoNumerico.value) || montoNumerico.value <= 0) {
    errorMensaje.value = 'Ingresa un monto válido mayor a $ 0.'
    return
  }

  if (montoSuperaSaldo.value) {
    errorMensaje.value = `El monto supera el saldo disponible (${formatearCOP(saldoDisponible.value)}).`
    return
  }

  if (!form.descripcion.trim()) {
    errorMensaje.value = 'Ingresa una descripción obligatoria del gasto operativo.'
    return
  }

  submitting.value = true
  try {
    await treasuryStore.registrarGasto({
      cuenta_id: form.cuenta_id,
      monto: montoNumerico.value,
      descripcion: form.descripcion.trim(),
    })
    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo registrar el gasto operativo.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Registrar Gasto Operativo"
    subtitle="Descuenta egresos diarios (fletes, acarreos, servicios) mediante transacción auditada."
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
        v-if="cuentasActivas.length === 0"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
      >
        No hay cuentas activas disponibles. Crea o activa una cuenta antes de registrar gastos.
      </div>

      <!-- Cuenta origen -->
      <div>
        <label for="gasto-cuenta" class="block text-sm font-medium text-main mb-1.5">
          Cuenta de origen <span class="text-danger">*</span>
        </label>
        <select
          id="gasto-cuenta"
          v-model="form.cuenta_id"
          :disabled="submitting || cuentasActivas.length === 0"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
          <option value="" disabled>Selecciona una cuenta...</option>
          <option v-for="cuenta in cuentasActivas" :key="cuenta.id" :value="cuenta.id">
            {{ cuenta.nombre }} ({{ cuenta.tipo }}) — {{ formatearCOP(cuenta.saldo_actual) }}
          </option>
        </select>

        <div
          v-if="cuentaSeleccionada"
          class="mt-2 flex items-center justify-between rounded-xl border border-subtle bg-elevated/60 px-3 py-2 text-xs"
        >
          <span class="text-muted">Saldo disponible en {{ cuentaSeleccionada.nombre }}</span>
          <span class="tabular-nums font-semibold text-main">
            {{ formatearCOP(saldoDisponible) }}
          </span>
        </div>
      </div>

      <!-- Monto -->
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <label for="gasto-monto" class="block text-sm font-medium text-main">
            Monto del gasto (COP) <span class="text-danger">*</span>
          </label>
          <span
            class="tabular-nums text-xs font-semibold"
            :class="montoSuperaSaldo ? 'text-danger' : 'text-brand'"
          >
            {{ formatearCOP(montoNumerico > 0 ? montoNumerico : 0) }}
          </span>
        </div>
        <input
          id="gasto-monto"
          v-model.number="form.monto"
          type="number"
          min="1"
          step="100"
          placeholder="Ej: 45000"
          :disabled="submitting || cuentasActivas.length === 0"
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
          El monto ingresado (<strong class="tabular-nums">{{ formatearCOP(montoNumerico) }}</strong>)
          supera el saldo disponible de esta cuenta (<strong class="tabular-nums">{{
            formatearCOP(saldoDisponible)
          }}</strong>).
        </span>
      </div>

      <!-- Descripción -->
      <div>
        <label for="gasto-descripcion" class="block text-sm font-medium text-main mb-1.5">
          Descripción del gasto <span class="text-danger">*</span>
        </label>
        <textarea
          id="gasto-descripcion"
          v-model="form.descripcion"
          rows="3"
          placeholder="Ej: Pago flete transporte de cemento, Servicios públicos, Papelería..."
          :disabled="submitting || cuentasActivas.length === 0"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 resize-none"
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
        variant="danger"
        :loading="submitting"
        :disabled="!puedeEnviar"
      >
        Registrar gasto
      </BaseButton>
    </template>
  </BaseModal>
</template>
