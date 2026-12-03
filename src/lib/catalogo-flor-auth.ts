import 'server-only'
import { autorizarAdmin } from '@/lib/admin-auth'

/** Only the root/common catalogue and its raw listing feeds are internal.
 * Personal alias catalogues and their published images use separate gates. */
export async function autorizarCatalogoFlor():Promise<boolean>{
 try{
  const auth=await autorizarAdmin()
  if(auth.error||auth.user.is_anonymous||!auth.user.email_confirmed_at||!auth.user.id)return false
  const perfil=await auth.supabase.from('perfiles').select('id,rol,estado').eq('id',auth.user.id).maybeSingle()
  return !perfil.error&&perfil.data?.id===auth.user.id&&perfil.data.rol==='admin'&&perfil.data.estado==='activa'
 }catch{return false}
}
