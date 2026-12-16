<script setup>
import { computed } from 'vue'

/**
 * Insignia semántica para estados de negocio (ej: PAGADO, ONLINE,
 * PENDIENTE_TRANSFERENCIA, STOCK BAJO, CREDITO_FIADO, ANULADO).
 */
const props = defineProps({
  variant: {
    type: String,
    default: 'neutral',
    validator: (val) => ['success', 'warning', 'danger', 'neutral', 'brand'].includes(val),
  },
  label: {
    type: String,
    default: '',
  },
  dot: {
    type: Boolean,
    default: true,
  },
})

const BADGE_VARIANT_CLASSES = {
  success: 'bg-success/10 text-success border-success/25',
  warning: 'bg-warning/10 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/25',
  neutral: 'bg-elevated text-muted border-subtle',
  brand: 'bg-brand-soft text-brand border-accent-border',
}

const DOT_VARIANT_CLASSES = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-muted',
  brand: 'bg-brand',
}

const badgeClasses = computed(() => [
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap',
  BADGE_VARIANT_CLASSES[props.variant] || BADGE_VARIANT_CLASSES.neutral,
])

const dotClasses = computed(() => [
  'h-1.5 w-1.5 rounded-full shrink-0',
  DOT_VARIANT_CLASSES[props.variant] || DOT_VARIANT_CLASSES.neutral,
])
</script>

<template>
  <span :class="badgeClasses">
    <span v-if="dot" :class="dotClasses" aria-hidden="true" />
    <slot>{{ label }}</slot>
  </span>
</template>
