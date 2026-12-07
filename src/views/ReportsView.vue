<script setup>
import { BarChart3 } from 'lucide-vue-next'
import ModulePlaceholder from '@/components/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    titulo="Reportes (Siigo e IA)"
    descripcion="Tableros ejecutivos, exportación contable compatible con Siigo y análisis predictivo asistido por Inteligencia Artificial."
    etiqueta="Acceso restringido"
    :solo-admin="true"
    :icon="BarChart3"
    :funcionalidades="[
      'Exportación contable para Siigo',
      'Proyección de demanda y reposición con IA',
      'Rentabilidad por línea y rotación de inventario',
    ]"
  />
</template>
