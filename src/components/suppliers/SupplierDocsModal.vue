<script setup>
import { computed, ref, watch } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileImage,
  FileText,
  Lock,
  Trash2,
  Upload,
} from 'lucide-vue-next'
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

const emit = defineEmits(['update:modelValue', 'updated'])

const suppliersStore = useSuppliersStore()

const fileInputRef = ref(null)
const subiendo = ref(false)
const abriendoPath = ref(null)
const eliminandoPath = ref(null)
const confirmandoPath = ref(null)
const errorMensaje = ref('')
const exitoMensaje = ref('')

const proveedorActual = computed(() => {
  if (!props.proveedor?.id) return props.proveedor
  return (
    suppliersStore.proveedores.find((p) => p.id === props.proveedor.id) ??
    props.proveedor
  )
})

const documentos = computed(() =>
  Array.isArray(proveedorActual.value?.documentos_legales)
    ? proveedorActual.value.documentos_legales
    : []
)

const subtituloModal = computed(() => {
  if (!proveedorActual.value) return ''
  return `${proveedorActual.value.razon_social} • NIT ${proveedorActual.value.nit}`
})

watch(
  () => props.modelValue,
  (abierto) => {
    if (abierto) {
      errorMensaje.value = ''
      exitoMensaje.value = ''
      confirmandoPath.value = null
    }
  }
)

function esImagen(nombre = '') {
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(nombre)
}

function abrirSelectorArchivo() {
  if (subiendo.value) return
  fileInputRef.value?.click()
}

async function handleFileChange(event) {
  const file = event.target.files?.[0]
  if (!file || !proveedorActual.value?.id) return

  errorMensaje.value = ''
  exitoMensaje.value = ''
  subiendo.value = true

  try {
    await suppliersStore.subirDocumentoLegal(proveedorActual.value.id, file)
    exitoMensaje.value = `Documento "${file.name}" cargado en bóveda privada.`
    emit('updated')
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo subir el documento legal.'
  } finally {
    subiendo.value = false
    if (fileInputRef.value) {
      fileInputRef.value.value = ''
    }
  }
}

async function handleAbrirDocumento(doc) {
  if (!doc?.url || abriendoPath.value) return
  errorMensaje.value = ''
  abriendoPath.value = doc.url

  try {
    const signedUrl = await suppliersStore.obtenerUrlFirmadaDoc(doc.url)
    window.open(signedUrl, '_blank', 'noopener,noreferrer')
  } catch (err) {
    errorMensaje.value =
      err?.message || 'No se pudo generar el enlace temporal del documento.'
  } finally {
    abriendoPath.value = null
  }
}

async function handleEliminarDocumento(doc) {
  if (!doc?.url || !proveedorActual.value?.id || eliminandoPath.value) return
  errorMensaje.value = ''
  exitoMensaje.value = ''
  eliminandoPath.value = doc.url

  try {
    await suppliersStore.eliminarDocumentoLegal(proveedorActual.value.id, doc.url)
    confirmandoPath.value = null
    exitoMensaje.value = `Documento "${doc.nombre}" eliminado correctamente.`
    emit('updated')
  } catch (err) {
    errorMensaje.value = err?.message || 'No se pudo eliminar el documento.'
  } finally {
    eliminandoPath.value = null
  }
}

function cerrar() {
  if (subiendo.value || eliminandoPath.value) return
  emit('update:modelValue', false)
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Documentos Legales (Bóveda Privada)"
    :subtitle="subtituloModal"
    max-width="lg"
    :close-on-backdrop="!subiendo && !eliminandoPath"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <!-- Nota de privacidad -->
      <div class="flex items-start gap-2.5 rounded-xl border border-accent-border bg-brand-soft px-3.5 py-2.5 text-xs text-main">
        <Lock class="h-4 w-4 shrink-0 text-brand mt-0.5" aria-hidden="true" />
        <p>
          Archivos almacenados en el bucket privado <strong>proveedores-docs</strong> (RUT,
          Cámara de Comercio, Certificación Bancaria). Se abren mediante enlaces temporales seguros
          de 1 hora.
        </p>
      </div>

      <!-- Alertas -->
      <div
        v-if="errorMensaje"
        role="alert"
        class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
      >
        <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ errorMensaje }}</span>
      </div>

      <div
        v-if="exitoMensaje"
        role="status"
        class="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm text-success"
      >
        <CheckCircle2 class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ exitoMensaje }}</span>
      </div>

      <!-- Zona de carga -->
      <div class="rounded-2xl border border-dashed border-subtle bg-elevated/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="min-w-0">
          <p class="text-sm font-semibold text-main">Cargar nuevo documento</p>
          <p class="text-xs text-muted">
            Formatos admitidos: PDF o imágenes (RUT, Cámara de Comercio, Certificación Bancaria).
          </p>
        </div>

        <input
          ref="fileInputRef"
          type="file"
          accept="application/pdf,image/*"
          class="hidden"
          @change="handleFileChange"
        />

        <BaseButton
          variant="primary"
          size="sm"
          :loading="subiendo"
          :disabled="!proveedorActual?.id"
          @click="abrirSelectorArchivo"
        >
          <Upload class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{{ subiendo ? 'Subiendo...' : 'Subir archivo' }}</span>
        </BaseButton>
      </div>

      <!-- Listado de documentos -->
      <div class="space-y-2">
        <div class="flex items-center justify-between text-xs text-muted px-1">
          <span class="font-medium uppercase tracking-wider">Documentos registrados</span>
          <span class="tabular-nums">{{ documentos.length }} archivo(s)</span>
        </div>

        <div
          v-if="documentos.length === 0"
          class="rounded-2xl border border-subtle bg-elevated/30 p-6 text-center"
        >
          <FileText class="mx-auto h-8 w-8 text-muted/70" aria-hidden="true" />
          <p class="mt-2 text-sm font-medium text-main">Sin documentos legales cargados</p>
          <p class="mt-0.5 text-xs text-muted">
            Sube el RUT, Cámara de Comercio o Certificación Bancaria para tener respaldo legal del proveedor.
          </p>
        </div>

        <ul v-else class="divide-y divide-subtle rounded-2xl border border-subtle bg-surface overflow-hidden">
          <li
            v-for="doc in documentos"
            :key="doc.url"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-elevated/40 transition-colors"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-elevated text-brand">
                <FileImage v-if="esImagen(doc.nombre)" class="h-4 w-4" aria-hidden="true" />
                <FileText v-else class="h-4 w-4" aria-hidden="true" />
              </div>

              <div class="min-w-0">
                <p class="text-sm font-medium text-main truncate" :title="doc.nombre">
                  {{ doc.nombre }}
                </p>
                <p class="text-[11px] text-muted truncate">
                  Documento privado verificado
                </p>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2 shrink-0">
              <BaseButton
                size="sm"
                variant="secondary"
                :loading="abriendoPath === doc.url"
                :disabled="eliminandoPath === doc.url"
                @click="handleAbrirDocumento(doc)"
              >
                <ExternalLink class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Abrir</span>
              </BaseButton>

              <template v-if="confirmandoPath === doc.url">
                <BaseButton
                  size="sm"
                  variant="danger"
                  :loading="eliminandoPath === doc.url"
                  @click="handleEliminarDocumento(doc)"
                >
                  Confirmar
                </BaseButton>
                <BaseButton
                  size="sm"
                  variant="ghost"
                  :disabled="eliminandoPath === doc.url"
                  @click="confirmandoPath = null"
                >
                  No
                </BaseButton>
              </template>

              <BaseButton
                v-else
                size="sm"
                variant="ghost"
                :disabled="abriendoPath === doc.url || Boolean(eliminandoPath)"
                aria-label="Eliminar documento"
                @click="confirmandoPath = doc.url"
              >
                <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
              </BaseButton>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" :disabled="subiendo || Boolean(eliminandoPath)" @click="cerrar">
        Cerrar
      </BaseButton>
    </template>
  </BaseModal>
</template>
