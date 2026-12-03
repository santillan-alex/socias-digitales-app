import 'server-only'
import { createClient } from '@/lib/supabase/server'

// Temporary, exact training-account entitlement. Not a commercial permission,
// and deliberately never resolved from client-provided IDs or account names.
const FLOR_DEMO_OWNER = 'f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726'

export function esCuentaDemoEnviosFlor(id: unknown): boolean { return id === FLOR_DEMO_OWNER }

export async function accesoDemoEnviosFlor(): Promise<'permitida'|'sin_sesion'|'denegada'> {
  try {
    const db = await createClient()
    const { data: { user }, error } = await db.auth.getUser()
    if (error || !user) return 'sin_sesion'
    if (!esCuentaDemoEnviosFlor(user.id) || !user.email || !user.email_confirmed_at || user.is_anonymous) return 'denegada'
    const { data: perfil, error: pe } = await db.from('perfiles').select('id,rol,estado').eq('id', user.id).maybeSingle()
    if (pe || perfil?.id !== user.id || perfil.rol !== 'alumna' || perfil.estado !== 'activa') return 'denegada'
    return 'permitida'
  } catch { return 'denegada' }
}
