import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/authStore'
import MainLayout from '@/layouts/MainLayout.vue'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: {
      requiresAuth: false,
      guestOnly: true, // Indica que esta ruta solo puede ser accedida por usuarios no autenticados
      title: 'Iniciar Sesión',
    },
  },
  {
    path: '/',
    component: MainLayout,
    meta: {
      requiresAuth: true,
    },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: {
          requiresAuth: true,
          onlyAdmin: true,
          title: 'Inicio',
          subtitle: 'Resumen gerencial, liquidez y rendimiento',
        },
      },
      {
        path: 'pos',
        name: 'pos',
        component: () => import('@/views/PosView.vue'),
        meta: {
          requiresAuth: true,
          title: 'Punto de Venta',
          subtitle: 'Facturación rápida y caja',
        },
      },
      {
        path: 'inventario',
        name: 'inventario',
        component: () => import('@/views/InventoryView.vue'),
        meta: {
          requiresAuth: true,
          title: 'Inventario',
          subtitle: 'Catálogo de productos y existencias',
        },
      },
      {
        path: 'tesoreria',
        name: 'tesoreria',
        component: () => import('@/views/TreasuryView.vue'),
        meta: {
          requiresAuth: true,
          onlyAdmin: true,
          title: 'Tesorería',
          subtitle: 'Cuentas bancarias y movimientos',
        },
      },
      {
        path: 'proveedores',
        name: 'proveedores',
        component: () => import('@/views/SuppliersView.vue'),
        meta: {
          requiresAuth: true,
          onlyAdmin: true,
          title: 'Proveedores y Compras',
          subtitle: 'Gestión de abastecimiento y órdenes',
        },
      },
      {
        path: 'reportes',
        name: 'reportes',
        component: () => import('@/views/ReportsView.vue'),
        meta: {
          requiresAuth: true,
          onlyAdmin: true,
          title: 'Reportes',
          subtitle: 'Integración Siigo y análisis con IA',
        },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (!authStore.authReady) {
    await authStore.inicializarSesion()
  }

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const haySesion = Boolean(session?.user)

  if (haySesion) {
    authStore.user = session.user
    if (!authStore.perfil) {
      await authStore.cargarPerfil()
    }
  } else {
    authStore.user = null
    authStore.perfil = null
  }

  const requiereAuth = to.matched.some((record) => record.meta.requiresAuth)
  const soloInvitados = to.matched.some((record) => record.meta.guestOnly)
  const soloAdmin = to.matched.some((record) => record.meta.onlyAdmin)

  if (requiereAuth && !haySesion) {
    return {
      name: 'login',
      query: to.fullPath !== '/pos' ? { redirect: to.fullPath } : undefined, // Si el usuario intenta acceder a una ruta protegida y no está autenticado, se redirige al login, si intenta acceder a /pos, se redirige a /pos
    }
  }

  if (soloInvitados && haySesion) {
    return authStore.perfil?.rol === 'ADMIN' ? { name: 'dashboard' } : { name: 'pos' }
  }

  if (soloAdmin && authStore.perfil?.rol !== 'ADMIN') {
    return { name: 'pos' }
  }

  return true
})

export default router
