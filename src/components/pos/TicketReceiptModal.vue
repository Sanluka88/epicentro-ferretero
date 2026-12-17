<script setup>
import { computed } from 'vue'
import { CheckCircle2, Printer, RotateCcw } from 'lucide-vue-next'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { formatearCOP, formatearCantidad, formatearFecha } from '@/utils/formatters'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  venta: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['update:modelValue', 'new-sale'])

const metodoEtiqueta = computed(() => {
  const metodo = props.venta?.metodo_pago
  if (metodo === 'CREDITO_FIADO') return 'Crédito / Fiado'
  if (metodo === 'CONTADO_BANCO') return 'Contado Banco'
  if (metodo === 'EFECTIVO') return 'Efectivo'
  return metodo || '—'
})

const detalles = computed(() => props.venta?.detalle_ventas ?? [])

function imprimirTicket() {
  if (typeof window !== 'undefined') {
    window.print()
  }
}

function iniciarNuevaVenta() {
  emit('update:modelValue', false)
  emit('new-sale')
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Venta Completada"
    subtitle="Comprobante de venta generado y sincronizado con inventario y tesorería."
    max-width="md"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="venta" class="space-y-4">
      <div class="flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm text-success">
        <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Ticket <strong class="tabular-nums">#{{ venta.numero_ticket }}</strong> registrado exitosamente.
        </span>
      </div>

      <!-- Recibo visual -->
      <div class="rounded-2xl border border-subtle bg-elevated/50 p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
        <div class="text-center border-b border-dashed border-subtle pb-3">
          <p class="text-base font-extrabold tracking-tight text-main">
            EPICENTRO FERRETERO
          </p>
          <p class="text-xs text-muted mt-0.5">Comprobante de Venta Mostrador</p>
          <p class="tabular-nums text-sm font-bold text-brand mt-1">
            Ticket #{{ venta.numero_ticket }}
          </p>
        </div>

        <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
          <div>
            <dt class="text-muted">Fecha</dt>
            <dd class="font-medium text-main tabular-nums">
              {{ formatearFecha(venta.fecha_venta, true) }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Atendido por</dt>
            <dd class="font-medium text-main truncate">
              {{ venta.perfiles_usuarios?.nombre || 'Mostrador' }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Cliente</dt>
            <dd class="font-medium text-main truncate">
              {{ venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}
            </dd>
          </div>
          <div>
            <dt class="text-muted">Documento</dt>
            <dd class="font-medium text-main tabular-nums">
              {{ venta.clientes?.numero_documento || '222222222222' }}
            </dd>
          </div>
          <div class="col-span-2">
            <dt class="text-muted">Forma de pago</dt>
            <dd class="font-medium text-main">
              {{ metodoEtiqueta }}
              <span v-if="venta.cuentas_bancarias?.nombre" class="text-muted">
                ({{ venta.cuentas_bancarias.nombre }})
              </span>
            </dd>
          </div>
        </dl>

        <!-- Detalle de productos -->
        <div class="border-t border-dashed border-subtle pt-3 space-y-2">
          <div class="flex justify-between text-[11px] font-semibold uppercase tracking-wider text-muted">
            <span>Producto / Cant.</span>
            <span>Subtotal</span>
          </div>

          <ul class="divide-y divide-subtle/60">
            <li
              v-for="item in detalles"
              :key="item.id"
              class="py-2 flex items-start justify-between gap-3 text-xs"
            >
              <div class="min-w-0">
                <p class="font-medium text-main">
                  {{ item.productos?.nombre || 'Producto' }}
                </p>
                <p class="text-muted tabular-nums">
                  {{ formatearCantidad(item.cantidad, item.productos?.unidad_medida || '') }} ×
                  {{ formatearCOP(item.precio_final_negociado) }}
                </p>
              </div>
              <span class="tabular-nums font-semibold text-main shrink-0">
                {{ formatearCOP(Number(item.cantidad) * Number(item.precio_final_negociado)) }}
              </span>
            </li>
          </ul>
        </div>

        <!-- Totales -->
        <div class="border-t border-dashed border-subtle pt-3 space-y-1.5 text-xs">
          <div class="flex justify-between text-muted">
            <span>Subtotal base</span>
            <span class="tabular-nums font-medium text-main">
              {{ formatearCOP(venta.subtotal) }}
            </span>
          </div>
          <div class="flex justify-between text-muted">
            <span>IVA incluido / discriminado</span>
            <span class="tabular-nums font-medium text-main">
              {{ formatearCOP(venta.total_iva) }}
            </span>
          </div>
          <div
            v-if="Number(venta.dinero_cedido_negociacion) > 0"
            class="flex justify-between text-brand"
          >
            <span>Descuento por negociación</span>
            <span class="tabular-nums font-semibold">
              -{{ formatearCOP(venta.dinero_cedido_negociacion) }}
            </span>
          </div>
          <div class="pt-2 border-t border-subtle flex justify-between items-baseline">
            <span class="text-sm font-bold text-main">TOTAL PAGADO</span>
            <span class="tabular-nums text-xl font-extrabold text-brand">
              {{ formatearCOP(venta.total_venta) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="imprimirTicket">
        <Printer class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Imprimir Ticket</span>
      </BaseButton>
      <BaseButton variant="primary" @click="iniciarNuevaVenta">
        <RotateCcw class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Nueva Venta</span>
      </BaseButton>
    </template>
  </BaseModal>

  <!-- Versión optimizada exclusivamente para impresión térmica / hoja -->
  <Teleport to="body">
    <div
      v-if="modelValue && venta"
      id="pos-ticket-printable"
      class="hidden print:block p-4 text-black bg-white font-mono text-xs max-w-xs mx-auto"
    >
      <div class="text-center border-b border-dashed border-black pb-2 mb-2">
        <h2 class="text-sm font-bold">EPICENTRO FERRETERO</h2>
        <p>Ticket #{{ venta.numero_ticket }}</p>
        <p>{{ formatearFecha(venta.fecha_venta, true) }}</p>
      </div>
      <div class="mb-2 space-y-0.5">
        <p>Cliente: {{ venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}</p>
        <p>Doc: {{ venta.clientes?.numero_documento || '222222222222' }}</p>
        <p>Pago: {{ metodoEtiqueta }}</p>
      </div>
      <div class="border-t border-b border-dashed border-black py-2 my-2 space-y-1">
        <div
          v-for="item in detalles"
          :key="`print-${item.id}`"
          class="flex justify-between gap-2"
        >
          <span>
            {{ formatearCantidad(item.cantidad) }} × {{ item.productos?.nombre || 'Producto' }}
          </span>
          <span class="tabular-nums">
            {{ formatearCOP(Number(item.cantidad) * Number(item.precio_final_negociado)) }}
          </span>
        </div>
      </div>
      <div class="space-y-1">
        <div class="flex justify-between">
          <span>Subtotal:</span>
          <span>{{ formatearCOP(venta.subtotal) }}</span>
        </div>
        <div class="flex justify-between">
          <span>IVA:</span>
          <span>{{ formatearCOP(venta.total_iva) }}</span>
        </div>
        <div class="flex justify-between font-bold text-sm border-t border-black pt-1">
          <span>TOTAL:</span>
          <span>{{ formatearCOP(venta.total_venta) }}</span>
        </div>
      </div>
      <p class="text-center mt-4">¡Gracias por su compra!</p>
    </div>
  </Teleport>
</template>

<style>
@media print {
  body > *:not(#pos-ticket-printable) {
    display: none !important;
  }
  #pos-ticket-printable {
    display: block !important;
  }
}
</style>
