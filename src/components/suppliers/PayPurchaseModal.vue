<script setup>
import { computed, onUnmounted, ref, useId, watch } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Landmark,
} from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useSuppliersStore } from '@/stores/suppliersStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP, formatearFecha } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  compra: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const suppliersStore = useSuppliersStore()
const treasuryStore = useTreasuryStore()
const formId = useId()

const cuentaOrigenId = ref('')
const submitting = ref(false)
const errorMensaje = ref('')
const copiado = ref(false)
let copyTimer = null

const cuentasActivas = computed(() => treasuryStore.cuentasActivas)

const montoTotal = computed(() => Number(props.compra?.total_pagado) || 0)

const proveedorInfo = computed(() => props.compra?.proveedores ?? {})

const cuentaSeleccionada = computed(
  () => cuentasActivas.value.find((c) => c.id === cuentaOrigenId.value) ?? null
)

const saldoDisponible = computed(() => Number(cuentaSeleccionada.value?.saldo_actual) || 0)

const saldoInsuficiente = computed(
  () => Boolean(cuentaSeleccionada.value) && saldoDisponible.value < montoTotal.value
)

const puedeConfirmar = computed(
  () =>
    Boolean(props.compra?.id) &&
    Boolean(cuentaOrigenId.value) &&
    !saldoInsuficiente.value &&
    !submitting.value
)

async function inicializar() {
  errorMensaje.value = ''
  copiado.value = false

  if (treasuryStore.cuentas.length === 0) {
    try {
      await treasuryStore.cargarCuentas()
    } catch {
      // Error manejado por store
    }
  }

  const sugeridaActiva = cuentasActivas.value.find(
    (c) => c.id === props.compra?.cuenta_origen_id
  )
  cuentaOrigenId.value = sugeridaActiva?.id ?? cuentasActivas.value[0]?.id ?? ''
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      inicializar()
    }
  }
)

async function copiarNumeroCuenta() {
  const numero = proveedorInfo.value?.numero_cuenta
  if (!numero || typeof navigator === 'undefined' || !navigator.clipboard) return

  try {
    await navigator.clipboard.writeText(numero)
    copiado.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiado.value = false
    }, 2000)
  } catch {
    // Silenciar si el navegador restringe el portapapeles
  }
}

onUnmounted(() => {
  if (copyTimer) {
    clearTimeout(copyTimer)
  }
})

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!props.compra?.id) {
    errorMensaje.value = 'No se ha seleccionado una orden de compra válida.'
    return
  }

  if (!cuentaOrigenId.value) {
    errorMensaje.value = 'Selecciona la cuenta bancaria o caja desde donde realizas el pago.'
    return
  }

  if (saldoInsuficiente.value) {
    errorMensaje.value = `Saldo insuficiente en ${cuentaSeleccionada.value.nombre} (${formatearCOP(saldoDisponible.value)}).`
    return
  }

  submitting.value = true
  try {
    await suppliersStore.pagarCompra({
      compra_id: props.compra.id,
      cuenta_origen: cuentaOrigenId.value,
    })

    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo confirmar el pago de la compra.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Confirmar Pago a Proveedor"
    subtitle="Verifica los datos bancarios del proveedor y selecciona la cuenta de origen para registrar el egreso."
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

      <!-- Resumen de factura y monto -->
      <div class="rounded-2xl border border-accent-border bg-brand-soft p-4 space-y-2">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs font-medium text-muted">Proveedor</p>
            <p class="text-sm font-semibold text-main truncate">
              {{ proveedorInfo.razon_social || '—' }}
            </p>
            <p class="text-xs text-muted tabular-nums">
              NIT {{ proveedorInfo.nit || 'N/A' }} • Factura:
              <strong class="text-main">{{
                compra?.numero_factura_proveedor || 'Sin número'
              }}</strong>
            </p>
          </div>
          <span class="text-[11px] text-muted tabular-nums shrink-0">
            {{ formatearFecha(compra?.fecha_compra) }}
          </span>
        </div>

        <div class="pt-2 border-t border-accent-border flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted">
            Monto a transferir
          </span>
          <span class="tabular-nums text-2xl font-bold text-brand">
            {{ formatearCOP(montoTotal) }}
          </span>
        </div>
      </div>

      <!-- Datos bancarios del proveedor -->
      <div class="rounded-2xl border border-subtle bg-elevated/50 p-4 space-y-2.5">
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <Landmark class="h-4 w-4 text-brand" aria-hidden="true" />
          <span>Datos Bancarios del Proveedor</span>
        </div>

        <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          <div>
            <dt class="text-muted">Banco</dt>
            <dd class="font-medium text-main mt-0.5">
              {{ proveedorInfo.banco_nombre || 'No registrado' }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Tipo de cuenta</dt>
            <dd class="font-medium text-main mt-0.5">
              {{ proveedorInfo.tipo_cuenta || 'No registrado' }}
            </dd>
          </div>
          <div class="col-span-2">
            <dt class="text-muted">Titular</dt>
            <dd class="font-medium text-main mt-0.5">
              {{ proveedorInfo.titular_cuenta || proveedorInfo.razon_social || 'No registrado' }}
            </dd>
          </div>
          <div class="col-span-2">
            <dt class="text-muted">Número de cuenta</dt>
            <dd class="mt-1 flex items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-3 py-2">
              <span class="tabular-nums text-sm font-semibold text-main">
                {{ proveedorInfo.numero_cuenta || 'Sin número de cuenta' }}
              </span>

              <button
                v-if="proveedorInfo.numero_cuenta"
                type="button"
                @click="copiarNumeroCuenta"
                class="inline-flex items-center gap-1 rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer shrink-0"
              >
                <Check v-if="copiado" class="h-3.5 w-3.5 text-success" aria-hidden="true" />
                <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
                <span>{{ copiado ? 'Copiado' : 'Copiar' }}</span>
              </button>
            </dd>
          </div>
        </dl>
      </div>

      <!-- Selector de cuenta bancaria de origen -->
      <div
        v-if="cuentasActivas.length === 0"
        class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
      >
        No hay cuentas activas en Tesorería. Crea o activa una cuenta para confirmar el pago.
      </div>

      <div v-else>
        <label for="pagar-cuenta-origen" class="block text-sm font-medium text-main mb-1.5">
          Cuenta de origen del pago <span class="text-danger">*</span>
        </label>
        <select
          id="pagar-cuenta-origen"
          v-model="cuentaOrigenId"
          :disabled="submitting"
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
          <span
            class="tabular-nums font-semibold"
            :class="saldoInsuficiente ? 'text-danger' : 'text-success'"
          >
            {{ formatearCOP(saldoDisponible) }}
          </span>
        </div>
      </div>

      <div
        v-if="saldoInsuficiente"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          La cuenta seleccionada no tiene saldo suficiente (<strong class="tabular-nums">{{
            formatearCOP(saldoDisponible)
          }}</strong>) para cubrir los <strong class="tabular-nums">{{ formatearCOP(montoTotal) }}</strong>.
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
        <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Confirmar Pago</span>
      </BaseButton>
    </template>
  </BaseModal>
</template>
