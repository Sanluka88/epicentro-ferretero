<script setup>
import { computed } from 'vue'
import { Loader2 } from 'lucide-vue-next'

const props = defineProps({
  variant: {
    type: String,
    default: 'primary',
    validator: (val) => ['primary', 'secondary', 'danger', 'ghost'].includes(val),
  },
  size: {
    type: String,
    default: 'md',
    validator: (val) => ['sm', 'md', 'lg'].includes(val),
  },
  type: {
    type: String,
    default: 'button',
    validator: (val) => ['button', 'submit'].includes(val),
  },
  loading: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  block: {
    type: Boolean,
    default: false,
  },
})

const VARIANT_CLASSES = {
  primary:
    'bg-gold-metallic text-slate-950 font-semibold shadow-sm hover:brightness-105 active:brightness-95 focus-visible:ring-brand/50',
  secondary:
    'bg-elevated text-main border border-subtle font-medium hover:bg-surface hover:border-accent-border focus-visible:ring-brand/40',
  danger:
    'bg-danger text-white font-semibold shadow-sm hover:brightness-110 active:brightness-95 focus-visible:ring-danger/50',
  ghost:
    'bg-transparent text-muted font-medium hover:text-main hover:bg-elevated focus-visible:ring-brand/40',
}

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-5 py-3 text-base gap-2.5 rounded-xl',
}

const SPINNER_SIZE_CLASSES = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
}

const isDisabled = computed(() => props.disabled || props.loading)

const buttonClasses = computed(() => [
  'inline-flex items-center justify-center select-none transition-all duration-150 cursor-pointer',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  'disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
  VARIANT_CLASSES[props.variant] || VARIANT_CLASSES.primary,
  SIZE_CLASSES[props.size] || SIZE_CLASSES.md,
  props.block ? 'w-full' : '',
])
</script>

<template>
  <button
    :type="type"
    :disabled="isDisabled"
    :aria-busy="loading || undefined"
    :class="buttonClasses"
  >
    <Loader2
      v-if="loading"
      :class="['animate-spin shrink-0', SPINNER_SIZE_CLASSES[size]]"
      aria-hidden="true"
    />
    <slot />
  </button>
</template>
