import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {estadoRetoDiciembre} from './reto-diciembre-server'
import {idReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {encuestaRetoPara} from './reto-encuesta-access'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {singleCodeDto} from './whop-single-affiliate'
import {verificarVinculacionWhop} from './whop-single-affiliate-provider'
import {leerMiIdentidadWhopVerificada} from './whop-oauth-server'

export type EstadoAfiliacionReto='verificada'|'sin_conectar'|'pendiente'|'sin_acceso'|'error'
const fields='owner_id,seller_id,code,reference,affiliate_id,whop_user_id,proof_kind,proof_product_id,showcase_revision,consent_version,state,revision'

// The ID comes from the already authenticated operation, never its JSON body.
// Re-resolve the own cohort instead of granting a plan or accepting an application.
export async function soyMiembroRetoDiciembreAprobado(id:string):Promise<boolean>{
 if(!idReto(id)||!retoExperienciaNuevaPara(id)||esCuentaPrueba(id)&&!permitePilotoComercialPrueba(id))return false
 const r=await estadoRetoDiciembre()
 return r.estado==='aprobada'&&r.usuariaId===id&&retoExperienciaNuevaPara(id)
}

/** An inscription is enough to connect an account, never to consume classes or
 * financial data. The edition's own completed survey and explicit pilot remain
 * required, and a revoked membership is never eligible. */
export async function soyInscriptaRetoDiciembreValida(id:string):Promise<boolean>{
 if(!idReto(id)||!retoExperienciaNuevaPara(id)||!encuestaRetoPara(id)||esCuentaPrueba(id)&&!permitePilotoComercialPrueba(id))return false
 const r=await estadoRetoDiciembre()
 return (r.estado==='pendiente'||r.estado==='aprobada')&&r.usuariaId===id&&retoExperienciaNuevaPara(id)&&encuestaRetoPara(id)
}

/** Only the dedicated Reto classroom consumes this gate. Farmasi and other
 * programs keep their own authorization. Client flags never unlock a video. */
export async function leerMiAfiliacionReto():Promise<{estado:EstadoAfiliacionReto}>{
 try{
  const session=await createClient(),auth=await session.auth.getUser(),user=auth.data.user
  if(auth.error||!user||user.is_anonymous||!user.email||!user.email_confirmed_at||!await soyInscriptaRetoDiciembreValida(user.id))return {estado:'sin_acceso'}
  if(process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY!=='true')return {estado:'pendiente'}
  const db=createAdminClient()
  const read=async()=>{
   const r=await db.from('whop_single_affiliate_connections').select(fields).eq('owner_id',user.id).maybeSingle()
   if(r.error)throw Error('Connection unavailable')
   if(!r.data)return null
   const value=singleCodeDto(r.data,user.id)
   if(!value)throw Error('Connection invalid')
   return value
  }
  const before=await read()
  if(!before||before.state==='retirada')return {estado:'sin_conectar'}
  if(before.state!=='revisada'||!before.binding)return {estado:'pendiente'}
  // A commercial QA pilot permits testing, not a substitute for real ownership.
  // The new Reto experience requires the same identity evidence for every owner.
  const identity=await leerMiIdentidadWhopVerificada()
  if(identity?.ownerId!==user.id||identity.userId!==before.binding.userId)return {estado:'pendiente'}
  const verified=await verificarVinculacionWhop(before.binding)
  if(!verified||JSON.stringify(verified)!==JSON.stringify(before.binding))return {estado:'pendiente'}
  const [after,stillInscribed,authAfter,identityAfter]=await Promise.all([read(),soyInscriptaRetoDiciembreValida(user.id),session.auth.getUser(),leerMiIdentidadWhopVerificada()])
  const current=authAfter.data.user
  if(authAfter.error||current?.id!==user.id||current.is_anonymous||!current.email||!current.email_confirmed_at||!stillInscribed)return {estado:'sin_acceso'}
  if(identityAfter?.ownerId!==user.id||identityAfter.userId!==before.binding.userId)return {estado:'pendiente'}
  return JSON.stringify(after)===JSON.stringify(before)&&await soyMiembroRetoDiciembreAprobado(user.id)?{estado:'verificada'}:{estado:'pendiente'}
 }catch{return {estado:'error'}}
}
