import 'server-only'
import {createClient} from '@/lib/supabase/server'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'

// Independently authorized exact test student; NEVER the shared Flor demo.
const OWNER='06bb7999-997b-49c8-ba80-b8d05bca4a84'
const EMAIL='alex.santillan+alumna@live.com'
export const esCuentaDemoEnviosAlex=(id:unknown)=>id===OWNER
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
/** A read-only exact gate for a separate client-side fixture, with no demo RPC. */
export async function accesoDemoEnviosAlex():Promise<'permitida'|'sin_sesion'|'denegada'>{
 try{
  const db=await createClient(),r=await db.auth.getUser(),u=r.data.user
  if(r.error||!u)return 'sin_sesion'
  if(!esCuentaDemoEnviosAlex(u.id)||u.is_anonymous||!u.email_confirmed_at||u.email?.toLowerCase()!==EMAIL)return 'denegada'
  const [p,claim]=await Promise.all([db.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle(),db.auth.getClaims()]);const c=claim.data?.claims
  if(p.error||p.data?.id!==u.id||p.data.rol!=='alumna'||p.data.estado!=='activa')return 'denegada'
  if(claim.error||c?.sub!==u.id||!uuid(c.session_id))return 'sin_sesion'
  const reto=await estadoRetoDiciembre()
  return reto.estado==='aprobada'&&reto.usuariaId===u.id?'permitida':'denegada'
 }catch{return 'denegada'}
}
