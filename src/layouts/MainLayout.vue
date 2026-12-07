<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  BarChart3,
  Landmark,
  LogOut,
  Menu,
  Moon,
  Package,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Truck,
  User,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'
import { useTheme } from '@/composables/useTheme'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { isDark, toggleTheme } = useTheme()

const drawerAbierto = ref(false)
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)

const menuItems = [
  {
    name: 'pos',
    to: '/pos',
    label: 'Punto de Venta',
    shortLabel: 'POS',
    icon: ShoppingCart,
    onlyAdmin: false,
  },
  {
    name: 'inventario',
    to: '/inventario',
    label: 'Inventario',
    shortLabel: 'Inventario',
    icon: Package,
    onlyAdmin: false,
  },
  {
    name: 'tesoreria',
    to: '/tesoreria',
    label: 'Tesorería',
    shortLabel: 'Tesorería',
    icon: Landmark,
    onlyAdmin: true,
  },
  {
    name: 'proveedores',
    to: '/proveedores',
    label: 'Proveedores y Compras',
    shortLabel: 'Compras',
    icon: Truck,
    onlyAdmin: true,
  },
  {
    name: 'reportes',
    to: '/reportes',
    label: 'Reportes (Siigo e IA)',
    shortLabel: 'Reportes',
    icon: BarChart3,
    onlyAdmin: true,
  },
]

const navItems = computed(() =>
  menuItems.filter((item) => !item.onlyAdmin || authStore.esAdmin)
)

const nombreUsuario = computed(
  () => authStore.perfil?.nombre || authStore.user?.email || 'Usuario'
)

const rolUsuario = computed(() => authStore.perfil?.rol || 'SIN ROL')

const tituloVista = computed(() => route.meta?.title || 'Panel Principal')
const subtituloVista = computed(() => route.meta?.subtitle || '')

function actualizarEstadoRed() {
  isOnline.value = navigator.onLine
}

onMounted(() => {
  window.addEventListener('online', actualizarEstadoRed)
  window.addEventListener('offline', actualizarEstadoRed)
})

onUnmounted(() => {
  window.removeEventListener('online', actualizarEstadoRed)
  window.removeEventListener('offline', actualizarEstadoRed)
})

watch(
  () => route.fullPath,
  () => {
    drawerAbierto.value = false
  }
)

async function handleLogout() {
  await authStore.cerrarSesion()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-main flex flex-col lg:flex-row">
    <!-- Sidebar Desktop -->
    <aside class="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface text-main border-r border-subtle">
      <div class="h-16 px-5 flex items-center gap-3 border-b border-subtle">
        <div class="h-9 w-9 rounded-xl bg-brand text-brand-contrast flex items-center justify-center shrink-0 shadow-xs">
          <Wrench class="h-5 w-5" />
        </div>
        <div class="min-w-0">
          <p class="text-sm font-bold tracking-tight text-main truncate">Ferretería ERP</p>
          <p class="text-[11px] text-muted truncate">FerrePOS Empresarial</p>
        </div>
      </div>

      <!-- Indicador de red -->
      <div class="px-4 pt-4">
        <div
          class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium border"
          :class="
            isOnline
              ? 'bg-success/10 text-success border-success/25'
              : 'bg-warning/15 text-warning border-warning/30'
          "
        >
          <span
            class="h-2 w-2 rounded-full shrink-0"
            :class="isOnline ? 'bg-success' : 'bg-warning animate-pulse'"
          />
          <Wifi v-if="isOnline" class="h-3.5 w-3.5 shrink-0" />
          <WifiOff v-else class="h-3.5 w-3.5 shrink-0" />
          <span>{{ isOnline ? 'En línea · Sincronizado' : 'Sin conexión · Modo Offline' }}</span>
        </div>
      </div>

      <!-- Navegación -->
      <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navegación principal">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          v-slot="{ isActive }"
          custom
        >
          <a
            :href="item.to"
            @click.prevent="router.push(item.to)"
            class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition"
            :class="
              isActive
                ? 'bg-brand text-brand-contrast shadow-sm'
                : 'text-muted hover:bg-elevated hover:text-main'
            "
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ item.label }}</span>
          </a>
        </RouterLink>
      </nav>

      <!-- Usuario y cierre de sesión -->
      <div class="p-4 border-t border-subtle space-y-3">
        <div class="flex items-center gap-3">
          <div class="h-9 w-9 rounded-full bg-elevated border border-subtle flex items-center justify-center text-muted shrink-0">
            <ShieldCheck v-if="authStore.esAdmin" class="h-4 w-4 text-brand" />
            <User v-else class="h-4 w-4 text-muted" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium text-main truncate">
              {{ nombreUsuario }}
            </p>
            <span
              class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase mt-0.5"
              :class="
                authStore.esAdmin
                  ? 'bg-brand-soft text-brand'
                  : 'bg-elevated text-muted border border-subtle'
              "
            >
              {{ rolUsuario }}
            </span>
          </div>
        </div>

        <button
          type="button"
          :disabled="authStore.loading"
          @click="handleLogout"
          class="w-full flex items-center justify-center gap-2 rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer disabled:opacity-50"
        >
          <LogOut class="h-3.5 w-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>

    <!-- Drawer Móvil -->
    <div v-if="drawerAbierto" class="fixed inset-0 z-50 lg:hidden">
      <div class="fixed inset-0 bg-black/60 backdrop-blur-xs" @click="drawerAbierto = false" />
      <aside class="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-surface text-main border-r border-subtle flex flex-col shadow-2xl">
        <div class="h-16 px-5 flex items-center justify-between border-b border-subtle">
          <div class="flex items-center gap-2.5">
            <div class="h-8 w-8 rounded-lg bg-brand text-brand-contrast flex items-center justify-center">
              <Wrench class="h-4 w-4" />
            </div>
            <span class="text-sm font-bold text-main">Ferretería ERP</span>
          </div>
          <button
            type="button"
            class="p-1.5 rounded-lg text-muted hover:text-main hover:bg-elevated transition"
            aria-label="Cerrar menú"
            @click="drawerAbierto = false"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="item.to"
            v-slot="{ isActive }"
            custom
          >
            <a
              :href="item.to"
              @click.prevent="router.push(item.to)"
              class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition"
              :class="
                isActive
                  ? 'bg-brand text-brand-contrast'
                  : 'text-muted hover:bg-elevated hover:text-main'
              "
            >
              <component :is="item.icon" class="h-4 w-4 shrink-0" />
              <span>{{ item.label }}</span>
            </a>
          </RouterLink>
        </nav>

        <div class="p-4 border-t border-subtle space-y-3">
          <div class="flex items-center gap-3">
            <div class="h-9 w-9 rounded-full bg-elevated border border-subtle flex items-center justify-center shrink-0">
              <ShieldCheck v-if="authStore.esAdmin" class="h-4 w-4 text-brand" />
              <User v-else class="h-4 w-4 text-muted" />
            </div>
            <div class="min-w-0">
              <p class="text-sm font-medium text-main truncate">{{ nombreUsuario }}</p>
              <p class="text-xs text-muted">{{ rolUsuario }}</p>
            </div>
          </div>

          <button
            type="button"
            @click="handleLogout"
            class="w-full flex items-center justify-center gap-2 rounded-xl border border-subtle bg-elevated px-3 py-2 text-xs font-medium text-main hover:border-accent-border hover:text-brand transition cursor-pointer"
          >
            <LogOut class="h-3.5 w-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </div>

    <!-- Contenido principal -->
    <div class="flex-1 lg:pl-64 flex flex-col min-h-screen pb-16 lg:pb-0">
      <header class="sticky top-0 z-30 h-16 bg-surface/90 backdrop-blur border-b border-subtle px-4 sm:px-6 flex items-center justify-between gap-4">
        <div class="flex items-center gap-3 min-w-0">
          <button
            type="button"
            class="lg:hidden p-2 -ml-2 rounded-xl text-muted hover:text-main hover:bg-elevated transition"
            aria-label="Abrir menú"
            @click="drawerAbierto = true"
          >
            <Menu class="h-5 w-5" />
          </button>

          <div class="min-w-0">
            <h1 class="text-base sm:text-lg font-semibold text-main truncate">
              {{ tituloVista }}
            </h1>
            <p v-if="subtituloVista" class="hidden sm:block text-xs text-muted truncate">
              {{ subtituloVista }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <!-- Indicador compacto móvil/header -->
          <div
            class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border"
            :class="
              isOnline
                ? 'bg-success/10 text-success border-success/25'
                : 'bg-warning/15 text-warning border-warning/30'
            "
          >
            <Wifi v-if="isOnline" class="h-3.5 w-3.5" />
            <WifiOff v-else class="h-3.5 w-3.5" />
            <span class="hidden sm:inline">{{ isOnline ? 'Online' : 'Offline' }}</span>
          </div>

          <!-- Toggle compacto Dark / Light Mode -->
          <button
            type="button"
            @click="toggleTheme"
            :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            :title="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-subtle bg-elevated text-main hover:border-accent-border hover:text-brand transition cursor-pointer"
          >
            <Sun v-if="isDark" class="h-4 w-4 text-brand" />
            <Moon v-else class="h-4 w-4" />
          </button>

          <!-- Info rápida de usuario en móvil/tablet -->
          <div class="lg:hidden flex items-center gap-2 rounded-full bg-elevated border border-subtle px-2.5 py-1 text-xs font-medium text-main">
            <span class="max-w-28 truncate">{{ nombreUsuario }}</span>
            <span
              class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
              :class="authStore.esAdmin ? 'bg-brand-soft text-brand' : 'bg-surface text-muted border border-subtle'"
            >
              {{ rolUsuario }}
            </span>
          </div>
        </div>
      </header>

      <main class="flex-1 p-4 sm:p-6">
        <RouterView />
      </main>
    </div>

    <!-- Barra inferior móvil -->
    <nav
      class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-subtle flex items-center justify-around h-16 px-1 shadow-lg"
      aria-label="Navegación móvil"
    >
      <RouterLink
        v-for="item in navItems"
        :key="item.name"
        :to="item.to"
        v-slot="{ isActive }"
        custom
      >
        <a
          :href="item.to"
          @click.prevent="router.push(item.to)"
          class="flex flex-col items-center justify-center gap-1 flex-1 py-1.5 rounded-lg text-[11px] font-medium transition"
          :class="isActive ? 'text-main' : 'text-muted hover:text-main'"
        >
          <span
            class="p-1.5 rounded-xl transition"
            :class="isActive ? 'bg-brand text-brand-contrast' : ''"
          >
            <component :is="item.icon" class="h-4 w-4" />
          </span>
          <span class="truncate max-w-16">{{ item.shortLabel }}</span>
        </a>
      </RouterLink>
    </nav>
  </div>
</template>
