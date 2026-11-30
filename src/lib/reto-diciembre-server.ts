import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const retoDiciembreHabilitado = () => process.env.RETO_DICIEMBRE_ENABLED === 'true'
export const RETO_TITULO = 'Desafío Socias: Reto Diciembre'
export type EstadoReto = 'pendiente' | 'aprobada' | 'revocada'
export type EstadoEntradaReto = EstadoReto | 'sin_solicitud' | 'sin_sesion' | 'sin_confirmar' | 'encuesta' | 'inactiva' | 'admin' | 'error' | 'deshabilitado'
export async function estadoRetoDiciembre(): Promise<{ estado: EstadoEntradaReto; usuariaId?: string }> {
  if (!retoDiciembreHabilitado()) return { estado: 'deshabilitado' }
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user || user.is_anonymous) return { estado: 'sin_sesion' }
  if (!user.email_confirmed_at) return { estado: 'sin_confirmar' }
  const [perfil,bienvenida] = await Promise.all([
    supabase.from('perfiles').select('rol,estado').eq('id',user.id).maybeSingle(),
    supabase.from('bienvenida_perfiles').select('completado_at').eq('usuaria_id',user.id).maybeSingle(),
  ])
  if (perfil.error || bienvenida.error || !perfil.data) return { estado: 'error' }
  if (perfil.data.rol === 'admin') return { estado: 'admin' }
  if (perfil.data.estado !== 'activa') return { estado: 'inactiva' }
  if (!bienvenida.data?.completado_at) return { estado: 'encuesta' }
  const membresia = await supabase.from('reto_diciembre_membresias').select('estado').eq('usuaria_id',user.id).maybeSingle()
  if (membresia.error) return { estado: 'error' }
  const estado=membresia.data?.estado
  if (estado && estado !== 'pendiente' && estado !== 'aprobada' && estado !== 'revocada') return { estado: 'error' }
  return { estado: estado || 'sin_solicitud', usuariaId: user.id }
}
export async function solicitarReto(usuariaId:string) {
  return createAdminClient().rpc('solicitar_reto_diciembre',{p_usuaria_id:usuariaId})
}
export function fichaReto(input: Record<string,unknown>) {
  const titulo=typeof input.titulo==='string'?input.titulo.trim():''
  const descripcion=typeof input.descripcion==='string'?input.descripcion.trim():''
  const orden=input.orden
  if(!titulo || titulo.length>180 || descripcion.length>3000 || typeof orden!=='number' || !Number.isInteger(orden) || orden<0 || orden>9999) return null
  return {titulo,descripcion,orden}
}

export function claveVideoReto(id:string,key:unknown): key is string {
  return typeof key==='string' && key.startsWith(`reto-diciembre/${id}/`) && /^reto-diciembre\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp4$/.test(key)
}
