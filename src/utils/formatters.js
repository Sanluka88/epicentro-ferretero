/**
 * Utilidades puras de formateo para Epicentro Ferretero (COP, cantidades, fechas y porcentajes).
 */

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const fechaCortaFormatter = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const fechaHoraFormatter = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

/**
 * Normaliza un valor de entrada a número finito o null si no es válido.
 *
 * @param {number|string|null|undefined} valor
 * @returns {number|null}
 */
function parseNumero(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return null
  }
  const numero = typeof valor === 'number' ? valor : Number(valor)
  return Number.isFinite(numero) ? numero : null
}

/**
 * Formatea un monto numérico a Pesos Colombianos (COP) sin decimales innecesarios.
 * Ejemplos: 1250000 -> "$ 1.250.000", -50000 -> "-$ 50.000".
 *
 * @param {number|string|null|undefined} valor - Monto en COP.
 * @returns {string} Valor formateado en COP; "$ 0" si es null, undefined o NaN.
 */
export function formatearCOP(valor) {
  const numero = parseNumero(valor)
  if (numero === null) {
    return '$ 0'
  }

  const redondeado = Math.round(numero)
  if (redondeado === 0) {
    return '$ 0'
  }

  return copFormatter.format(redondeado).replace(/\u00a0/g, ' ')
}

/**
 * Formatea cantidades de inventario (NUMERIC(12,3)) de hasta 3 decimales,
 * eliminando ceros innecesarios a la derecha y agregando la unidad si se indica.
 * Ejemplos: (2.500, 'kg') -> "2.5 kg", (10.000, 'UNIDAD') -> "10 UNIDAD".
 *
 * @param {number|string|null|undefined} valor - Cantidad en inventario.
 * @param {string} [unidad=''] - Unidad de medida opcional (ej: 'kg', 'M', 'UNIDAD').
 * @returns {string} Cantidad formateada.
 */
export function formatearCantidad(valor, unidad = '') {
  const numero = parseNumero(valor) ?? 0
  const normalizado = Number(numero.toFixed(3))
  const textoNumero = Object.is(normalizado, -0) ? '0' : String(normalizado)
  const unidadLimpia = typeof unidad === 'string' ? unidad.trim() : ''

  return unidadLimpia ? `${textoNumero} ${unidadLimpia}` : textoNumero
}

/**
 * Formatea una fecha ISO o instancia Date en español de Colombia.
 * Ejemplos: "16 dic 2026" o "16 dic 2026, 07:45 a. m.".
 *
 * @param {string|Date|number|null|undefined} fechaISO - Fecha a formatear.
 * @param {boolean} [incluirHora=false] - Si es true incluye hora en formato 12h.
 * @returns {string} Fecha formateada o "—" si la entrada no es válida.
 */
export function formatearFecha(fechaISO, incluirHora = false) {
  if (fechaISO === null || fechaISO === undefined || fechaISO === '') {
    return '—'
  }

  const fecha = fechaISO instanceof Date ? fechaISO : new Date(fechaISO)
  if (Number.isNaN(fecha.getTime())) {
    return '—'
  }

  const formatter = incluirHora ? fechaHoraFormatter : fechaCortaFormatter
  return formatter
    .format(fecha)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+de\s+/g, ' ')
}

/**
 * Formatea un porcentaje (márgenes o variaciones) con 1 decimal fijo.
 * Ejemplo: 18.5 -> "18.5%".
 *
 * @param {number|string|null|undefined} valor - Valor porcentual.
 * @returns {string} Porcentaje formateado con sufijo "%".
 */
export function formatearPorcentaje(valor) {
  const numero = parseNumero(valor) ?? 0
  const redondeado = Number(numero.toFixed(1))
  const texto = (Object.is(redondeado, -0) ? 0 : redondeado).toFixed(1)
  return `${texto}%`
}
