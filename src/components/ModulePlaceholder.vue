<script setup>
defineProps({
  titulo: {
    type: String,
    required: true,
  },
  descripcion: {
    type: String,
    required: true,
  },
  etiqueta: {
    type: String,
    default: 'Módulo en construcción',
  },
  soloAdmin: {
    type: Boolean,
    default: false,
  },
  icon: {
    type: [Object, Function],
    required: true,
  },
  funcionalidades: {
    type: Array,
    default: () => [],
  },
})
</script>

<template>
  <div class="max-w-5xl mx-auto space-y-6">
    <section class="rounded-2xl bg-surface border border-subtle shadow-xs p-6 sm:p-8">
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div class="flex items-start gap-4">
          <div class="h-12 w-12 rounded-2xl bg-brand-soft text-brand border border-accent-border flex items-center justify-center shrink-0">
            <component :is="icon" class="h-6 w-6" />
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-xl font-bold text-main">{{ titulo }}</h2>
              <span class="inline-flex items-center rounded-full bg-elevated border border-subtle px-2.5 py-0.5 text-xs font-medium text-muted">
                {{ etiqueta }}
              </span>
              <span
                v-if="soloAdmin"
                class="inline-flex items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand"
              >
                Solo ADMIN
              </span>
            </div>
            <p class="mt-2 text-sm text-muted max-w-2xl">
              {{ descripcion }}
            </p>
          </div>
        </div>
      </div>

      <div v-if="funcionalidades.length" class="mt-6 pt-6 border-t border-subtle">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-muted mb-3">
          Capacidades planificadas del módulo
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div
            v-for="item in funcionalidades"
            :key="item"
            class="rounded-xl border border-subtle bg-elevated px-4 py-3 text-sm text-main"
          >
            {{ item }}
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
