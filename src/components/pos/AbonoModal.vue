<script setup>
import { computed, ref, useId, watch } from 'vue'
import { AlertCircle, AlertTriangle, CheckCircle2, HandCoins } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useCartStore } from '@/stores/cartStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP, formatearFecha } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  venta: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const cartStore = useCartStore()
const treasuryStore = useTreasuryStore()
const formId = useId()

const cuentaDestinoId = ref('')
const monto = ref('')
const submitting = ref(false)
const errorMensaje = ref('')
const errorCuentas = ref('')

const cuentasActivas = computed(() => treasuryStore.cuentasActivas)

const deudaOriginal = computed(() => Number(props.venta?.total_venta) || 0)

const totalAbonado = computed(() =>
  (props.venta?.abonos_cartera ?? []).reduce(
    (sum, abono) => sum + (Number(abono.monto_abonado) || 0),
    0
  )
)

const saldoPendiente = computed(() =>
  Math.max(deudaOriginal.value - totalAbonado.value, 0)
)

const montoNumerico = computed(() => {
  if (monto.value === '' || monto.value === null) return 0
  const val = Number(monto.value)
  return Number.isFinite(val) ? val : 0
})

const montoSuperaSaldo = computed(
  () => montoNumerico.value > saldoPendiente.value
)

const puedeConfirmar = computed(
  () =>
    Boolean(props.venta?.id) &&
    Boolean(cuentaDestinoId.value) &&
    montoNumerico.value > 0 &&
    !montoSuperaSaldo.value &&
    !submitting.value
)

async function inicializarModal() {
  errorMensaje.value = ''
  errorCuentas.value = ''
  monto.value = saldoPendiente.value > 0 ? saldoPendiente.value : ''

  if (treasuryStore.cuentas.length === 0) {
    try {
      await treasuryStore.cargarCuentas()
    } catch (err) {
      errorCuentas.value =
        err?.message || 'No se pudieron consultar las cuentas de tesorería.'
    }
  }

  cuentaDestinoId.value = cuentasActivas.value[0]?.id ?? ''
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      inicializarModal()
    }
  }
)

function aplicarSaldoCompleto() {
  monto.value = saldoPendiente.value
}

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!props.venta?.id) {
    errorMensaje.value = 'No se ha seleccionado una venta a crédito válida.'
    return
  }

  if (!cuentaDestinoId.value) {
    errorMensaje.value = 'Selecciona la cuenta donde ingresa el abono.'
    return
  }

  if (montoNumerico.value <= 0) {
    errorMensaje.value = 'Ingresa un monto de abono válido mayor a $ 0.'
    return
  }

  if (montoSuperaSaldo.value) {
    errorMensaje.value = `El abono supera el saldo pendiente (${formatearCOP(saldoPendiente.value)}).`
    return
  }

  submitting.value = true
  try {
    await cartStore.registrarAbono({
      venta_id: props.venta.id,
      cuenta_destino_id: cuentaDestinoId.value,
      monto: montoNumerico.value,
    })

    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo registrar el abono a la cartera.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Registrar Abono a Cartera"
    subtitle="Ingresa un pago parcial o total para descontar de la deuda pendiente del cliente."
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

      <!-- Resumen de la deuda -->
      <div v-if="venta" class="rounded-2xl border border-accent-border bg-brand-soft p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-brand tabular-nums">
              Ticket #{{ venta.numero_ticket }}
            </p>
            <p class="text-sm font-semibold text-main truncate mt-0.5">
              {{ venta.clientes?.nombre_completo || 'Cliente' }}
            </p>
            <p class="text-xs text-muted tabular-nums">
              Doc: {{ venta.clientes?.numero_documento || '—' }}
            </p>
          </div>
          <span class="text-[11px] text-muted tabular-nums shrink-0">
            {{ formatearFecha(venta.fecha_venta) }}
          </span>
        </div>

        <dl class="grid grid-cols-3 gap-2 pt-2 border-t border-accent-border text-xs">
          <div>
            <dt class="text-muted">Deuda original</dt>
            <dd class="tabular-nums font-semibold text-main mt-0.5">
              {{ formatearCOP(deudaOriginal) }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Total abonado</dt>
            <dd class="tabular-nums font-semibold text-success mt-0.5">
              {{ formatearCOP(totalAbonado) }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Saldo pendiente</dt>
            <dd class="tabular-nums font-bold text-brand mt-0.5">
              {{ formatearCOP(saldoPendiente) }}
            </dd>
          </div>
        </dl>
      </div>

      <div
        v-if="errorCuentas"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning"
      >
        {{ errorCuentas }}
      </div>

      <!-- Cuenta destino -->
      <div
        v-if="cuentasActivas.length === 0"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
      >
        No hay cuentas activas disponibles para recibir el abono.
      </div>

      <div v-else>
        <label for="abono-cuenta-destino" class="block text-sm font-medium text-main mb-1.5">
          Cuenta donde ingresa el dinero <span class="text-danger">*</span>
        </label>
        <select
          id="abono-cuenta-destino"
          v-model="cuentaDestinoId"
          :disabled="submitting"
          class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        >
          <option value="" disabled>Selecciona una cuenta...</option>
          <option v-for="cuenta in cuentasActivas" :key="cuenta.id" :value="cuenta.id">
            {{ cuenta.nombre }} ({{ cuenta.tipo }})
          </option>
        </select>
      </div>

      <!-- Monto a abonar -->
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <label for="abono-monto" class="block text-sm font-medium text-main">
            Monto a abonar (COP) <span class="text-danger">*</span>
          </label>
          <button
            type="button"
            class="text-xs font-semibold text-brand hover:underline cursor-pointer"
            @click="aplicarSaldoCompleto"
          >
            Saldar total ({{ formatearCOP(saldoPendiente) }})
          </button>
        </div>
        <input
          id="abono-monto"
          v-model.number="monto"
          type="number"
          min="1"
          :max="saldoPendiente"
          step="100"
          placeholder="Ej: 50000"
          :disabled="submitting || cuentasActivas.length === 0"
          class="tabular-nums block w-full rounded-xl border bg-elevated px-3.5 py-2.5 text-base font-semibold text-main placeholder:text-muted transition focus:bg-surface focus:outline-none focus:ring-2"
          :class="
            montoSuperaSaldo
              ? 'border-danger focus:border-danger focus:ring-danger/20'
              : 'border-subtle focus:border-brand focus:ring-brand/20'
          "
        />
      </div>

      <div
        v-if="montoSuperaSaldo"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          El abono (<strong class="tabular-nums">{{ formatearCOP(montoNumerico) }}</strong>)
          supera el saldo pendiente (<strong class="tabular-nums">{{ formatearCOP(saldoPendiente) }}</strong>).
        </span>
      </div>

      <div
        v-else-if="montoNumerico > 0"
        class="flex items-center justify-between rounded-xl border border-subtle bg-elevated/60 px-3.5 py-2 text-xs"
      >
        <span class="text-muted">Nuevo saldo pendiente tras el abono</span>
        <span class="tabular-nums font-bold text-main">
          {{ formatearCOP(Math.max(saldoPendiente - montoNumerico, 0)) }}
        </span>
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
        :disabled="!puedeConfirmar"
      >
        <CheckCircle2 v-if="montoNumerico === saldoPendiente && saldoPendiente > 0" class="h-4 w-4 shrink-0" aria-hidden="true" />
        <HandCoins v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Confirmar Abono</span>
      </BaseButton>
    </template>
  </BaseModal>
</template>
