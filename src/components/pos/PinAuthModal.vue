<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import { AlertCircle, AlertTriangle, Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { calcularPrecioPiso, useCartStore } from '@/stores/cartStore'
import { formatearCOP, formatearPorcentaje } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue', 'authorized'])

const cartStore = useCartStore()
const formId = useId()

const pin = ref('')
const mostrarPin = ref(false)
const verifying = ref(false)
const errorMensaje = ref('')
const pinInputRef = ref(null)

const itemsAfectados = computed(() =>
  cartStore.itemsBajoPrecioPiso.map((item) => {
    const precioPiso = calcularPrecioPiso(item.costo_compra, item.margen_minimo)
    const precioFinal = Number(item.precio_final) || 0
    const costo = Number(item.costo_compra) || 0
    const margenResultante = costo > 0 ? ((precioFinal - costo) / costo) * 100 : 0

    return {
      ...item,
      precioPiso,
      margenResultante,
    }
  })
)

const pinValidoLongitud = computed(() => {
  const limpio = pin.value.trim()
  return limpio.length >= 4 && limpio.length <= 6
})

watch(
  () => props.modelValue,
  async (abierto) => {
    if (abierto) {
      pin.value = ''
      mostrarPin.value = false
      errorMensaje.value = ''
      await nextTick()
      pinInputRef.value?.focus()
    }
  }
)

function cerrar() {
  if (verifying.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''
  const pinLimpio = pin.value.trim()

  if (pinLimpio.length < 4 || pinLimpio.length > 6) {
    errorMensaje.value = 'Ingresa un PIN de autorización válido de 4 a 6 dígitos.'
    return
  }

  verifying.value = true
  try {
    const autorizado = await cartStore.verificarPinAdmin(pinLimpio)
    if (!autorizado) {
      errorMensaje.value = 'PIN incorrecto o no pertenece a un Administrador activo.'
      pin.value = ''
      await nextTick()
      pinInputRef.value?.focus()
      return
    }

    emit('authorized')
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value =
      err?.message || 'No se pudo validar el PIN de autorización. Intenta de nuevo.'
  } finally {
    verifying.value = false
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Autorización de Margen Mínimo"
    subtitle="Uno o más productos fueron negociados por debajo de su precio piso permitido."
    max-width="lg"
    :close-on-backdrop="!verifying"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form :id="formId" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div class="flex items-start gap-3 rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm text-warning">
        <ShieldAlert class="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p class="font-semibold">Escudo de Rentabilidad Activado</p>
          <p class="mt-0.5 text-xs text-main/80">
            Para proteger el margen mínimo de la ferretería, solicita el PIN de un Administrador para continuar con el cobro.
          </p>
        </div>
      </div>

      <!-- Lista de ítems bajo precio piso -->
      <div class="rounded-2xl border border-subtle bg-elevated/60 overflow-hidden">
        <div class="px-4 py-2.5 border-b border-subtle flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
          <span>Productos bajo precio piso ({{ itemsAfectados.length }})</span>
          <span>Negociado vs Piso</span>
        </div>
        <ul class="divide-y divide-subtle max-h-52 overflow-y-auto">
          <li
            v-for="item in itemsAfectados"
            :key="item.producto_id"
            class="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div class="min-w-0">
              <p class="font-medium text-main truncate">{{ item.nombre }}</p>
              <p class="text-xs text-muted tabular-nums">
                Margen resultante:
                <span
                  class="font-semibold"
                  :class="item.margenResultante < 0 ? 'text-danger' : 'text-warning'"
                >
                  {{ formatearPorcentaje(item.margenResultante) }}
                </span>
                (mín. {{ formatearPorcentaje(item.margen_minimo) }})
              </p>
            </div>
            <div class="text-right shrink-0 tabular-nums">
              <p class="font-bold text-warning">
                {{ formatearCOP(item.precio_final) }}
              </p>
              <p class="text-[11px] text-muted">
                Piso: {{ formatearCOP(item.precioPiso) }}
              </p>
            </div>
          </li>
        </ul>
      </div>

      <div
        v-if="errorMensaje"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ errorMensaje }}</span>
      </div>

      <!-- Campo PIN Admin -->
      <div>
        <label for="pin-admin-input" class="block text-sm font-medium text-main mb-1.5">
          PIN de Administrador (4 a 6 dígitos) <span class="text-danger">*</span>
        </label>
        <div class="relative">
          <KeyRound
            class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
            aria-hidden="true"
          />
          <input
            id="pin-admin-input"
            ref="pinInputRef"
            v-model="pin"
            :type="mostrarPin ? 'text' : 'password'"
            inputmode="numeric"
            maxlength="6"
            autocomplete="one-time-code"
            placeholder="••••"
            :disabled="verifying"
            class="tabular-nums tracking-[0.35em] block w-full rounded-xl border border-subtle bg-elevated pl-10 pr-11 py-3 text-center text-lg font-bold text-main placeholder:tracking-normal placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <button
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:text-main hover:bg-surface transition cursor-pointer"
            :aria-label="mostrarPin ? 'Ocultar PIN' : 'Mostrar PIN'"
            @click="mostrarPin = !mostrarPin"
          >
            <EyeOff v-if="mostrarPin" class="h-4 w-4" aria-hidden="true" />
            <Eye v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p class="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <AlertTriangle class="h-3.5 w-3.5 text-warning shrink-0" aria-hidden="true" />
          <span>Esta autorización aplica únicamente para la venta actual.</span>
        </p>
      </div>
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="verifying" @click="cerrar">
        Volver a negociar
      </BaseButton>
      <BaseButton
        type="submit"
        :form="formId"
        variant="primary"
        :loading="verifying"
        :disabled="!pinValidoLongitud || verifying"
      >
        Autorizar y Cobrar
      </BaseButton>
    </template>
  </BaseModal>
</template>
