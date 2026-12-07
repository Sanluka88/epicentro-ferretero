<script setup>
import { Package } from 'lucide-vue-next'
import ModulePlaceholder from '@/components/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    titulo="Inventario y Productos"
    descripcion="Administración del catálogo ferretero, control de existencias mínimas, precios por lista y exportación a Excel."
    etiqueta="Disponible para ADMIN y VENDEDOR"
    :icon="Package"
    :funcionalidades="[
      'Catálogo con stock en tiempo real',
      'Alertas de inventario bajo',
      'Importación y exportación masiva con XLSX',
    ]"
  />
</template>
