import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { FILTRO_CUENTAS_PRUEBA } from './test-accounts'
import type { AdminNavigationData } from './admin-navigation'

export type LecturaNavegacionAdmin = { estado: 'lista'; datos: AdminNavigationData } | { estado: 'error'; status: 401 | 403 | 503; mensaje: string }
// La navegación refleja la sesión propia. Las páginas y APIs mantienen sus guardas.
export async function leerNavegacionAdmin(): Promise<LecturaNavegacionAdmin> {
  try {
    const supabase = await createClient(), { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return { estado: 'error', status: 401, mensaje: 'Iniciá sesión para entrar al panel.' }
    const perfil = await supabase.from('perfiles').select('id,nombre,rol').eq('id', user.id).maybeSingle()
    if (perfil.error || !perfil.data || perfil.data.id !== user.id) return { estado: 'error', status: 503, mensaje: 'No pudimos comprobar tu acceso al panel.' }
    if (perfil.data.rol !== 'admin') return { estado: 'error', status: 403, mensaje: 'Este panel está reservado al equipo de Flor.' }
    // Independent badges share only the already-verified session. A failed
    // count remains unknown and must not suppress the other count.
    const cantidadDesafio = async (): Promise<number | null> => {
      try {
        const pendientes = await supabase.from('perfiles').select('id', { count: 'exact', head: true })
          .not('id', 'in', FILTRO_CUENTAS_PRUEBA).neq('rol', 'admin').eq('tipo_usuario', 'desafio')
          .eq('desafio_socias_estado', 'pendiente').eq('desafio_socias_habilitada', false)
        if (!pendientes.error && Number.isSafeInteger(pendientes.count) && Number(pendientes.count) >= 0) return pendientes.count
      } catch (cause) { unstable_rethrow(cause) }
      return null
    }
    const cantidadFarmasi = async (): Promise<number | null> => {
      try {
        const farmasi = await supabase.from('solicitudes_socias_farmasi').select('usuaria_id', { count: 'exact', head: true })
          .not('usuaria_id', 'in', FILTRO_CUENTAS_PRUEBA)
        if (!farmasi.error && Number.isSafeInteger(farmasi.count) && Number(farmasi.count) >= 0) return farmasi.count
      } catch (cause) { unstable_rethrow(cause) }
      return null
    }
    const [solicitudesPendientes, solicitudesFarmasiPendientes] = await Promise.all([cantidadDesafio(), cantidadFarmasi()])
    const nombre = typeof perfil.data.nombre === 'string' && perfil.data.nombre.trim() ? perfil.data.nombre.trim().split(/\s+/)[0] : 'Administradora'
    return { estado: 'lista', datos: { nombre, solicitudesPendientes, solicitudesFarmasiPendientes } }
  } catch (cause) { unstable_rethrow(cause); return { estado: 'error', status: 503, mensaje: 'No pudimos comprobar tu acceso al panel.' } }
}
