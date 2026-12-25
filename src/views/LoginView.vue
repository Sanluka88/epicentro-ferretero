<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Wrench,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const mostrarPassword = ref(false)
const errorMensaje = ref('')
const touched = ref({ email: false, password: false })

const emailInvalido = computed(() => {
  if (!touched.value.email) return false
  return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())
})

const passwordInvalida = computed(() => {
  if (!touched.value.password) return false
  return password.value.length < 6
})

function mapearErrorAuth(error) {
  const msg = (error?.message || '').toLowerCase()

  if (msg.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.'
  }
  if (msg.includes('email not confirmed')) {
    return 'Tu cuenta aún no ha confirmado el correo electrónico.'
  }
  if (msg.includes('too many requests')) {
    return 'Demasiados intentos fallidos. Espera un momento antes de volver a intentar.'
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión a internet.'
  }
  return error?.message || 'Ocurrió un error al iniciar sesión. Inténtalo nuevamente.'
}

async function handleSubmit() {
  touched.value.email = true
  touched.value.password = true
  errorMensaje.value = ''

  const emailLimpio = email.value.trim()

  if (!emailLimpio || !password.value) {
    errorMensaje.value = 'Por favor, ingresa tu correo y contraseña.'
    return
  }

  if (emailInvalido.value) {
    errorMensaje.value = 'Ingresa un correo electrónico válido.'
    return
  }

  if (passwordInvalida.value) {
    errorMensaje.value = 'La contraseña debe tener al menos 6 caracteres.'
    return
  }

  try {
    await authStore.iniciarSesion(emailLimpio, password.value)
    const destinoPorDefecto = authStore.esAdmin ? '/' : '/pos'
    const destino = typeof route.query.redirect === 'string' ? route.query.redirect : destinoPorDefecto
    await router.push(destino)
  } catch (error) {
    errorMensaje.value = mapearErrorAuth(error)
  }
}
</script>

<template>
  <div class="min-h-screen bg-canvas text-main flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
    <!-- Patrón sutil empresarial -->
    <div
      class="pointer-events-none absolute inset-0 opacity-20"
      style="background-image: radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.25) 1px, transparent 0); background-size: 28px 28px;"
    />

    <div class="relative sm:mx-auto sm:w-full sm:max-w-md">
      <div class="flex flex-col items-center">
        <div class="h-14 w-14 rounded-2xl bg-brand text-brand-contrast flex items-center justify-center shadow-lg">
          <Wrench class="h-7 w-7" />
        </div>
        <h1 class="mt-4 text-center text-2xl font-bold tracking-tight text-main">
          Ferretería ERP
        </h1>
        <p class="mt-1 text-center text-sm text-muted">
          FerrePOS · Gestión Comercial y Punto de Venta
        </p>
      </div>

      <div class="mt-8 bg-surface rounded-2xl shadow-2xl border border-subtle px-6 py-8 sm:px-10">
        <div class="mb-6">
          <h2 class="text-lg font-semibold text-main">
            Iniciar sesión
          </h2>
          <p class="text-sm text-muted mt-0.5">
            Ingresa tus credenciales corporativas para acceder al sistema.
          </p>
        </div>

        <div
          v-if="errorMensaje"
          role="alert"
          class="mb-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <AlertCircle class="h-5 w-5 shrink-0 mt-0.5" />
          <span>{{ errorMensaje }}</span>
        </div>

        <form class="space-y-5" novalidate @submit.prevent="handleSubmit">
          <div>
            <label for="email" class="block text-sm font-medium text-main mb-1.5">
              Correo electrónico
            </label>
            <div class="relative">
              <Mail class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                id="email"
                v-model="email"
                type="email"
                autocomplete="email"
                placeholder="usuario@ferreteria.com"
                :disabled="authStore.loading"
                @blur="touched.email = true"
                class="block w-full rounded-xl border bg-elevated pl-10 pr-4 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:outline-none focus:ring-2"
                :class="
                  emailInvalido
                    ? 'border-danger focus:border-danger focus:ring-danger/20'
                    : 'border-subtle focus:border-brand focus:ring-brand/20'
                "
              />
            </div>
            <p v-if="emailInvalido" class="mt-1 text-xs text-danger">
              Introduce un formato de correo válido.
            </p>
          </div>

          <div>
            <label for="password" class="block text-sm font-medium text-main mb-1.5">
              Contraseña
            </label>
            <div class="relative">
              <Lock class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                id="password"
                v-model="password"
                :type="mostrarPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                :disabled="authStore.loading"
                @blur="touched.password = true"
                class="block w-full rounded-xl border bg-elevated pl-10 pr-11 py-2.5 text-sm text-main placeholder:text-muted transition focus:bg-surface focus:outline-none focus:ring-2"
                :class="
                  passwordInvalida
                    ? 'border-danger focus:border-danger focus:ring-danger/20'
                    : 'border-subtle focus:border-brand focus:ring-brand/20'
                "
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-main p-1 rounded-md focus:outline-none transition"
                :aria-label="mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="mostrarPassword = !mostrarPassword"
              >
                <EyeOff v-if="mostrarPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
            <p v-if="passwordInvalida" class="mt-1 text-xs text-danger">
              La contraseña debe tener al menos 6 caracteres.
            </p>
          </div>

          <button
            type="submit"
            :disabled="authStore.loading"
            class="w-full flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-contrast shadow-sm hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-surface disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <Loader2 v-if="authStore.loading" class="h-4 w-4 animate-spin" />
            <span>{{ authStore.loading ? 'Verificando acceso...' : 'Ingresar al sistema' }}</span>
          </button>
        </form>

        <div class="mt-6 pt-5 border-t border-subtle flex items-center justify-center gap-2 text-xs text-muted">
          <ShieldCheck class="h-4 w-4 text-success" />
          <span>Conexión cifrada · Control de acceso por roles</span>
        </div>
      </div>
    </div>
  </div>
</template>
