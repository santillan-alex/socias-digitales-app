import 'server-only'
import { autorizarAdmin } from './admin-auth'
import { proyectarIdentidadWhop,WHOP_EXPECTED_BUSINESS,WHOP_ME_VERSION,type ResultadoWhopConexion,type EstadoWhopConexion,type IdentidadWhop } from './whop-connection'

// Official current API Quickstart, dated version specific to accounts.me:
// https://docs.whop.com/developer/quickstart.md#make-your-first-call
const WHOP_ME='https://api.whop.com/api/v1/accounts/me'
const MAX_BYTES=128*1024
type Env=Record<string,string|undefined>
const safeHeaders={'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
export const whopJson=(body:unknown,status=200)=>Response.json(body,{status,headers:safeHeaders})
export async function autorizarChequeoWhop(){
 try{
  const auth=await autorizarAdmin()
  if(auth.error)return {status:auth.error.status===401?401:403} as const
  // Treat anonymous or inactive administrator sessions as unauthorized.
  if(auth.user.is_anonymous)return {status:401} as const
  const perfil=await auth.supabase.from('perfiles').select('estado').eq('id',auth.user.id).maybeSingle()
  if(perfil.error)return {status:503} as const
  if(perfil.data?.estado!=='activa')return {status:403} as const
  return {status:200} as const
 }catch{return {status:503} as const}
}
function resultado(estado:EstadoWhopConexion,cuenta:IdentidadWhop|null=null):ResultadoWhopConexion{
 return {estado,cuenta,esperada:WHOP_EXPECTED_BUSINESS,consultadoEn:new Date().toISOString()}
}
export async function leerAcotado(response:Response):Promise<unknown>{
 if(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||Number(response.headers.get('content-length')||0)>MAX_BYTES){void response.body?.cancel().catch(()=>{});throw Error('respuesta')}
 const reader=response.body?.getReader()
 if(!reader)throw Error('respuesta')
 const parts:Uint8Array[]=[];let bytes=0
 try{
  for(;;){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>MAX_BYTES){void reader.cancel().catch(()=>{});throw Error('respuesta')}parts.push(chunk.value)}
  const buffer=new Uint8Array(bytes);let cursor=0
  for(const part of parts){buffer.set(part,cursor);cursor+=part.byteLength}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer))
 }finally{reader.releaseLock()}
}
export async function comprobarConexionWhop(env:Env=process.env,transporte:typeof fetch=fetch):Promise<ResultadoWhopConexion>{
 // Production secret is intentionally not reused in previews or sandbox.
 if(env.VERCEL_ENV!=='production'||env.WHOP_ENVIRONMENT&&env.WHOP_ENVIRONMENT!=='production')return resultado('entorno_no_verificado')
 const token=env.WHOP_API_KEY
 if(typeof token!=='string'||!token||token.length>4096||/[\s\u0000-\u001f\u007f]/.test(token))return resultado('sin_configurar')
 try{
  const response=await transporte(WHOP_ME,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,'Api-Version-Date':WHOP_ME_VERSION,Accept:'application/json'}})
  // Never parse or forward provider error bodies, headers, URLs or credentials.
  if(!response.ok){
   void response.body?.cancel().catch(()=>{})
   if(response.status===401)return resultado('no_autorizado')
   if(response.status===403)return resultado('sin_permiso')
   if(response.status===429)return resultado('limite')
   return resultado('error')
  }
  const cuenta=proyectarIdentidadWhop(await leerAcotado(response),token)
  if(!cuenta)return resultado('error')
  if(cuenta.id!==WHOP_EXPECTED_BUSINESS)return resultado('cuenta_distinta',cuenta)
  if(cuenta.estado!=='active')return resultado('cuenta_no_activa',cuenta)
  return resultado('verificado',cuenta)
 }catch{return resultado('error')}
}
