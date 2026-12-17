<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  HandCoins,
  Minus,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-vue-next'
import AbonoModal from '@/components/pos/AbonoModal.vue'
import CheckoutModal from '@/components/pos/CheckoutModal.vue'
import PinAuthModal from '@/components/pos/PinAuthModal.vue'
import QuickClientModal from '@/components/pos/QuickClientModal.vue'
import TicketReceiptModal from '@/components/pos/TicketReceiptModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import KpiCard from '@/components/ui/KpiCard.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { useAuthStore } from '@/stores/authStore'
import {
  DOCUMENTO_CONSUMIDOR_FINAL,
  calcularPrecioPiso,
  useCartStore,
} from '@/stores/cartStore'
import { useInventoryStore } from '@/stores/inventoryStore'
import { useTreasuryStore } from '@/stores/treasuryStore'
import {
  formatearCOP,
  formatearCantidad,
  formatearFecha,
  formatearPorcentaje,
} from '@/utils/formatters'

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()
const cartStore = useCartStore()
const treasuryStore = useTreasuryStore()

// Navegación por pestañas
const pestanaActiva = ref('mostrador') // 'mostrador' | 'cartera'

// Pestaña 1: Catálogo y Carrito
const busquedaProducto = ref('')
const imagenesConError = ref(new Set())

// Modales
const modalNuevoCliente = ref(false)
const modalPinAdmin = ref(false)
const modalCheckout = ref(false)
const modalTicket = ref(false)
const ventaRecibo = ref(null)
const modalAbono = ref(false)
const ventaParaAbono = ref(null)

// Modal Anulación (Solo ADMIN)
const modalAnular = ref(false)
const ventaParaAnular = ref(null)
const motivoAnulacion = ref('')
const errorAnulacion = ref('')
const anulando = ref(false)

// Pestaña 2: Historial y Cartera
const soloCreditosPendientes = ref(false)
const busquedaHistorial = ref('')

// Feedback banner
const feedbackMensaje = ref('')
const feedbackTipo = ref('success') // 'success' | 'danger' | 'warning'
let feedbackTimer = null

function mostrarFeedback(mensaje, tipo = 'success') {
  feedbackMensaje.value = mensaje
  feedbackTipo.value = tipo
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
  feedbackTimer = setTimeout(() => {
    feedbackMensaje.value = ''
  }, 4500)
}

// ----------------------------------------------------------------------------
// Catálogo de productos (Pestaña 1)
// ----------------------------------------------------------------------------
const productosCatalogo = computed(() => {
  const termino = busquedaProducto.value.trim().toLowerCase()
  const activos = inventoryStore.productosActivos

  if (!termino) return activos

  return activos.filter((producto) => {
    const nombre = (producto.nombre || '').toLowerCase()
    const sku = (producto.sku || '').toLowerCase()
    const codigoSiigo = (producto.codigo_siigo || '').toLowerCase()
    return (
      nombre.includes(termino) ||
      sku.includes(termino) ||
      codigoSiigo.includes(termino)
    )
  })
})

function marcarImagenError(productoId) {
  const siguiente = new Set(imagenesConError.value)
  siguiente.add(productoId)
  imagenesConError.value = siguiente
}

function puedeMostrarFoto(producto) {
  return Boolean(producto.foto_url) && !imagenesConError.value.has(producto.id)
}

function cantidadEnCarrito(productoId) {
  return cartStore.items.find((i) => i.producto_id === productoId)?.cantidad ?? 0
}

function handleAgregarProducto(producto) {
  try {
    cartStore.agregarProducto(producto)
  } catch (err) {
    mostrarFeedback(err?.message || 'No se pudo agregar el producto.', 'warning')
  }
}

function handleBuscarEnter() {
  const termino = busquedaProducto.value.trim().toLowerCase()
  if (!termino) return

  const coincidenciaExacta = inventoryStore.productosActivos.find(
    (p) =>
      (p.sku || '').toLowerCase() === termino ||
      (p.codigo_siigo || '').toLowerCase() === termino
  )

  const objetivo =
    coincidenciaExacta ||
    (productosCatalogo.value.length === 1 ? productosCatalogo.value[0] : null)

  if (objetivo) {
    handleAgregarProducto(objetivo)
    busquedaProducto.value = ''
  }
}

// ----------------------------------------------------------------------------
// Negociación y Carrito
// ----------------------------------------------------------------------------
const clienteSelectId = computed({
  get: () => cartStore.clienteSeleccionado?.id || '',
  set: (nuevoId) => {
    const encontrado = cartStore.clientes.find((c) => c.id === nuevoId) || null
    cartStore.clienteSeleccionado = encontrado
  },
})

const esClienteConsumidorFinal = computed(
  () =>
    !cartStore.clienteSeleccionado ||
    cartStore.clienteSeleccionado.numero_documento === DOCUMENTO_CONSUMIDOR_FINAL
)

function calcularMargenItem(item) {
  const costo = Number(item.costo_compra) || 0
  const precioFinal = Number(item.precio_final) || 0
  if (costo <= 0) return 100
  return ((precioFinal - costo) / costo) * 100
}

function esItemBajoPiso(item) {
  const precioPiso = calcularPrecioPiso(item.costo_compra, item.margen_minimo)
  return Number(item.precio_final) < precioPiso
}

function incrementarCantidad(item) {
  try {
    cartStore.actualizarCantidad(item.producto_id, Number(item.cantidad) + 1)
  } catch (err) {
    mostrarFeedback(err?.message || 'Stock insuficiente.', 'warning')
  }
}

function decrementarCantidad(item) {
  const nueva = Number((Number(item.cantidad) - 1).toFixed(3))
  if (nueva <= 0) {
    cartStore.eliminarItem(item.producto_id)
    return
  }
  try {
    cartStore.actualizarCantidad(item.producto_id, nueva)
  } catch (err) {
    mostrarFeedback(err?.message || 'Cantidad inválida.', 'warning')
  }
}

function handleCantidadInput(item, event) {
  const valor = Number(event.target.value)
  try {
    cartStore.actualizarCantidad(item.producto_id, valor)
  } catch (err) {
    mostrarFeedback(err?.message || 'Cantidad fuera de rango.', 'warning')
    event.target.value = item.cantidad
  }
}

function handlePrecioInput(item, event) {
  const valor = Number(event.target.value)
  try {
    cartStore.actualizarPrecioNegociado(item.producto_id, valor)
  } catch (err) {
    mostrarFeedback(err?.message || 'Precio inválido.', 'warning')
    event.target.value = item.precio_final
  }
}

function restablecerPrecioBase(item) {
  cartStore.actualizarPrecioNegociado(item.producto_id, item.precio_base)
}

function iniciarCobro() {
  if (cartStore.items.length === 0) {
    mostrarFeedback('Agrega productos al carrito antes de cobrar.', 'warning')
    return
  }

  if (cartStore.requierePinAdmin) {
    modalPinAdmin.value = true
    return
  }

  modalCheckout.value = true
}

function handlePinAutorizado() {
  modalCheckout.value = true
}

function handleClienteCreado(cliente) {
  mostrarFeedback(`Cliente "${cliente.nombre_completo}" creado y seleccionado.`)
}

async function handleVentaCompletada(ventaCreada) {
  ventaRecibo.value = ventaCreada
  modalTicket.value = true
  mostrarFeedback(`Venta #${ventaCreada.numero_ticket} registrada con éxito.`)

  try {
    await cartStore.cargarHistorialYCartera()
  } catch {
    // Error manejado por store
  }
}

// ----------------------------------------------------------------------------
// Pestaña 2: Historial y Cartera de Fiados
// ----------------------------------------------------------------------------
function calcularTotalAbonado(venta) {
  return (venta.abonos_cartera ?? []).reduce(
    (sum, abono) => sum + (Number(abono.monto_abonado) || 0),
    0
  )
}

function calcularSaldoPendiente(venta) {
  if (venta.metodo_pago !== 'CREDITO_FIADO') return 0
  return Math.max((Number(venta.total_venta) || 0) - calcularTotalAbonado(venta), 0)
}

function obtenerEstadoVenta(venta) {
  if (venta.metodo_pago !== 'CREDITO_FIADO') {
    return { label: 'PAGADO', variant: 'success' }
  }
  const saldo = calcularSaldoPendiente(venta)
  if (saldo <= 0) {
    return { label: 'PAGADO', variant: 'success' }
  }
  return { label: 'SALDO PENDIENTE', variant: 'warning' }
}

function etiquetaMetodoPago(metodo) {
  if (metodo === 'EFECTIVO') return 'Efectivo'
  if (metodo === 'CONTADO_BANCO') return 'Contado Banco'
  if (metodo === 'CREDITO_FIADO') return 'Crédito / Fiado'
  return metodo || '—'
}

const totalCarteraPendiente = computed(() =>
  cartStore.ventasHistorial.reduce((sum, v) => sum + calcularSaldoPendiente(v), 0)
)

const cantidadFiadosPendientes = computed(
  () =>
    cartStore.ventasHistorial.filter(
      (v) => v.metodo_pago === 'CREDITO_FIADO' && calcularSaldoPendiente(v) > 0
    ).length
)

const ventasFiltradas = computed(() => {
  const termino = busquedaHistorial.value.trim().toLowerCase()

  return cartStore.ventasHistorial.filter((venta) => {
    if (soloCreditosPendientes.value) {
      if (venta.metodo_pago !== 'CREDITO_FIADO' || calcularSaldoPendiente(venta) <= 0) {
        return false
      }
    }

    if (!termino) return true

    const ticketStr = String(venta.numero_ticket || '').toLowerCase()
    const clienteNombre = (venta.clientes?.nombre_completo || '').toLowerCase()
    const clienteDoc = (venta.clientes?.numero_documento || '').toLowerCase()

    return (
      ticketStr.includes(termino) ||
      `#${ticketStr}`.includes(termino) ||
      clienteNombre.includes(termino) ||
      clienteDoc.includes(termino)
    )
  })
})

function abrirModalAbono(venta) {
  ventaParaAbono.value = venta
  modalAbono.value = true
}

function verReciboHistorial(venta) {
  ventaRecibo.value = venta
  modalTicket.value = true
}

function handleAbonoGuardado() {
  mostrarFeedback('Abono registrado y saldo actualizado correctamente.')
}

// Anulación de venta (Solo ADMIN)
const ventaAnularTieneAbonos = computed(
  () =>
    ventaParaAnular.value?.metodo_pago === 'CREDITO_FIADO' &&
    (ventaParaAnular.value?.abonos_cartera?.length ?? 0) > 0
)

function abrirModalAnular(venta) {
  if (!authStore.esAdmin) return
  ventaParaAnular.value = venta
  motivoAnulacion.value = ''
  errorAnulacion.value = ''
  modalAnular.value = true
}

function cerrarModalAnular() {
  if (anulando.value) return
  modalAnular.value = false
}

async function confirmarAnulacion() {
  errorAnulacion.value = ''
  if (!ventaParaAnular.value?.id) return

  if (ventaAnularTieneAbonos.value) {
    errorAnulacion.value =
      'No se puede anular una venta a crédito que ya tiene abonos registrados.'
    return
  }

  if (!motivoAnulacion.value.trim()) {
    errorAnulacion.value = 'Debes ingresar el motivo de anulación para auditoría.'
    return
  }

  anulando.value = true
  try {
    await cartStore.anularVenta({
      venta_id: ventaParaAnular.value.id,
      motivo: motivoAnulacion.value.trim(),
    })
    mostrarFeedback(
      `Ticket #${ventaParaAnular.value.numero_ticket} anulado y stock revertido.`
    )
    modalAnular.value = false
  } catch (err) {
    errorAnulacion.value = err?.message || 'No se pudo anular la venta.'
  } finally {
    anulando.value = false
  }
}

async function recargarDatos() {
  try {
    await Promise.all([
      inventoryStore.cargarProductos(),
      cartStore.cargarClientes(),
      cartStore.cargarHistorialYCartera(),
    ])
  } catch {
    // Error manejado por stores
  }
}

onMounted(async () => {
  await Promise.allSettled([
    inventoryStore.cargarProductos(),
    cartStore.cargarClientes(),
    cartStore.cargarHistorialYCartera(),
    treasuryStore.cuentas.length === 0 ? treasuryStore.cargarCuentas() : Promise.resolve(),
  ])
})

onUnmounted(() => {
  if (feedbackTimer) {
    clearTimeout(feedbackTimer)
  }
})
</script>

<template>
  <div class="space-y-5">
    <!-- Cabecera superior con pestañas principales -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div
        role="tablist"
        aria-label="Secciones de Punto de Venta"
        class="inline-flex rounded-2xl border border-subtle bg-surface p-1 gap-1 self-start"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="pestanaActiva === 'mostrador'"
          @click="pestanaActiva = 'mostrador'"
          class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
          :class="
            pestanaActiva === 'mostrador'
              ? 'bg-gold-metallic text-slate-950 shadow-xs'
              : 'text-muted hover:text-main hover:bg-elevated'
          "
        >
          <ShoppingCart class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Facturación / Mostrador</span>
          <span
            v-if="cartStore.items.length > 0"
            class="tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold"
            :class="
              pestanaActiva === 'mostrador'
                ? 'bg-slate-950/15 text-slate-950'
                : 'bg-brand-soft text-brand'
            "
          >
            {{ cartStore.items.length }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="pestanaActiva === 'cartera'"
          @click="pestanaActiva = 'cartera'"
          class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
          :class="
            pestanaActiva === 'cartera'
              ? 'bg-gold-metallic text-slate-950 shadow-xs'
              : 'text-muted hover:text-main hover:bg-elevated'
          "
        >
          <ClipboardList class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Historial y Cartera de Fiados</span>
          <span
            v-if="cantidadFiadosPendientes > 0"
            class="tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold"
            :class="
              pestanaActiva === 'cartera'
                ? 'bg-slate-950/15 text-slate-950'
                : 'bg-warning/15 text-warning'
            "
          >
            {{ cantidadFiadosPendientes }}
          </span>
        </button>
      </div>

      <div class="flex items-center gap-2">
        <BaseButton
          variant="secondary"
          size="sm"
          :loading="inventoryStore.loading || cartStore.loading"
          @click="recargarDatos"
        >
          <RefreshCw class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Sincronizar</span>
        </BaseButton>
      </div>
    </div>

    <!-- Banner de feedback -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="feedbackMensaje"
        role="status"
        class="flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm"
        :class="
          feedbackTipo === 'danger'
            ? 'border-danger/30 bg-danger/10 text-danger'
            : feedbackTipo === 'warning'
              ? 'border-warning/30 bg-warning/10 text-warning'
              : 'border-success/30 bg-success/10 text-success'
        "
      >
        <AlertTriangle v-if="feedbackTipo === 'warning'" class="h-4 w-4 shrink-0" aria-hidden="true" />
        <AlertCircle v-else-if="feedbackTipo === 'danger'" class="h-4 w-4 shrink-0" aria-hidden="true" />
        <CheckCircle2 v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span class="flex-1">{{ feedbackMensaje }}</span>
        <button
          type="button"
          class="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
          aria-label="Cerrar notificación"
          @click="feedbackMensaje = ''"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </Transition>

    <!-- Error global del store -->
    <div
      v-if="cartStore.error || inventoryStore.error"
      role="alert"
      class="flex items-start gap-2.5 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{{ cartStore.error || inventoryStore.error }}</span>
    </div>

    <!-- ==================================================================== -->
    <!-- PESTAÑA 1: FACTURACIÓN / MOSTRADOR (60% Catálogo / 40% Carrito)      -->
    <!-- ==================================================================== -->
    <div
      v-if="pestanaActiva === 'mostrador'"
      class="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start"
    >
      <!-- Columna Izquierda (60%): Buscador y Catálogo -->
      <section class="space-y-4">
        <!-- Buscador instantáneo -->
        <div class="rounded-2xl bg-surface border border-subtle p-3.5 sm:p-4">
          <label for="pos-busqueda-producto" class="sr-only">
            Buscar producto por nombre, SKU o código de barras
          </label>
          <div class="relative">
            <Search
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              id="pos-busqueda-producto"
              v-model="busquedaProducto"
              type="search"
              placeholder="Buscar por nombre, SKU o código Siigo / barras (Enter para agregar exacto)..."
              class="block w-full rounded-xl border border-subtle bg-elevated pl-10 pr-10 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              @keydown.enter.prevent="handleBuscarEnter"
            />
            <button
              v-if="busquedaProducto"
              type="button"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:text-main cursor-pointer"
              aria-label="Limpiar búsqueda"
              @click="busquedaProducto = ''"
            >
              <X class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div class="mt-2 flex items-center justify-between text-xs text-muted">
            <span>
              Mostrando <strong class="tabular-nums text-main">{{ productosCatalogo.length }}</strong>
              producto{{ productosCatalogo.length === 1 ? '' : 's' }} activo{{ productosCatalogo.length === 1 ? '' : 's' }}
            </span>
            <span>Toca una tarjeta para agregar al carrito</span>
          </div>
        </div>

        <!-- Estado de carga o vacío -->
        <div
          v-if="inventoryStore.loading && inventoryStore.productos.length === 0"
          class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
        >
          <div v-for="n in 6" :key="n" class="h-36 rounded-2xl bg-surface border border-subtle animate-pulse" />
        </div>

        <div
          v-else-if="productosCatalogo.length === 0"
          class="rounded-2xl bg-surface border border-subtle px-6 py-12 text-center"
        >
          <Package class="mx-auto h-10 w-10 text-muted/60" aria-hidden="true" />
          <p class="mt-3 text-sm font-semibold text-main">
            No se encontraron productos
          </p>
          <p class="mt-1 text-xs text-muted">
            Intenta con otro nombre, SKU o limpia el filtro de búsqueda.
          </p>
        </div>

        <!-- Grid de tarjetas de productos -->
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          <button
            v-for="producto in productosCatalogo"
            :key="producto.id"
            type="button"
            :disabled="Number(producto.stock_actual) <= 0"
            @click="handleAgregarProducto(producto)"
            class="group relative flex flex-col justify-between text-left rounded-2xl bg-surface border p-3.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            :class="
              cantidadEnCarrito(producto.id) > 0
                ? 'border-brand ring-1 ring-brand/25 shadow-sm'
                : 'border-subtle hover:border-accent-border hover:bg-elevated/40'
            "
          >
            <!-- Badge cantidad en carrito -->
            <span
              v-if="cantidadEnCarrito(producto.id) > 0"
              class="tabular-nums absolute -top-2 -right-2 rounded-full bg-gold-metallic text-slate-950 px-2 py-0.5 text-[11px] font-extrabold shadow-sm"
            >
              {{ formatearCantidad(cantidadEnCarrito(producto.id)) }} en carrito
            </span>

            <div class="flex items-start gap-3">
              <div class="h-12 w-12 rounded-xl border border-subtle bg-elevated overflow-hidden flex items-center justify-center shrink-0">
                <img
                  v-if="puedeMostrarFoto(producto)"
                  :src="producto.foto_url"
                  :alt="producto.nombre"
                  class="h-full w-full object-cover"
                  loading="lazy"
                  @error="marcarImagenError(producto.id)"
                />
                <Package v-else class="h-5 w-5 text-muted" aria-hidden="true" />
              </div>

              <div class="min-w-0 flex-1">
                <p class="text-[11px] font-semibold uppercase tracking-wider text-muted tabular-nums truncate">
                  {{ producto.sku }}
                </p>
                <h3 class="text-sm font-semibold text-main line-clamp-2 leading-snug group-hover:text-brand transition-colors">
                  {{ producto.nombre }}
                </h3>
              </div>
            </div>

            <div class="mt-3 pt-2.5 border-t border-subtle/70 flex items-end justify-between gap-2">
              <div>
                <p class="tabular-nums text-base font-extrabold text-brand">
                  {{ formatearCOP(producto.precio_venta_base) }}
                </p>
                <p class="text-[10px] text-muted tabular-nums">
                  {{ Number(producto.porcentaje_iva) > 0 ? `+ IVA ${producto.porcentaje_iva}%` : 'Exento IVA' }}
                </p>
              </div>

              <StatusBadge
                :variant="
                  Number(producto.stock_actual) <= 0
                    ? 'danger'
                    : Number(producto.stock_actual) <= Number(producto.stock_minimo)
                      ? 'warning'
                      : 'success'
                "
                :label="
                  Number(producto.stock_actual) <= 0
                    ? 'Agotado'
                    : formatearCantidad(producto.stock_actual, producto.unidad_medida)
                "
              />
            </div>
          </button>
        </div>
      </section>

      <!-- Columna Derecha (40%): Panel fijo de Carrito y Negociación -->
      <aside class="lg:sticky lg:top-20 rounded-2xl bg-surface border border-subtle shadow-sm flex flex-col overflow-hidden">
        <!-- Header del carrito -->
        <div class="px-4 py-3.5 border-b border-subtle flex items-center justify-between gap-3 bg-elevated/40">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="h-8 w-8 rounded-xl bg-brand-soft text-brand border border-accent-border flex items-center justify-center shrink-0">
              <ShoppingCart class="h-4 w-4" aria-hidden="true" />
            </div>
            <div class="min-w-0">
              <h2 class="text-sm font-bold text-main">Carrito y Negociación</h2>
              <p class="text-[11px] text-muted tabular-nums">
                {{ cartStore.items.length }} ítem{{ cartStore.items.length === 1 ? '' : 's' }} en ticket
              </p>
            </div>
          </div>

          <button
            v-if="cartStore.items.length > 0"
            type="button"
            class="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer"
            @click="cartStore.vaciarCarrito()"
          >
            <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vaciar</span>
          </button>
        </div>

        <!-- Lista de ítems del carrito -->
        <div
          v-if="cartStore.items.length === 0"
          class="px-5 py-10 text-center space-y-2"
        >
          <ShoppingCart class="mx-auto h-9 w-9 text-muted/50" aria-hidden="true" />
          <p class="text-sm font-medium text-main">Tu carrito está vacío</p>
          <p class="text-xs text-muted">
            Selecciona productos del catálogo para comenzar a facturar o negociar precios en vivo.
          </p>
        </div>

        <ul v-else class="divide-y divide-subtle max-h-[46vh] overflow-y-auto">
          <li
            v-for="item in cartStore.items"
            :key="item.producto_id"
            class="p-3.5 space-y-2.5 transition-colors"
            :class="esItemBajoPiso(item) ? 'bg-warning/5' : ''"
          >
            <!-- Título + eliminar -->
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-main leading-snug">
                  {{ item.nombre }}
                </p>
                <p class="text-[11px] text-muted tabular-nums">
                  SKU {{ item.sku }} • Disp: {{ formatearCantidad(item.stock_disponible, item.unidad_medida) }}
                </p>
              </div>
              <button
                type="button"
                class="rounded-lg p-1 text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer shrink-0"
                aria-label="Eliminar producto del carrito"
                @click="cartStore.eliminarItem(item.producto_id)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <!-- Controles de cantidad y precio negociado -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <!-- Cantidad (step 0.001) -->
              <div>
                <span class="block text-[11px] font-medium text-muted mb-1">
                  Cantidad ({{ item.unidad_medida }})
                </span>
                <div class="flex items-center rounded-xl border border-subtle bg-elevated overflow-hidden">
                  <button
                    type="button"
                    class="px-2.5 py-1.5 text-muted hover:text-main hover:bg-surface transition cursor-pointer"
                    aria-label="Disminuir cantidad"
                    @click="decrementarCantidad(item)"
                  >
                    <Minus class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <input
                    :value="item.cantidad"
                    type="number"
                    step="0.001"
                    min="0.001"
                    :max="item.stock_disponible"
                    class="tabular-nums w-full bg-transparent text-center text-xs sm:text-sm font-semibold text-main py-1.5 focus:outline-none"
                    @change="handleCantidadInput(item, $event)"
                  />
                  <button
                    type="button"
                    class="px-2.5 py-1.5 text-muted hover:text-main hover:bg-surface transition cursor-pointer"
                    aria-label="Aumentar cantidad"
                    @click="incrementarCantidad(item)"
                  >
                    <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <!-- Precio unitario negociado (regateo en vivo) -->
              <div>
                <div class="flex items-center justify-between gap-1 mb-1">
                  <span class="text-[11px] font-medium text-muted">
                    Precio negociado
                  </span>
                  <button
                    v-if="Number(item.precio_final) !== Number(item.precio_base)"
                    type="button"
                    class="text-[10px] font-semibold text-brand hover:underline cursor-pointer"
                    @click="restablecerPrecioBase(item)"
                  >
                    Base {{ formatearCOP(item.precio_base) }}
                  </button>
                </div>
                <input
                  :value="item.precio_final"
                  type="number"
                  min="0"
                  step="100"
                  class="tabular-nums block w-full rounded-xl border px-2.5 py-1.5 text-right text-xs sm:text-sm font-semibold text-main bg-elevated transition focus:bg-surface focus:outline-none focus:ring-2"
                  :class="
                    esItemBajoPiso(item)
                      ? 'border-warning focus:border-warning focus:ring-warning/20'
                      : 'border-subtle focus:border-brand focus:ring-brand/20'
                  "
                  @change="handlePrecioInput(item, $event)"
                />
              </div>
            </div>

            <!-- Badges de margen y subtotal línea -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  :variant="
                    calcularMargenItem(item) < 0
                      ? 'danger'
                      : esItemBajoPiso(item)
                        ? 'warning'
                        : 'success'
                  "
                  :label="`Margen ${formatearPorcentaje(calcularMargenItem(item))}`"
                />
                <span
                  v-if="esItemBajoPiso(item)"
                  class="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning"
                >
                  <AlertTriangle class="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Bajo piso (PIN)</span>
                </span>
              </div>

              <span class="tabular-nums text-sm font-bold text-main">
                {{ formatearCOP(Number(item.precio_final) * Number(item.cantidad)) }}
              </span>
            </div>
          </li>
        </ul>

        <!-- Footer del carrito: Cliente + Resumen + Cobrar -->
        <div class="border-t border-subtle bg-elevated/40 p-4 space-y-4">
          <!-- Selector de Cliente -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <label for="pos-select-cliente" class="text-xs font-semibold uppercase tracking-wider text-muted">
                Cliente
              </label>
              <button
                type="button"
                class="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer"
                @click="modalNuevoCliente = true"
              >
                <UserPlus class="h-3.5 w-3.5" aria-hidden="true" />
                <span>+ Nuevo</span>
              </button>
            </div>

            <select
              id="pos-select-cliente"
              v-model="clienteSelectId"
              class="block w-full rounded-xl border border-subtle bg-surface px-3 py-2 text-xs sm:text-sm text-main transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              <option
                v-for="cliente in cartStore.clientes"
                :key="cliente.id"
                :value="cliente.id"
              >
                {{ cliente.nombre_completo }} ({{ cliente.numero_documento }})
              </option>
            </select>

            <p
              v-if="!esClienteConsumidorFinal && cartStore.clienteSeleccionado"
              class="mt-1 text-[11px] text-muted tabular-nums flex items-center justify-between"
            >
              <span>Tel: {{ cartStore.clienteSeleccionado.telefono || 'Sin teléfono' }}</span>
              <span>Cupo crédito: <strong class="text-main">{{ formatearCOP(cartStore.clienteSeleccionado.cupo_credito) }}</strong></span>
            </p>
          </div>

          <!-- Resumen Financiero -->
          <dl class="space-y-1.5 text-xs sm:text-sm pt-2 border-t border-subtle">
            <div class="flex items-center justify-between text-muted">
              <dt>Subtotal bruto</dt>
              <dd class="tabular-nums font-medium text-main">
                {{ formatearCOP(cartStore.subtotalBruto) }}
              </dd>
            </div>
            <div class="flex items-center justify-between text-muted">
              <dt>IVA estimado</dt>
              <dd class="tabular-nums font-medium text-main">
                {{ formatearCOP(cartStore.totalIvaEstimado) }}
              </dd>
            </div>
            <div
              v-if="cartStore.dineroCedidoTotal > 0"
              class="flex items-center justify-between text-warning"
            >
              <dt class="font-medium">Dinero cedido (regateo)</dt>
              <dd class="tabular-nums font-semibold">
                -{{ formatearCOP(cartStore.dineroCedidoTotal) }}
              </dd>
            </div>
            <div class="flex items-baseline justify-between pt-2 border-t border-subtle">
              <dt class="text-sm font-bold text-main">Total a Pagar</dt>
              <dd class="tabular-nums text-2xl font-extrabold text-brand">
                {{ formatearCOP(cartStore.totalAPagar) }}
              </dd>
            </div>
          </dl>

          <!-- Alerta previa si requiere PIN -->
          <div
            v-if="cartStore.requierePinAdmin"
            class="flex items-center gap-2 rounded-xl border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-warning"
          >
            <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {{ cartStore.itemsBajoPrecioPiso.length }} ítem(s) bajo precio piso. Se solicitará PIN Admin al cobrar.
            </span>
          </div>

          <!-- Botón principal Cobrar Venta -->
          <BaseButton
            variant="primary"
            size="lg"
            block
            :disabled="cartStore.items.length === 0 || cartStore.loading"
            @click="iniciarCobro"
          >
            <Receipt class="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Cobrar Venta</span>
          </BaseButton>
        </div>
      </aside>
    </div>

    <!-- ==================================================================== -->
    <!-- PESTAÑA 2: HISTORIAL Y CARTERA DE FIADOS                             -->
    <!-- ==================================================================== -->
    <section v-else class="space-y-5">
      <!-- KPIs de Cartera e Historial -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Cartera Pendiente por Cobrar"
          :value="formatearCOP(totalCarteraPendiente)"
          subtitle="Saldo vigente en créditos mostrados"
          :icon="Wallet"
          :variant="totalCarteraPendiente > 0 ? 'warning' : 'success'"
        />
        <KpiCard
          title="Créditos con Saldo"
          :value="cantidadFiadosPendientes"
          subtitle="Tickets de fiado pendientes de pago"
          :icon="HandCoins"
          variant="brand"
        />
        <KpiCard
          title="Ventas en Historial"
          :value="cartStore.ventasHistorial.length"
          subtitle="Últimas 100 transacciones registradas"
          :icon="Receipt"
          variant="default"
        />
      </div>

      <!-- Barra de filtros y tabla -->
      <div class="rounded-2xl bg-surface border border-subtle overflow-hidden">
        <div class="p-4 sm:p-5 border-b border-subtle flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div class="relative flex-1 max-w-md">
            <Search
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              v-model="busquedaHistorial"
              type="search"
              placeholder="Buscar por N° Ticket, nombre o documento de cliente..."
              class="block w-full rounded-xl border border-subtle bg-elevated pl-10 pr-4 py-2 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <label class="inline-flex items-center gap-2.5 text-sm font-medium text-main cursor-pointer select-none">
            <input
              v-model="soloCreditosPendientes"
              type="checkbox"
              class="h-4 w-4 rounded border-subtle text-brand focus:ring-brand/40 cursor-pointer"
            />
            <span>Solo Créditos con Saldo Pendiente</span>
          </label>
        </div>

        <!-- Skeleton / Vacío -->
        <div
          v-if="cartStore.loading && cartStore.ventasHistorial.length === 0"
          class="p-6 space-y-3"
        >
          <div v-for="n in 4" :key="n" class="h-12 rounded-xl bg-elevated animate-pulse" />
        </div>

        <div
          v-else-if="ventasFiltradas.length === 0"
          class="px-6 py-12 text-center"
        >
          <ClipboardList class="mx-auto h-10 w-10 text-muted/50" aria-hidden="true" />
          <p class="mt-3 text-sm font-semibold text-main">
            No hay ventas que coincidan con el filtro
          </p>
          <p class="mt-1 text-xs text-muted">
            {{
              soloCreditosPendientes
                ? 'Todos los créditos en historial se encuentran al día.'
                : 'Las ventas registradas en el mostrador aparecerán aquí.'
            }}
          </p>
        </div>

        <template v-else>
          <!-- Tabla Desktop -->
          <div class="hidden lg:block overflow-x-auto">
            <table class="min-w-full divide-y divide-subtle text-sm">
              <thead class="bg-elevated/60 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" class="px-4 py-3 text-left">N° Ticket</th>
                  <th scope="col" class="px-4 py-3 text-left">Fecha</th>
                  <th scope="col" class="px-4 py-3 text-left">Cliente</th>
                  <th scope="col" class="px-4 py-3 text-left">Método de Pago</th>
                  <th scope="col" class="px-4 py-3 text-right">Total</th>
                  <th scope="col" class="px-4 py-3 text-right">Abonado</th>
                  <th scope="col" class="px-4 py-3 text-right">Saldo Pendiente</th>
                  <th scope="col" class="px-4 py-3 text-left">Estado</th>
                  <th scope="col" class="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-subtle">
                <tr
                  v-for="venta in ventasFiltradas"
                  :key="venta.id"
                  class="hover:bg-elevated/40 transition-colors"
                >
                  <td class="px-4 py-3.5 whitespace-nowrap font-bold text-brand tabular-nums">
                    #{{ venta.numero_ticket }}
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap text-xs text-muted tabular-nums">
                    {{ formatearFecha(venta.fecha_venta, true) }}
                  </td>
                  <td class="px-4 py-3.5 max-w-[200px]">
                    <p class="font-medium text-main truncate">
                      {{ venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}
                    </p>
                    <p class="text-[11px] text-muted tabular-nums">
                      {{ venta.clientes?.numero_documento || '222222222222' }}
                    </p>
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap text-xs">
                    <span class="font-medium text-main">
                      {{ etiquetaMetodoPago(venta.metodo_pago) }}
                    </span>
                    <span
                      v-if="venta.cuentas_bancarias?.nombre"
                      class="block text-[11px] text-muted"
                    >
                      {{ venta.cuentas_bancarias.nombre }}
                    </span>
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap text-right font-semibold text-main tabular-nums">
                    {{ formatearCOP(venta.total_venta) }}
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap text-right font-medium text-success tabular-nums">
                    {{
                      venta.metodo_pago === 'CREDITO_FIADO'
                        ? formatearCOP(calcularTotalAbonado(venta))
                        : formatearCOP(venta.total_venta)
                    }}
                  </td>
                  <td
                    class="px-4 py-3.5 whitespace-nowrap text-right font-bold tabular-nums"
                    :class="calcularSaldoPendiente(venta) > 0 ? 'text-warning' : 'text-muted'"
                  >
                    {{ formatearCOP(calcularSaldoPendiente(venta)) }}
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap">
                    <StatusBadge
                      :variant="obtenerEstadoVenta(venta).variant"
                      :label="obtenerEstadoVenta(venta).label"
                    />
                  </td>
                  <td class="px-4 py-3.5 whitespace-nowrap text-right">
                    <div class="inline-flex items-center justify-end gap-1.5">
                      <BaseButton
                        v-if="venta.metodo_pago === 'CREDITO_FIADO' && calcularSaldoPendiente(venta) > 0"
                        variant="primary"
                        size="sm"
                        @click="abrirModalAbono(venta)"
                      >
                        <HandCoins class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Registrar Abono</span>
                      </BaseButton>

                      <BaseButton
                        variant="secondary"
                        size="sm"
                        @click="verReciboHistorial(venta)"
                      >
                        <Receipt class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Ticket</span>
                      </BaseButton>

                      <BaseButton
                        v-if="authStore.esAdmin"
                        variant="danger"
                        size="sm"
                        @click="abrirModalAnular(venta)"
                      >
                        <Ban class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Anular</span>
                      </BaseButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Tarjetas Móvil / Tablet -->
          <div class="lg:hidden divide-y divide-subtle">
            <article
              v-for="venta in ventasFiltradas"
              :key="`card-${venta.id}`"
              class="p-4 space-y-3"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="tabular-nums text-sm font-bold text-brand">
                      #{{ venta.numero_ticket }}
                    </span>
                    <StatusBadge
                      :variant="obtenerEstadoVenta(venta).variant"
                      :label="obtenerEstadoVenta(venta).label"
                    />
                  </div>
                  <p class="mt-1 text-sm font-semibold text-main">
                    {{ venta.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}
                  </p>
                  <p class="text-xs text-muted tabular-nums">
                    {{ formatearFecha(venta.fecha_venta, true) }} •
                    {{ etiquetaMetodoPago(venta.metodo_pago) }}
                  </p>
                </div>

                <div class="text-right tabular-nums">
                  <p class="text-base font-bold text-main">
                    {{ formatearCOP(venta.total_venta) }}
                  </p>
                  <p
                    v-if="calcularSaldoPendiente(venta) > 0"
                    class="text-xs font-semibold text-warning"
                  >
                    Saldo: {{ formatearCOP(calcularSaldoPendiente(venta)) }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-subtle/70">
                <div class="text-xs text-muted tabular-nums">
                  Abonado:
                  <strong class="text-success">
                    {{
                      venta.metodo_pago === 'CREDITO_FIADO'
                        ? formatearCOP(calcularTotalAbonado(venta))
                        : formatearCOP(venta.total_venta)
                    }}
                  </strong>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <BaseButton
                    v-if="venta.metodo_pago === 'CREDITO_FIADO' && calcularSaldoPendiente(venta) > 0"
                    variant="primary"
                    size="sm"
                    @click="abrirModalAbono(venta)"
                  >
                    <HandCoins class="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Registrar Abono</span>
                  </BaseButton>

                  <BaseButton
                    variant="secondary"
                    size="sm"
                    @click="verReciboHistorial(venta)"
                  >
                    Ticket
                  </BaseButton>

                  <BaseButton
                    v-if="authStore.esAdmin"
                    variant="danger"
                    size="sm"
                    @click="abrirModalAnular(venta)"
                  >
                    Anular
                  </BaseButton>
                </div>
              </div>
            </article>
          </div>
        </template>
      </div>
    </section>

    <!-- ==================================================================== -->
    <!-- MODALES DEL MÓDULO POS                                               -->
    <!-- ==================================================================== -->
    <QuickClientModal
      v-model="modalNuevoCliente"
      @created="handleClienteCreado"
    />

    <PinAuthModal
      v-model="modalPinAdmin"
      @authorized="handlePinAutorizado"
    />

    <CheckoutModal
      v-model="modalCheckout"
      @completed="handleVentaCompletada"
    />

    <TicketReceiptModal
      v-model="modalTicket"
      :venta="ventaRecibo"
    />

    <AbonoModal
      v-model="modalAbono"
      :venta="ventaParaAbono"
      @saved="handleAbonoGuardado"
    />

    <!-- Modal Confirmación de Anulación (Solo ADMIN) -->
    <BaseModal
      :model-value="modalAnular"
      title="Anular Venta"
      subtitle="Esta acción elimina la venta, devuelve el stock al inventario y revierte el ingreso en tesorería."
      max-width="md"
      :close-on-backdrop="!anulando"
      @update:model-value="modalAnular = $event"
    >
      <div v-if="ventaParaAnular" class="space-y-4">
        <div class="rounded-xl border border-subtle bg-elevated/60 p-3.5 text-sm space-y-1">
          <p class="font-semibold text-main tabular-nums">
            Ticket #{{ ventaParaAnular.numero_ticket }} — {{ formatearCOP(ventaParaAnular.total_venta) }}
          </p>
          <p class="text-xs text-muted">
            Cliente: {{ ventaParaAnular.clientes?.nombre_completo || 'CONSUMIDOR FINAL' }}
          </p>
        </div>

        <div
          v-if="ventaAnularTieneAbonos"
          role="alert"
          class="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger"
        >
          <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Esta venta a crédito ya tiene abonos registrados y no puede anularse desde el POS.
          </span>
        </div>

        <div
          v-if="errorAnulacion"
          role="alert"
          class="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{{ errorAnulacion }}</span>
        </div>

        <div>
          <label for="motivo-anulacion" class="block text-sm font-medium text-main mb-1.5">
            Motivo de anulación <span class="text-danger">*</span>
          </label>
          <textarea
            id="motivo-anulacion"
            v-model="motivoAnulacion"
            rows="3"
            placeholder="Ej: Error en cantidades digitadas o devolución total en mostrador..."
            :disabled="anulando || ventaAnularTieneAbonos"
            class="block w-full rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 resize-none"
          />
        </div>
      </div>

      <template #footer>
        <BaseButton variant="secondary" :disabled="anulando" @click="cerrarModalAnular">
          Cancelar
        </BaseButton>
        <BaseButton
          variant="danger"
          :loading="anulando"
          :disabled="anulando || ventaAnularTieneAbonos || !motivoAnulacion.trim()"
          @click="confirmarAnulacion"
        >
          <Ban class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Confirmar Anulación</span>
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
