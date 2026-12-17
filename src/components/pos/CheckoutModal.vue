<script setup>
import { computed, ref, useId, watch } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  ShieldAlert,
  UserCheck,
} from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { DOCUMENTO_CONSUMIDOR_FINAL, useCartStore } from '@/stores/cartStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import { formatearCOP } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue', 'completed'])

const cartStore = useCartStore()
const treasuryStore = useTreasuryStore()
const formId = useId()

const METODOS_PAGO = [
  { value: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
  { value: 'CONTADO_BANCO', label: 'Banco / Transferencia', icon: Landmark },
  { value: 'CREDITO_FIADO', label: 'Crédito / Fiado', icon: CreditCard },
]

const metodoPago = ref('EFECTIVO')
const cuentaDestinoId = ref('')
const efectivoRecibido = ref('')
const deudaClienteActual = ref(0)
const cargandoDeuda = ref(false)
const errorCuentas = ref('')
const submitting = ref(false)
const errorMensaje = ref('')

const totalAPagar = computed(() => Math.round(cartStore.totalAPagar))
const clienteActual = computed(() => cartStore.clienteSeleccionado)

const esConsumidorFinal = computed(
  () =>
    !clienteActual.value ||
    clienteActual.value.numero_documento === DOCUMENTO_CONSUMIDOR_FINAL
)

const cuentasFiltradas = computed(() => {
  if (metodoPago.value === 'EFECTIVO') {
    return treasuryStore.cuentasActivas.filter((c) => c.tipo === 'EFECTIVO')
  }
  if (metodoPago.value === 'CONTADO_BANCO') {
    return treasuryStore.cuentasActivas.filter(
      (c) => c.tipo === 'BANCO' || c.tipo === 'BILLETERA'
    )
  }
  return []
})

const efectivoNumerico = computed(() => {
  if (efectivoRecibido.value === '' || efectivoRecibido.value === null) return 0
  const val = Number(efectivoRecibido.value)
  return Number.isFinite(val) ? val : 0
})

const cambioADevolver = computed(() => {
  if (metodoPago.value !== 'EFECTIVO' || efectivoNumerico.value <= 0) return 0
  return Math.max(efectivoNumerico.value - totalAPagar.value, 0)
})

const faltanteEfectivo = computed(() => {
  if (metodoPago.value !== 'EFECTIVO' || efectivoRecibido.value === '') return 0
  return Math.max(totalAPagar.value - efectivoNumerico.value, 0)
})

const cupoCreditoCliente = computed(() => Number(clienteActual.value?.cupo_credito) || 0)

const cupoDisponibleCliente = computed(() =>
  Math.max(cupoCreditoCliente.value - deudaClienteActual.value, 0)
)

const creditoBloqueado = computed(() => {
  if (metodoPago.value !== 'CREDITO_FIADO') return false
  if (esConsumidorFinal.value) return true
  if (cargandoDeuda.value) return true
  return totalAPagar.value > cupoDisponibleCliente.value
})

const puedeConfirmar = computed(() => {
  if (submitting.value || cartStore.items.length === 0) return false
  if (metodoPago.value === 'CREDITO_FIADO') {
    return !creditoBloqueado.value
  }
  if (!cuentaDestinoId.value) return false
  if (
    metodoPago.value === 'EFECTIVO' &&
    efectivoRecibido.value !== '' &&
    efectivoNumerico.value < totalAPagar.value
  ) {
    return false
  }
  return true
})

function seleccionarCuentaPorDefecto() {
  const lista = cuentasFiltradas.value
  if (lista.some((c) => c.id === cuentaDestinoId.value)) return
  cuentaDestinoId.value = lista[0]?.id ?? ''
}

async function cargarDeudaSiAplica() {
  if (!clienteActual.value || esConsumidorFinal.value) {
    deudaClienteActual.value = 0
    return
  }

  cargandoDeuda.value = true
  try {
    deudaClienteActual.value = await cartStore.obtenerDeudaCliente(clienteActual.value.id)
  } catch {
    deudaClienteActual.value = 0
  } finally {
    cargandoDeuda.value = false
  }
}

async function inicializarModal() {
  errorMensaje.value = ''
  errorCuentas.value = ''
  metodoPago.value = 'EFECTIVO'
  efectivoRecibido.value = totalAPagar.value > 0 ? totalAPagar.value : ''

  if (treasuryStore.cuentas.length === 0) {
    try {
      await treasuryStore.cargarCuentas()
    } catch (err) {
      errorCuentas.value =
        err?.message || 'No se pudieron consultar las cuentas de tesorería.'
    }
  }

  seleccionarCuentaPorDefecto()
  await cargarDeudaSiAplica()
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      inicializarModal()
    }
  }
)

watch(metodoPago, (nuevoMetodo) => {
  errorMensaje.value = ''
  if (nuevoMetodo !== 'CREDITO_FIADO') {
    seleccionarCuentaPorDefecto()
  }
  if (nuevoMetodo === 'EFECTIVO' && !efectivoRecibido.value && totalAPagar.value > 0) {
    efectivoRecibido.value = totalAPagar.value
  }
})

function aplicarDenominacionExacta() {
  efectivoRecibido.value = totalAPagar.value
}

function sumarBillete(monto) {
  const base = efectivoNumerico.value > 0 ? efectivoNumerico.value : 0
  efectivoRecibido.value = base + monto
}

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (cartStore.items.length === 0) {
    errorMensaje.value = 'El carrito está vacío.'
    return
  }

  if (metodoPago.value === 'CREDITO_FIADO') {
    if (esConsumidorFinal.value) {
      errorMensaje.value =
        'No se puede vender a crédito a CONSUMIDOR FINAL. Selecciona o crea un cliente identificado.'
      return
    }
    if (totalAPagar.value > cupoDisponibleCliente.value) {
      errorMensaje.value = `El total supera el cupo de crédito disponible (${formatearCOP(cupoDisponibleCliente.value)}).`
      return
    }
  } else {
    if (!cuentaDestinoId.value) {
      errorMensaje.value = 'Selecciona la cuenta destino donde ingresará el dinero.'
      return
    }
    if (
      metodoPago.value === 'EFECTIVO' &&
      efectivoRecibido.value !== '' &&
      efectivoNumerico.value < totalAPagar.value
    ) {
      errorMensaje.value = 'El efectivo recibido es menor al total a pagar.'
      return
    }
  }

  submitting.value = true
  try {
    const ventaCreada = await cartStore.procesarVenta({
      metodo_pago: metodoPago.value,
      cuenta_destino_id:
        metodoPago.value === 'CREDITO_FIADO' ? null : cuentaDestinoId.value,
    })

    emit('completed', ventaCreada)
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo completar el cobro de la venta.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Finalizar Cobro"
    subtitle="Selecciona el método de pago y confirma el ingreso de la venta."
    max-width="lg"
    :close-on-backdrop="!submitting"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form :id="formId" class="space-y-5" novalidate @submit.prevent="handleSubmit">
      <!-- Total destacado -->
      <div class="rounded-2xl border border-accent-border bg-brand-soft p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-muted">
            Total a Pagar
          </p>
          <p class="tabular-nums text-3xl sm:text-4xl font-extrabold text-brand mt-0.5">
            {{ formatearCOP(totalAPagar) }}
          </p>
        </div>
        <div class="sm:text-right text-xs text-muted space-y-1">
          <p class="flex sm:justify-end items-center gap-1.5 font-medium text-main">
            <UserCheck class="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
            <span>{{ clienteActual?.nombre_completo || 'CONSUMIDOR FINAL' }}</span>
          </p>
          <p class="tabular-nums">
            {{ cartStore.items.length }} producto{{ cartStore.items.length === 1 ? '' : 's' }} •
            IVA est.: {{ formatearCOP(cartStore.totalIvaEstimado) }}
          </p>
        </div>
      </div>

      <div
        v-if="errorMensaje"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ errorMensaje }}</span>
      </div>

      <!-- Selector de Método de Pago -->
      <div>
        <span class="block text-sm font-medium text-main mb-2">
          Método de pago <span class="text-danger">*</span>
        </span>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            v-for="metodo in METODOS_PAGO"
            :key="metodo.value"
            type="button"
            :disabled="submitting"
            @click="metodoPago = metodo.value"
            class="flex items-center justify-center sm:justify-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium transition cursor-pointer"
            :class="
              metodoPago === metodo.value
                ? 'border-brand bg-brand-soft text-brand shadow-xs'
                : 'border-subtle bg-elevated text-main hover:border-accent-border'
            "
          >
            <component :is="metodo.icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ metodo.label }}</span>
          </button>
        </div>
      </div>

      <!-- Flujo Contado (Efectivo o Banco) -->
      <template v-if="metodoPago !== 'CREDITO_FIADO'">
        <div
          v-if="errorCuentas"
          class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning"
        >
          {{ errorCuentas }}
        </div>

        <div
          v-if="cuentasFiltradas.length === 0"
          class="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
        >
          No hay cuentas activas de tipo
          <strong>{{ metodoPago === 'EFECTIVO' ? 'EFECTIVO' : 'BANCO / BILLETERA' }}</strong>
          disponibles para recibir este pago.
        </div>

        <div v-else>
          <label for="checkout-cuenta-destino" class="block text-sm font-medium text-main mb-1.5">
            Cuenta destino del dinero <span class="text-danger">*</span>
          </label>
          <select
            id="checkout-cuenta-destino"
            v-model="cuentaDestinoId"
            :disabled="submitting"
            class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            <option value="" disabled>Selecciona una cuenta...</option>
            <option v-for="cuenta in cuentasFiltradas" :key="cuenta.id" :value="cuenta.id">
              {{ cuenta.nombre }} ({{ cuenta.tipo }})
            </option>
          </select>
        </div>

        <!-- Calculadora de cambio para Efectivo -->
        <div
          v-if="metodoPago === 'EFECTIVO'"
          class="rounded-2xl border border-subtle bg-elevated/60 p-4 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <label for="checkout-efectivo-recibido" class="text-sm font-medium text-main">
              Efectivo recibido del cliente
            </label>
            <button
              type="button"
              class="text-xs font-semibold text-brand hover:underline cursor-pointer"
              @click="aplicarDenominacionExacta"
            >
              Pago exacto
            </button>
          </div>

          <input
            id="checkout-efectivo-recibido"
            v-model.number="efectivoRecibido"
            type="number"
            min="0"
            step="500"
            placeholder="Ingresa el monto recibido..."
            :disabled="submitting"
            class="tabular-nums block w-full rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-base font-semibold text-main placeholder:text-muted transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="billete in [10000, 20000, 50000, 100000]"
              :key="billete"
              type="button"
              class="tabular-nums rounded-lg border border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer"
              @click="sumarBillete(billete)"
            >
              +{{ formatearCOP(billete) }}
            </button>
          </div>

          <div class="pt-2 border-t border-subtle flex items-center justify-between text-sm">
            <span class="text-muted">
              {{ faltanteEfectivo > 0 ? 'Falta por recibir' : 'Cambio a devolver' }}
            </span>
            <span
              class="tabular-nums text-lg font-bold"
              :class="faltanteEfectivo > 0 ? 'text-danger' : 'text-success'"
            >
              {{ formatearCOP(faltanteEfectivo > 0 ? faltanteEfectivo : cambioADevolver) }}
            </span>
          </div>
        </div>
      </template>

      <!-- Flujo Crédito / Fiado -->
      <template v-else>
        <div
          v-if="esConsumidorFinal"
          role="alert"
          class="flex items-start gap-3 rounded-2xl border border-danger/35 bg-danger/10 p-4 text-sm text-danger"
        >
          <ShieldAlert class="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p class="font-semibold">Cliente no apto para crédito</p>
            <p class="mt-0.5 text-xs">
              Las ventas a <strong>CREDITO / FIADO</strong> requieren un cliente identificado.
              Cierra este modal y selecciona o crea un cliente distinto a <strong>CONSUMIDOR FINAL (222222222222)</strong>.
            </p>
          </div>
        </div>

        <div v-else class="rounded-2xl border border-subtle bg-elevated/60 p-4 space-y-3">
          <div class="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
            <span>Estado de Cupo de Crédito</span>
            <span v-if="cargandoDeuda" class="text-brand">Verificando...</span>
          </div>

          <dl class="grid grid-cols-3 gap-2 text-xs sm:text-sm">
            <div class="rounded-xl border border-subtle bg-surface p-2.5">
              <dt class="text-muted text-[11px]">Cupo autorizado</dt>
              <dd class="tabular-nums font-bold text-main mt-0.5">
                {{ formatearCOP(cupoCreditoCliente) }}
              </dd>
            </div>
            <div class="rounded-xl border border-subtle bg-surface p-2.5">
              <dt class="text-muted text-[11px]">Deuda actual</dt>
              <dd class="tabular-nums font-bold text-warning mt-0.5">
                {{ formatearCOP(deudaClienteActual) }}
              </dd>
            </div>
            <div class="rounded-xl border border-subtle bg-surface p-2.5">
              <dt class="text-muted text-[11px]">Cupo disponible</dt>
              <dd
                class="tabular-nums font-bold mt-0.5"
                :class="
                  totalAPagar > cupoDisponibleCliente ? 'text-danger' : 'text-success'
                "
              >
                {{ formatearCOP(cupoDisponibleCliente) }}
              </dd>
            </div>
          </dl>

          <div
            v-if="!cargandoDeuda && totalAPagar > cupoDisponibleCliente"
            role="alert"
            class="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              El total de esta venta (<strong class="tabular-nums">{{ formatearCOP(totalAPagar) }}</strong>)
              excede el cupo de crédito disponible del cliente.
            </span>
          </div>
        </div>
      </template>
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
        <span>Confirmar Venta</span>
      </BaseButton>
    </template>
  </BaseModal>
</template>
