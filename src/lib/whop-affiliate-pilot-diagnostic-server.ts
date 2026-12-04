import 'server-only'
import {autorizarAdmin} from './admin-auth'
import {idReto} from './reto-catalogo'
import {esCuentaPrueba} from './test-accounts'
import {codeFromNativeLink} from './whop-single-affiliate'
import {internalPilotForOwner} from './whop-single-affiliate-internal'
import {diagnosticarAfiliacionWhop} from './whop-single-affiliate-provider'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
type Env=Record<string,string|undefined>
export async function autorizarDiagnosticoPiloto(request?:Request){
 try{
  const a=await autorizarAdmin(request,0)
  if(a.error)return {status:a.error.status===401?401:403}
  if(a.user.is_anonymous||!a.user.email_confirmed_at||!idReto(a.user.id))return {status:403}
  const p=await a.supabase.from('perfiles').select('id,estado').eq('id',a.user.id).maybeSingle()
  if(p.error)return {status:503}
  return p.data?.id===a.user.id&&p.data.estado==='activa'?{status:200,actor:a.user.id}:{status:403}
 }catch{return {status:503}}
}
export function codigoDiagnosticoPiloto(env:Env=process.env):string|null{
 if(env.VERCEL_ENV!=='production'||env.WHOP_ENVIRONMENT&&env.WHOP_ENVIRONMENT!=='production'||env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true')return null
 const owner=env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID
 if(!idReto(owner)||esCuentaPrueba(owner))return null
 const code=codeFromNativeLink(env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A)
 return code&&internalPilotForOwner(owner,code,env)?code:null
}
export async function consultarDiagnosticoPiloto(request:Request,env:Env=process.env){
 const before=await autorizarDiagnosticoPiloto(request)
 if(before.status!==200||!before.actor)return {status:before.status,body:{estado:'denegado'}}
 const code=codigoDiagnosticoPiloto(env)
 if(!code)return {status:403,body:{estado:'deshabilitado'}}
 const result=await diagnosticarAfiliacionWhop(code,env)
 const after=await autorizarDiagnosticoPiloto(request)
 if(after.status!==200||after.actor!==before.actor||codigoDiagnosticoPiloto(env)!==code)return {status:403,body:{estado:'denegado'}}
 if(!result.ok)return {status:200,body:{estado:result.reason,...(result.reason==='http'&&Number.isInteger(result.httpStatus)&&result.httpStatus!>=400&&result.httpStatus!<=599?{httpStatus:result.httpStatus}:{})}}
 const b=result.binding
 if(b.sellerId!==WHOP_EXPECTED_BUSINESS||b.code!==code||!/^aff_[A-Za-z0-9]{1,80}$/.test(b.affiliateId)||!/^user_[A-Za-z0-9]{1,80}$/.test(b.userId))return {status:200,body:{estado:'invalid_binding'}}
 return {status:200,body:{estado:'verificado',sellerId:b.sellerId,affiliateId:b.affiliateId,userId:b.userId}}
}
