import 'server-only'
import type { createClient } from './supabase/server'
import { tieneContextoClasesIndependiente, type PerfilClases } from './class-access'

// Only call after resolving the authenticated own user and protected profile.
// A pending/revoked cohort is still a cohort: there is no fallback to free samples.
// Never use the Reto feature flag here; disabling/redeploying must not reopen prior classes.
export async function resolverRetoSolo(supabase: Awaited<ReturnType<typeof createClient>>, usuariaId: string, perfil: PerfilClases): Promise<boolean> {
  if (!usuariaId) throw new Error('Cuenta no verificada.')
  if (tieneContextoClasesIndependiente(perfil)) return false
  const membresia = await supabase.from('reto_diciembre_membresias').select('usuaria_id').eq('usuaria_id', usuariaId).maybeSingle()
  if (membresia.error || (membresia.data && membresia.data.usuaria_id !== usuariaId)) throw new Error('No pudimos verificar el acceso al Reto.')
  if (!membresia.data) return false
  if (perfil.estado !== 'activa') return true
  const afiliada = await supabase.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id', usuariaId).maybeSingle()
  if (afiliada.error || (afiliada.data && afiliada.data.usuaria_id !== usuariaId)) throw new Error('No pudimos verificar los permisos de Afiliadas.')
  return afiliada.data?.habilitada !== true
}
