<script setup>
import { ShoppingCart } from 'lucide-vue-next'
import ModulePlaceholder from '@/components/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    titulo="Punto de Venta (POS)"
    descripcion="Módulo de facturación rápida, lectura de códigos de barras, soporte offline con Dexie y cierre de caja para mostrador."
    etiqueta="Disponible para ADMIN y VENDEDOR"
    :icon="ShoppingCart"
    :funcionalidades="[
      'Búsqueda instantánea de SKU y código de barras',
      'Cola de ventas offline con IndexedDB (Dexie)',
      'Múltiples medios de pago y comprobantes',
    ]"
  />
</template>
