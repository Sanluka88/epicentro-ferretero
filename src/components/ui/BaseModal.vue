<script setup>
import { computed, onUnmounted, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  title: {
    type: String,
    default: '',
  },
  subtitle: {
    type: String,
    default: '',
  },
  maxWidth: {
    type: String,
    default: 'md',
    validator: (val) => ['sm', 'md', 'lg', 'xl', '2xl', '3xl'].includes(val),
  },
  closeOnBackdrop: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['update:modelValue', 'close'])

const titleId = useId()

const MAX_WIDTH_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
}

const panelWidthClass = computed(
  () => MAX_WIDTH_CLASSES[props.maxWidth] || MAX_WIDTH_CLASSES.md
)

let previousBodyOverflow = null

function cerrar() {
  emit('update:modelValue', false)
  emit('close')
}

function handleBackdropClick() {
  if (props.closeOnBackdrop) {
    cerrar()
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && props.modelValue) {
    event.stopPropagation()
    cerrar()
  }
}

function bloquearScrollBody() {
  if (typeof document === 'undefined') return
  if (previousBodyOverflow === null) {
    previousBodyOverflow = document.body.style.overflow
  }
  document.body.style.overflow = 'hidden'
}

function restaurarScrollBody() {
  if (typeof document === 'undefined') return
  if (previousBodyOverflow !== null) {
    document.body.style.overflow = previousBodyOverflow
    previousBodyOverflow = null
  }
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (typeof window === 'undefined') return
    if (abierto) {
      bloquearScrollBody()
      window.addEventListener('keydown', handleKeydown)
    } else {
      restaurarScrollBody()
      window.removeEventListener('keydown', handleKeydown)
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown)
  }
  restaurarScrollBody()
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="modelValue"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title || $slots.header ? titleId : undefined"
        @click.self="handleBackdropClick"
      >
        <div
          :class="[
            'w-full bg-surface text-main border border-subtle shadow-2xl',
            'rounded-t-2xl sm:rounded-2xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden',
            panelWidthClass,
          ]"
        >
          <!-- Cabecera -->
          <header
            v-if="title || subtitle || $slots.header"
            class="shrink-0 flex items-start justify-between gap-4 px-5 py-4 sm:px-6 border-b border-subtle"
          >
            <div :id="titleId" class="min-w-0 flex-1">
              <slot name="header">
                <h3 v-if="title" class="text-base sm:text-lg font-semibold text-main leading-snug">
                  {{ title }}
                </h3>
                <p v-if="subtitle" class="mt-0.5 text-xs sm:text-sm text-muted">
                  {{ subtitle }}
                </p>
              </slot>
            </div>

            <button
              type="button"
              class="shrink-0 rounded-lg p-1.5 text-muted hover:text-main hover:bg-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 cursor-pointer"
              aria-label="Cerrar modal"
              @click="cerrar"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <!-- Botón de cierre flotante si no hay cabecera -->
          <div v-else class="shrink-0 flex justify-end px-4 pt-3">
            <button
              type="button"
              class="rounded-lg p-1.5 text-muted hover:text-main hover:bg-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 cursor-pointer"
              aria-label="Cerrar modal"
              @click="cerrar"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <!-- Contenido principal -->
          <div class="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            <slot />
          </div>

          <!-- Pie opcional -->
          <footer
            v-if="$slots.footer"
            class="shrink-0 flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 sm:px-6 border-t border-subtle bg-elevated/50"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
