import { supabase } from './supabase'

/**
 * Envía una notificación mediante la Edge Function 'notify-telegram'.
 * @param {string} mensaje - Texto del mensaje a enviar por Telegram.
 * @returns {Promise<{ data: any, error: any }>}
 */
export async function enviarNotificacionTelegram(mensaje) {
  const { data, error } = await supabase.functions.invoke('notify-telegram', {
    body: { mensaje },
  })

  if (error) {
    console.error('[Telegram] Error al invocar notify-telegram:', error)
    throw error
  }

  return data
}
