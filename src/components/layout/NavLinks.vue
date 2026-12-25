<script setup>
import { RouterLink } from 'vue-router'

defineProps({
  items: {
    type: Array,
    required: true,
  },
  variant: {
    type: String,
    default: 'sidebar', // 'sidebar' | 'drawer' | 'bottom'
    validator: (value) => ['sidebar', 'drawer', 'bottom'].includes(value),
  },
})
</script>

<template>
  <!-- Variante: Barra inferior móvil -->
  <template v-if="variant === 'bottom'">
    <RouterLink
      v-for="item in items"
      :key="item.name"
      :to="item.to"
      v-slot="{ isActive, isExactActive }"
      class="flex flex-col items-center justify-center gap-1 flex-1 py-1.5 rounded-lg text-[11px] font-medium transition"
      :class="(item.exact ? isExactActive : isActive) ? 'text-main' : 'text-muted hover:text-main'"
    >
      <span
        class="p-1.5 rounded-xl transition"
        :class="(item.exact ? isExactActive : isActive) ? 'bg-brand text-brand-contrast' : ''"
      >
        <component :is="item.icon" class="h-4 w-4" />
      </span>
      <span class="truncate max-w-16">{{ item.shortLabel }}</span>
    </RouterLink>
  </template>

  <!-- Variante: Sidebar Desktop y Drawer Móvil -->
  <template v-else>
    <RouterLink
      v-for="item in items"
      :key="item.name"
      :to="item.to"
      v-slot="{ isActive, isExactActive }"
      class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition"
      :class="
        (item.exact ? isExactActive : isActive)
          ? 'bg-brand text-brand-contrast shadow-sm'
          : 'text-muted hover:bg-elevated hover:text-main'
      "
    >
      <component :is="item.icon" class="h-4 w-4 shrink-0" />
      <span :class="{ truncate: variant === 'sidebar' }">{{ item.label }}</span>
    </RouterLink>
  </template>
</template>