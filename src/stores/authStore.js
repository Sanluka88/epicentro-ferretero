import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const perfil = ref(null)
  const loading = ref(false)
  const authReady = ref(false)

  let initPromise = null
  let authListenerRegistered = false

  const esAdmin = computed(() => perfil.value?.rol === 'ADMIN')
  const estaAutenticado = computed(() => Boolean(user.value))

  async function cargarPerfil() {
    if (!user.value) {
      const {
        data: { session },
      } = await supabase.auth.getSession() // Retorna la sesión actual en LocalStorage y SessionStorage
      user.value = session?.user ?? null // Si existe la sesión, se guarda el usuario en user.value, si no, se guarda null
    }

    if (!user.value) {
      perfil.value = null
      return null
    }

    const { data, error } = await supabase
      .from('perfiles_usuarios')
      .select('id, nombre, rol')
      .eq('id', user.value.id)
      .single()

    if (error) {
      console.error('[AuthStore] Error al cargar perfil de usuario:', error.message)
      perfil.value = null
      return null
    }

    perfil.value = data
    return data
  }

  async function inicializarSesion() {
    if (authReady.value) return
    if (initPromise) return initPromise

    initPromise = (async () => {
      loading.value = true
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession()

        if (error) {
          console.error('[AuthStore] Error al obtener sesión:', error.message)
        }

        user.value = session?.user ?? null

        if (user.value) {
          await cargarPerfil()
        } else {
          perfil.value = null
        }

        if (!authListenerRegistered) {
          authListenerRegistered = true
          supabase.auth.onAuthStateChange(async (_event, sessionActual) => {
            const nuevoUsuario = sessionActual?.user ?? null
            const cambioUsuario = nuevoUsuario?.id !== user.value?.id
            user.value = nuevoUsuario

            if (!nuevoUsuario) {
              perfil.value = null
            } else if (cambioUsuario || !perfil.value) {
              await cargarPerfil()
            }
          })
        }

        authReady.value = true
      } finally {
        loading.value = false
        initPromise = null
      }
    })()

    return initPromise
  }

  async function iniciarSesion(email, password) {
    loading.value = true
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        throw error
      }

      user.value = data.user
      await cargarPerfil()
      authReady.value = true

      return data
    } finally {
      loading.value = false
    }
  }

  async function cerrarSesion() {
    loading.value = true
    try {
      const { error } = await supabase.auth.signOut()
      if (error) {
        throw error
      }
      user.value = null
      perfil.value = null
    } finally {
      loading.value = false
    }
  }

  return {
    user,
    perfil,
    loading,
    authReady,
    esAdmin,
    estaAutenticado,
    cargarPerfil,
    inicializarSesion,
    iniciarSesion,
    cerrarSesion,
  }
})
