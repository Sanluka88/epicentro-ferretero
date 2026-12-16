<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: {
    type: String,
    required: true,
  },
  value: {
    type: [String, Number],
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  icon: {
    type: [Object, Function],
    default: null,
  },
  variant: {
    type: String,
    default: 'default',
    validator: (val) => ['default', 'brand', 'success', 'warning', 'danger'].includes(val),
  },
  trend: {
    type: String,
    default: '',
  },
})

const CARD_VARIANT_CLASSES = {
  default: 'border-subtle',
  brand: 'border-accent-border',
  success: 'border-success/30',
  warning: 'border-warning/30',
  danger: 'border-danger/30',
}

const ICON_VARIANT_CLASSES = {
  default: 'bg-elevated text-muted border-subtle',
  brand: 'bg-brand-soft text-brand border-accent-border',
  success: 'bg-success/10 text-success border-success/25',
  warning: 'bg-warning/10 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/25',
}

const VALUE_VARIANT_CLASSES = {
  default: 'text-main',
  brand: 'text-brand',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
}

const cardClasses = computed(() => [
  'rounded-2xl bg-surface border p-4 sm:p-5 transition-colors',
  CARD_VARIANT_CLASSES[props.variant] || CARD_VARIANT_CLASSES.default,
])

const iconBoxClasses = computed(() => [
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
  ICON_VARIANT_CLASSES[props.variant] || ICON_VARIANT_CLASSES.default,
])

const valueClasses = computed(() => [
  'tabular-nums text-2xl sm:text-3xl font-bold tracking-tight truncate',
  VALUE_VARIANT_CLASSES[props.variant] || VALUE_VARIANT_CLASSES.default,
])

const trendClasses = computed(() => {
  const texto = props.trend.trim()
  if (texto.startsWith('-')) {
    return 'bg-danger/10 text-danger border-danger/25'
  }
  if (texto.startsWith('+')) {
    return 'bg-success/10 text-success border-success/25'
  }
  return 'bg-elevated text-muted border-subtle'
})
</script>

<template>
  <article :class="cardClasses">
    <div class="flex items-start justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div v-if="icon" :class="iconBoxClasses">
          <component :is="icon" class="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 class="text-xs sm:text-sm font-medium text-muted truncate">
          {{ title }}
        </h3>
      </div>

      <div v-if="$slots.action" class="shrink-0">
        <slot name="action" />
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-baseline justify-between gap-2">
      <p :class="valueClasses">
        {{ value }}
      </p>

      <span
        v-if="trend"
        :class="[
          'tabular-nums inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold shrink-0',
          trendClasses,
        ]"
      >
        {{ trend }}
      </span>
    </div>

    <p v-if="subtitle" class="mt-1.5 text-xs text-muted truncate">
      {{ subtitle }}
    </p>
  </article>
</template>
