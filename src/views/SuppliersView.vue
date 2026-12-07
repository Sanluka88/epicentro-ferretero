<script setup>
import { Truck } from 'lucide-vue-next'
import ModulePlaceholder from '@/components/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    titulo="Proveedores y Compras"
    descripcion="Gestión de proveedores, órdenes de compra, recepción de mercancía y actualización automática de costos."
    etiqueta="Acceso restringido"
    :solo-admin="true"
    :icon="Truck"
    :funcionalidades="[
      'Directorio de proveedores y condiciones de crédito',
      'Órdenes de compra y recepción de facturas',
      'Cuentas por pagar y vencimientos',
    ]"
  />
</template>
