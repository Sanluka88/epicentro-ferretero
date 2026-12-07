import { computed, ref } from 'vue'

const STORAGE_KEY = 'ferrepos-theme'
const THEME_COLORS = {
  dark: '#0b0f17',
  light: '#f8fafc',
}

const theme = ref('dark')
let inicializado = false

function aplicarTemaDOM(valor) {
  if (typeof document === 'undefined') return

  const esOscuro = valor === 'dark'
  document.documentElement.classList.toggle('dark', esOscuro)
  document.documentElement.style.colorScheme = valor

  let metaThemeColor = document.querySelector('meta[name="theme-color"]')
  if (!metaThemeColor) {
    metaThemeColor = document.createElement('meta')
    metaThemeColor.setAttribute('name', 'theme-color')
    document.head.appendChild(metaThemeColor)
  }
  metaThemeColor.setAttribute('content', THEME_COLORS[valor] ?? THEME_COLORS.dark)
}

function leerTemaGuardado() {
  if (typeof window === 'undefined') return 'dark'
  try {
    const guardado = window.localStorage.getItem(STORAGE_KEY)
    return guardado === 'light' || guardado === 'dark' ? guardado : 'dark'
  } catch {
    return 'dark'
  }
}

function guardarTema(valor) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, valor)
  } catch {
    // Ignorar errores de almacenamiento (modo privado / cuota excedida)
  }
}

export function useTheme() {
  if (!inicializado) {
    theme.value = leerTemaGuardado()
    aplicarTemaDOM(theme.value)
    inicializado = true
  }

  const isDark = computed(() => theme.value === 'dark')

  function setTheme(nuevoTema) {
    const valorNormalizado = nuevoTema === 'light' ? 'light' : 'dark'
    theme.value = valorNormalizado
    guardarTema(valorNormalizado)
    aplicarTemaDOM(valorNormalizado)
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
  }
}
