import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'
import { useAuthStore } from '@/stores/authStore'

/**
 * Convierte una fecha YYYY-MM-DD (o ISO) al límite inicial o final del día en UTC ISO.
 */
function normalizarLimiteFecha(valor, esFinDeDia = false) {
  if (!valor) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const sufijo = esFinDeDia ? 'T23:59:59.999' : 'T00:00:00.000'
    const fechaLocal = new Date(`${valor}${sufijo}`)
    return Number.isNaN(fechaLocal.getTime()) ? null : fechaLocal.toISOString()
  }

  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString()
}

export const useTreasuryStore = defineStore('treasury', () => {
  const cuentas = ref([])
  const movimientos = ref([])
  const loading = ref(false)
  const error = ref(null)

  const ultimosFiltros = ref({})
  let solicitudesActivas = 0

  function iniciarSolicitud() {
    solicitudesActivas += 1
    loading.value = true
    error.value = null
  }

  function finalizarSolicitud() {
    solicitudesActivas = Math.max(0, solicitudesActivas - 1)
    loading.value = solicitudesActivas > 0
  }

  const cuentasActivas = computed(() =>
    cuentas.value.filter((cuenta) => cuenta.activa === true)
  )

  const saldoTotalConsolidado = computed(() =>
    cuentasActivas.value.reduce(
      (acumulado, cuenta) => acumulado + (Number(cuenta.saldo_actual) || 0),
      0
    )
  )

  async function cargarCuentas() {
    iniciarSolicitud()
    try {
      const { data, error: sbError } = await supabase
        .from('cuentas_bancarias')
        .select('id, nombre, tipo, numero_cuenta, saldo_actual, activa, creado_en')
        .order('creado_en', { ascending: true })

      if (sbError) {
        throw sbError
      }

      cuentas.value = data ?? []
      return cuentas.value
    } catch (err) {
      error.value = err?.message || 'No se pudieron cargar las cuentas bancarias.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function cargarMovimientos(filtros = {}) {
    ultimosFiltros.value = { ...filtros }
    iniciarSolicitud()
    try {
      let query = supabase
        .from('movimientos_financieros')
        .select(`
          id,
          cuenta_id,
          tipo_movimiento,
          monto,
          descripcion,
          referencia_id,
          usuario_id,
          fecha,
          cuentas_bancarias (
            nombre,
            tipo
          ),
          perfiles_usuarios (
            nombre
          )
        `)
        .order('fecha', { ascending: false })
        .limit(100)

      if (filtros.cuenta_id) {
        query = query.eq('cuenta_id', filtros.cuenta_id)
      }

      if (filtros.tipo_movimiento) {
        query = query.eq('tipo_movimiento', filtros.tipo_movimiento)
      }

      const desdeISO = normalizarLimiteFecha(filtros.fechaDesde, false)
      if (desdeISO) {
        query = query.gte('fecha', desdeISO)
      }

      const hastaISO = normalizarLimiteFecha(filtros.fechaHasta, true)
      if (hastaISO) {
        query = query.lte('fecha', hastaISO)
      }

      const { data, error: sbError } = await query

      if (sbError) {
        throw sbError
      }

      movimientos.value = data ?? []
      return movimientos.value
    } catch (err) {
      error.value = err?.message || 'No se pudieron cargar los movimientos financieros.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function crearCuenta({ nombre, tipo, numero_cuenta, saldo_actual }) {
    iniciarSolicitud()
    try {
      const payload = {
        nombre: String(nombre ?? '').trim(),
        tipo,
        numero_cuenta: numero_cuenta ? String(numero_cuenta).trim() : null,
        saldo_actual: Number(saldo_actual) || 0,
        activa: true,
      }

      const { data, error: sbError } = await supabase
        .from('cuentas_bancarias')
        .insert(payload)
        .select('id, nombre, tipo, numero_cuenta, saldo_actual, activa, creado_en')
        .single()

      if (sbError) {
        throw sbError
      }

      await cargarCuentas()
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo crear la cuenta bancaria.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function toggleEstadoCuenta(id, activa) {
    iniciarSolicitud()
    try {
      const { error: sbError } = await supabase
        .from('cuentas_bancarias')
        .update({ activa: Boolean(activa) })
        .eq('id', id)

      if (sbError) {
        throw sbError
      }

      await cargarCuentas()
    } catch (err) {
      error.value = err?.message || 'No se pudo actualizar el estado de la cuenta.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function registrarGasto({ cuenta_id, monto, descripcion }) {
    const authStore = useAuthStore()
    iniciarSolicitud()
    try {
      const { data, error: rpcError } = await supabase.rpc('rpc_registrar_gasto', {
        p_cuenta_id: cuenta_id,
        p_monto: Number(monto),
        p_descripcion: String(descripcion ?? '').trim(),
        p_usuario_id: authStore.user?.id ?? null,
      })

      if (rpcError) {
        throw rpcError
      }

      await Promise.all([cargarCuentas(), cargarMovimientos(ultimosFiltros.value)])
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo registrar el gasto operativo.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  async function transferirEntreCuentas({
    cuenta_origen,
    cuenta_destino,
    monto,
    descripcion,
  }) {
    const authStore = useAuthStore()
    iniciarSolicitud()
    try {
      const { data, error: rpcError } = await supabase.rpc('rpc_transferir', {
        p_cuenta_origen: cuenta_origen,
        p_cuenta_destino: cuenta_destino,
        p_monto: Number(monto),
        p_descripcion: descripcion?.trim() || 'Transferencia interna',
        p_usuario_id: authStore.user?.id ?? null,
      })

      if (rpcError) {
        throw rpcError
      }

      await Promise.all([cargarCuentas(), cargarMovimientos(ultimosFiltros.value)])
      return data
    } catch (err) {
      error.value = err?.message || 'No se pudo realizar la transferencia entre cuentas.'
      throw err
    } finally {
      finalizarSolicitud()
    }
  }

  return {
    cuentas,
    movimientos,
    loading,
    error,
    saldoTotalConsolidado,
    cuentasActivas,
    cargarCuentas,
    cargarMovimientos,
    crearCuenta,
    toggleEstadoCuenta,
    registrarGasto,
    transferirEntreCuentas,
  }
})
