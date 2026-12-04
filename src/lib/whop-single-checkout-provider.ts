import 'server-only'
import {createHash} from 'node:crypto'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {leerAcotado} from './whop-connection-server'
import {checkoutConfigKeyParts,isCurrentBuyable,verifiedCheckoutResponse,generalDirectVariantURL,type CheckoutTuple,type ProviderCheckout} from './whop-single-checkout'
import type {BoundAffiliate} from './whop-single-affiliate'
type Env=Record<string,string|undefined>
export const checkoutKey=(t:CheckoutTuple,b:BoundAffiliate)=>createHash('sha256').update(checkoutConfigKeyParts(t,b)).digest('hex')
const ok=(env:Env)=>env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED==='true'&&!!env.WHOP_API_KEY
const readOk=(env:Env)=>ok(env)||env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED==='true'&&!!env.WHOP_API_KEY
const id=(x:string,prefix:string)=>new RegExp('^'+prefix+'_[A-Za-z0-9]{1,80}$').test(x)
async function providerRequest(path:string,method:'GET'|'POST',env:Env,fetcher:typeof fetch,body?:unknown,key?:string,version='2026-12-01'):Promise<unknown>{
 if(!(method==='GET'?readOk(env):ok(env)))return null
 try{const r=await fetcher('https://api.whop.com/api/v1/'+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json','Api-Version-Date':version,...(method==='POST'?{'Content-Type':'application/json','Idempotency-Key':key!}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});if(!r.ok){void r.body?.cancel().catch(()=>{});return null}return await leerAcotado(r)}catch{return null}
}
export async function verifyCurrentCheckoutProduct(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch){
 if(!ok(env)||t.sellerId!==WHOP_EXPECTED_BUSINESS||!id(t.productId,'prod')||!id(t.variantId,'plan'))return false
 const [p,v]=await Promise.all([providerRequest('products/'+t.productId,'GET',env,fetcher),providerRequest('variants/'+t.variantId,'GET',env,fetcher)])
 return isCurrentBuyable(t,p,v)
}
/** Read-only route/price/stock check. Affiliate authorization is checked separately. */
export async function verifyCurrentNativeProduct(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch){
 return (await diagnosticarProductoNativo(t,env,fetcher)).ok
}
/** Safe diagnostic only, or the provider-returned un-attributed direct URL after full verification. */
export async function diagnosticarProductoNativo(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch,requireDirectURL=false):Promise<{ok:boolean;reason:string;url?:string}>{
 if(!readOk(env)||t.sellerId!==WHOP_EXPECTED_BUSINESS||!id(t.productId,'prod')||!id(t.variantId,'plan'))return {ok:false,reason:'disabled'}
 const [p,v]=await Promise.all([providerRequest('products/'+t.productId,'GET',env,fetcher),providerRequest('variants/'+t.variantId,'GET',env,fetcher)])
 if(isCurrentBuyable(t,p,v,false)){
  if(!requireDirectURL)return {ok:true,reason:'ready'}
  const url=generalDirectVariantURL(t,v)
  return url?{ok:true,reason:'ready',url}:{ok:false,reason:'purchase_url'}
 }
 const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!object(p)||!object(v))return {ok:false,reason:'provider_read'}
 if(p.id!==t.productId||!object(p.account)||p.account.id!==t.sellerId)return {ok:false,reason:'product_identity'}
 if(typeof p.route!=='string'||t.productUrl!=='https://whop.com/mujerblack/'+p.route)return {ok:false,reason:'product_route'}
 if(v.id!==t.variantId||!object(v.account)||v.account.id!==t.sellerId||!object(v.product)||v.product.id!==t.productId)return {ok:false,reason:'variant_identity'}
 // Whop may clear default_variant when exact stock reaches zero. Only exact, finite, confirmed zero means sold out.
 if(v.unlimited_stock===false&&v.stock===0)return {ok:false,reason:'sold_out'}
 if(p.visibility!=='visible')return {ok:false,reason:'product_visibility'}
 if(!object(p.default_variant)||p.default_variant.id!==t.variantId)return {ok:false,reason:'default_variant'}
 if(v.visibility!=='visible'||v.release_method!=='buy_now'||v.billing_type!=='one_time')return {ok:false,reason:'variant_availability'}
 if(v.currency!=='ars'||typeof v.initial_price!=='number'||!Number.isFinite(v.initial_price)||v.initial_price!==Number(t.priceARS))return {ok:false,reason:'price'}
 return {ok:false,reason:'stock'}
}
/** Catalogue publication only: recheck an already-approved tuple, not a
 * replacement variant. A missing default variant is never stock evidence.
 * A visible product may have its exact one-time plan hidden by Whop at zero;
 * the plan is not buyable, and any other ineligible/unknown result is omitted. */
export async function comprobarDisponibilidadEspejo(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<'disponible'|'agotado'|'sin_comprobar'|'no_elegible'>{
 if(!readOk(env)||t.sellerId!==WHOP_EXPECTED_BUSINESS||!id(t.productId,'prod')||!id(t.variantId,'plan'))return 'sin_comprobar'
 const [p,v]=await Promise.all([providerRequest('products/'+t.productId,'GET',env,fetcher),providerRequest('variants/'+t.variantId,'GET',env,fetcher)])
 if(isCurrentBuyable(t,p,v,false))return 'disponible'
 const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!object(p)||!object(v))return 'sin_comprobar'
 if(p.id!==t.productId||!object(p.account)||p.account.id!==t.sellerId||p.visibility!=='visible'||typeof p.route!=='string'||t.productUrl!=='https://whop.com/mujerblack/'+p.route)return 'no_elegible'
 if(p.default_variant!==null&&(!object(p.default_variant)||p.default_variant.id!==t.variantId))return 'no_elegible'
 if(v.id!==t.variantId||!object(v.account)||v.account.id!==t.sellerId||!object(v.product)||v.product.id!==t.productId||(v.visibility!=='visible'&&v.visibility!=='hidden')||v.billing_type!=='one_time'||v.release_method!=='buy_now'||v.currency!=='ars'||typeof v.initial_price!=='number'||!Number.isFinite(v.initial_price)||v.initial_price!==Number(t.priceARS))return 'no_elegible'
 if(v.unlimited_stock===false&&v.stock===0)return 'agotado'
 return v.unlimited_stock===false&&typeof v.stock==='number'&&Number.isSafeInteger(v.stock)&&v.stock>0||v.unlimited_stock===true?'no_elegible':'sin_comprobar'
}
export async function retrieveProviderCheckout(t:CheckoutTuple,b:BoundAffiliate,configId:string,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<ProviderCheckout|null>{
 if(!ok(env)||!id(configId,'ch'))return null
 return verifiedCheckoutResponse(await providerRequest('checkout_configurations/'+configId,'GET',env,fetcher,undefined,undefined,'2026-11-30'),t,b)
}
/** One explicit creation, no inline variant, no payment/charge, no retries. */
export async function createProviderCheckout(t:CheckoutTuple,b:BoundAffiliate,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<ProviderCheckout|null>{
 if(!ok(env)||t.sellerId!==WHOP_EXPECTED_BUSINESS||b.sellerId!==t.sellerId||!id(t.variantId,'plan')||!id(t.productId,'prod')||!/^[A-Za-z0-9-]{1,80}$/.test(b.code))return null
 const raw=await providerRequest('checkout_configurations','POST',env,fetcher,{account_id:t.sellerId,variant_id:t.variantId,affiliate_code:b.code,mode:'payment'},checkoutKey(t,b))
 const created=verifiedCheckoutResponse(raw,t,b);if(!created)return null
 const read=await retrieveProviderCheckout(t,b,created.id,env,fetcher)
 return read?.id===created.id&&read.url===created.url?read:null
}
