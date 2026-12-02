import 'server-only'
import {autorizarDiagnosticoPiloto,codigoDiagnosticoPiloto} from './whop-affiliate-pilot-diagnostic-server'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {createAdminClient} from './supabase/admin'
import {WHOP_MIRROR_KEY} from './whop-public-catalog'
import {checkoutTuple,isCurrentBuyable,type CheckoutTuple} from './whop-single-checkout'
type Env=Record<string,string|undefined>
const producto='prod_CJ3s5vm0KsCRr',variante='plan_psM8j7IyE5QqG',ruta='cartera-michael-kors-jet-set-negra'
const url='https://whop.com/mujerblack/'+ruta
const precioEsperado=318000
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export function preflightHostedEnabled(env:Env=process.env){
 const code=codigoDiagnosticoPiloto(env)
 return !!code&&env.SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL==='https://app.sociasdigitales.com/catalogo/whop/referidos?a='+code&&env.VERCEL_ENV==='production'&&(!env.WHOP_ENVIRONMENT||env.WHOP_ENVIRONMENT==='production')&&env.SOCIAS_WHOP_HOSTED_CHECKOUT_PREFLIGHT_ENABLED==='true'&&!!env.WHOP_API_KEY
}
async function get(path:string,env:Env,transport:typeof fetch){
 const signal=AbortSignal.timeout(8000)
 try{const r=await transport('https://api.whop.com/api/v1/'+path,{method:'GET',redirect:'error',cache:'no-store',signal,headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json','Api-Version-Date':'2026-12-01'}})
 if(!r.ok){void r.body?.cancel().catch(()=>{});return {state:'http',httpStatus:r.status} as const}
 try{return {state:'ok',body:await leerAcotado(r)} as const}catch{return {state:signal.aborted?'provider_timeout':'invalid_response'} as const}
 }catch(e){return {state:signal.aborted||e instanceof Error&&['TimeoutError','AbortError'].includes(e.name)?'provider_timeout':'provider_transport'} as const}
}
// One exact merchant-approved product, diagnostic reads ONLY. No ownership claim, configuration or charge.
export async function verificarPreflightHosted(request:Request,env:Env=process.env,transport:typeof fetch=fetch){
 const before=await autorizarDiagnosticoPiloto(request)
 if(before.status!==200||!before.actor)return {status:before.status,body:{estado:'denegado'}}
 if(!preflightHostedEnabled(env))return {status:403,body:{estado:'deshabilitado'}}
 const identity=await comprobarConexionWhop(env,transport)
 if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return {status:200,body:{estado:'identity',fase:'identity'}}
 const p=await get('products/'+producto,env,transport)
 const after=await autorizarDiagnosticoPiloto(request)
 if(after.status!==200||after.actor!==before.actor||!preflightHostedEnabled(env))return {status:403,body:{estado:'denegado'}}
 if(p.state!=='ok')return {status:200,body:{estado:p.state,fase:'product',...('httpStatus' in p&&Number.isInteger(p.httpStatus)?{httpStatus:p.httpStatus}:{})}}
 if(!obj(p.body)||!Array.isArray(p.body.variants)||p.body.variants.length>120)return {status:200,body:{estado:'invalid_response',fase:'product'}}
 const variants=p.body.variants.filter(v=>obj(v)&&v.id===variante)
 if(variants.length!==1)return {status:200,body:{estado:'producto_no_elegible',fase:'product'}}
 const v=variants[0]
 const tuple:CheckoutTuple={sellerId:WHOP_EXPECTED_BUSINESS,productId:producto,variantId:variante,productUrl:url,priceARS:String(precioEsperado)}
 if(!isCurrentBuyable(tuple,p.body,v)){
  // Do not expose raw provider payload. A mismatch is not an eligible checkout.
  return {status:200,body:{estado:'producto_no_elegible',fase:'product'}}
 }
 if(!obj(v)||typeof v.stock!=='number')return {status:200,body:{estado:'invalid_response',fase:'product'}}
 const stock=v.stock
 try{
  const r=await createAdminClient().from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
  const current=r.error?null:checkoutTuple(r.data,producto)
  if(!current||JSON.stringify(current)!==JSON.stringify(tuple))return {status:200,body:{estado:'catalogo_desactualizado',fase:'mirror',precioARS:precioEsperado,stock}}
 }catch{return {status:200,body:{estado:'catalogo_desactualizado',fase:'mirror',precioARS:precioEsperado,stock}}}
 return {status:200,body:{estado:'preflight_ok',fase:'complete',precioARS:precioEsperado,stock}}
}
