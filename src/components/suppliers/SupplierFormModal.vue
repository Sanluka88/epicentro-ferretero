<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { AlertCircle, Building2, Landmark } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useSuppliersStore } from '@/stores/suppliersStore'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  proveedor: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const suppliersStore = useSuppliersStore()
const formId = useId()
const banksListId = useId()

const BANCOS_SUGERIDOS = [
  'Bancolombia',
  'Davivienda',
  'Banco de Bogotá',
  'BBVA Colombia',
  'Banco de Occidente',
  'Banco Popular',
  'Banco Caja Social',
  'Banco Agrario',
  'Scotiabank Colpatria',
  'Nequi',
  'Daviplata',
]

const TIPOS_CUENTA = ['Ahorros', 'Corriente']

const form = reactive({
  razon_social: '',
  nit: '',
  telefono: '',
  email: '',
  banco_nombre: '',
  tipo_cuenta: 'Ahorros',
  numero_cuenta: '',
  titular_cuenta: '',
})

const submitting = ref(false)
const errorMensaje = ref('')

const esEdicion = computed(() => Boolean(props.proveedor?.id))

const tituloModal = computed(() =>
  esEdicion.value ? 'Editar Proveedor' : 'Nuevo Proveedor'
)

const subtituloModal = computed(() =>
  esEdicion.value
    ? 'Actualiza los datos comerciales y bancarios del proveedor.'
    : 'Registra un proveedor con su información comercial y cuenta bancaria para transferencias.'
)

function cargarDesdeProps() {
  errorMensaje.value = ''
  if (props.proveedor) {
    form.razon_social = props.proveedor.razon_social ?? ''
    form.nit = props.proveedor.nit ?? ''
    form.telefono = props.proveedor.telefono ?? ''
    form.email = props.proveedor.email ?? ''
    form.banco_nombre = props.proveedor.banco_nombre ?? ''
    form.tipo_cuenta = props.proveedor.tipo_cuenta || 'Ahorros'
    form.numero_cuenta = props.proveedor.numero_cuenta ?? ''
    form.titular_cuenta = props.proveedor.titular_cuenta ?? ''
  } else {
    form.razon_social = ''
    form.nit = ''
    form.telefono = ''
    form.email = ''
    form.banco_nombre = ''
    form.tipo_cuenta = 'Ahorros'
    form.numero_cuenta = ''
    form.titular_cuenta = ''
  }
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      cargarDesdeProps()
    }
  }
)

function cerrar() {
  if (submitting.value) return
  emit('update:modelValue', false)
}

async function handleSubmit() {
  errorMensaje.value = ''

  if (!form.razon_social.trim()) {
    errorMensaje.value = 'La razón social del proveedor es obligatoria.'
    return
  }

  if (!form.nit.trim()) {
    errorMensaje.value = 'El NIT del proveedor es obligatorio.'
    return
  }

  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errorMensaje.value = 'El correo electrónico ingresado no tiene un formato válido.'
    return
  }

  submitting.value = true
  try {
    await suppliersStore.guardarProveedor(
      {
        razon_social: form.razon_social.trim(),
        nit: form.nit.trim(),
        telefono: form.telefono.trim(),
        email: form.email.trim(),
        banco_nombre: form.banco_nombre.trim(),
        tipo_cuenta: form.tipo_cuenta,
        numero_cuenta: form.numero_cuenta.trim(),
        titular_cuenta: form.titular_cuenta.trim(),
      },
      props.proveedor?.id ?? null
    )

    emit('saved', { esEdicion: esEdicion.value })
    emit('update:modelValue', false)
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo guardar el proveedor.'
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
    max-width="lg"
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

      <!-- Sección 1: Datos Comerciales -->
      <section class="space-y-3.5 rounded-2xl border border-subtle bg-elevated/40 p-4">
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
          <Building2 class="h-4 w-4" aria-hidden="true" />
          <span>Datos Comerciales</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label for="prov-razon-social" class="block text-sm font-medium text-main mb-1.5">
              Razón Social <span class="text-danger">*</span>
            </label>
            <input
              id="prov-razon-social"
              v-model="form.razon_social"
              type="text"
              placeholder="Ej: Distribuidora Ferretera Nacional S.A.S."
              :disabled="submitting"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prov-nit" class="block text-sm font-medium text-main mb-1.5">
              NIT <span class="text-danger">*</span>
            </label>
            <input
              id="prov-nit"
              v-model="form.nit"
              type="text"
              placeholder="Ej: 900123456-7"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prov-telefono" class="block text-sm font-medium text-main mb-1.5">
              Teléfono
            </label>
            <input
              id="prov-telefono"
              v-model="form.telefono"
              type="tel"
              placeholder="Ej: 310 456 7890"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div class="sm:col-span-2">
            <label for="prov-email" class="block text-sm font-medium text-main mb-1.5">
              Correo Electrónico
            </label>
            <input
              id="prov-email"
              v-model="form.email"
              type="email"
              placeholder="Ej: cartera@distribuidora.com.co"
              :disabled="submitting"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </section>

      <!-- Sección 2: Datos Bancarios para Transferencias -->
      <section class="space-y-3.5 rounded-2xl border border-subtle bg-elevated/40 p-4">
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
          <Landmark class="h-4 w-4" aria-hidden="true" />
          <span>Datos Bancarios para Transferencias</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label for="prov-banco" class="block text-sm font-medium text-main mb-1.5">
              Banco
            </label>
            <input
              id="prov-banco"
              v-model="form.banco_nombre"
              type="text"
              :list="banksListId"
              placeholder="Ej: Bancolombia, Davivienda, Banco de Bogotá"
              :disabled="submitting"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <datalist :id="banksListId">
              <option v-for="banco in BANCOS_SUGERIDOS" :key="banco" :value="banco" />
            </datalist>
          </div>

          <div>
            <label for="prov-tipo-cuenta" class="block text-sm font-medium text-main mb-1.5">
              Tipo de cuenta
            </label>
            <select
              id="prov-tipo-cuenta"
              v-model="form.tipo_cuenta"
              :disabled="submitting"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              <option v-for="tipo in TIPOS_CUENTA" :key="tipo" :value="tipo">
                {{ tipo }}
              </option>
            </select>
          </div>

          <div>
            <label for="prov-numero-cuenta" class="block text-sm font-medium text-main mb-1.5">
              Número de cuenta
            </label>
            <input
              id="prov-numero-cuenta"
              v-model="form.numero_cuenta"
              type="text"
              placeholder="Ej: 245-001829-10"
              :disabled="submitting"
              class="tabular-nums block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label for="prov-titular" class="block text-sm font-medium text-main mb-1.5">
              Titular de la cuenta
            </label>
            <input
              id="prov-titular"
              v-model="form.titular_cuenta"
              type="text"
              placeholder="Nombre o razón social del titular"
              :disabled="submitting"
              class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </section>
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="cerrar">
        Cancelar
      </BaseButton>
      <BaseButton type="submit" :form="formId" variant="primary" :loading="submitting">
        {{ esEdicion ? 'Guardar cambios' : 'Crear proveedor' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
