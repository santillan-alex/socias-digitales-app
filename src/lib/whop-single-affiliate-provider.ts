import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {exactAffiliateFromProvider,type BoundAffiliate} from './whop-single-affiliate'
/** Supported Legacy-only account Affiliates resource; no native asset list or writes. */
export type AffiliateDiagnostic = {ok:true;binding:BoundAffiliate}|{ok:false;reason:'disabled'|'identity'|'http'|'invalid_response'|'incomplete'|'no_exact_match'|'invalid_binding'|'transport';httpStatus?:number}
export async function diagnosticarAfiliacionWhop(code:string,env:Record<string,string|undefined>=process.env,transporte:typeof fetch=fetch):Promise<AffiliateDiagnostic>{
 if(env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true'||!/^[A-Za-z0-9-]{1,80}$/.test(code)||!env.WHOP_API_KEY)return {ok:false,reason:'disabled'}
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return {ok:false,reason:'identity'}
  const u=new URL('https://api.whop.com/api/v1/affiliates')
  u.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS);u.searchParams.set('query',code);u.searchParams.set('status','active');u.searchParams.set('first','20')
  const r=await transporte(u.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {ok:false,reason:'http',httpStatus:r.status}}
  let raw:unknown;try{raw=await leerAcotado(r)}catch{return {ok:false,reason:'invalid_response'}}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {ok:false,reason:'invalid_response'}
  const x=raw as {data?:unknown;page_info?:{has_next_page?:unknown}}
  if(!Array.isArray(x.data)||x.data.length>20||typeof x.page_info?.has_next_page!=='boolean')return {ok:false,reason:'invalid_response'}
  if(x.page_info.has_next_page)return {ok:false,reason:'incomplete'}
  const matches=x.data.filter(y=>!!y&&typeof y==='object'&&y.user?.username===code)
  if(matches.length!==1)return {ok:false,reason:'no_exact_match'}
  const binding=exactAffiliateFromProvider(raw,code)
  return binding?{ok:true,binding}:{ok:false,reason:'invalid_binding'}
 }catch{return {ok:false,reason:'transport'}}
}
export async function verificarAfiliacionWhop(code:string,env:Record<string,string|undefined>=process.env,transporte:typeof fetch=fetch):Promise<BoundAffiliate|null>{const r=await diagnosticarAfiliacionWhop(code,env,transporte);return r.ok?r.binding:null}
// Do not invent native asset URLs. Current documented APIs do not enumerate referral assets.
export async function leerManifestWhopNativoVerificado():Promise<null>{return null}
