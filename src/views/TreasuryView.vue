<script setup>
import { Landmark } from 'lucide-vue-next'
import ModulePlaceholder from '@/components/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    titulo="Tesorería"
    descripcion="Control de cuentas bancarias, cajas menores, conciliación y trazabilidad de ingresos y egresos de la ferretería."
    etiqueta="Acceso restringido"
    :solo-admin="true"
    :icon="Landmark"
    :funcionalidades="[
      'Saldos consolidados por cuenta bancaria',
      'Registro de movimientos e ingresos',
      'Notificaciones automáticas vía Telegram',
    ]"
  />
</template>
