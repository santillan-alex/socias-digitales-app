import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {exactAffiliateFromProvider,type BoundAffiliate} from './whop-single-affiliate'
/** Supported Legacy-only account Affiliates resource; no native asset list or writes. */
export async function verificarAfiliacionWhop(code:string,env:Record<string,string|undefined>=process.env,transporte:typeof fetch=fetch):Promise<BoundAffiliate|null>{
 if(env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true'||!/^[A-Za-z0-9-]{1,80}$/.test(code)||!env.WHOP_API_KEY)return null
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return null
  const u=new URL('https://api.whop.com/api/v1/affiliates')
  u.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS);u.searchParams.set('query',code);u.searchParams.set('status','active');u.searchParams.set('first','20')
  const r=await transporte(u.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return null}
  return exactAffiliateFromProvider(await leerAcotado(r),code)
 }catch{return null}
}
// Do not invent native asset URLs. Current documented APIs do not enumerate referral assets.
export async function leerManifestWhopNativoVerificado():Promise<null>{return null}
