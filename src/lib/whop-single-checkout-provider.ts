import 'server-only'
import {createHash} from 'node:crypto'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {leerAcotado} from './whop-connection-server'
import {checkoutConfigKeyParts,isCurrentBuyable,verifiedCheckoutResponse,type CheckoutTuple,type ProviderCheckout} from './whop-single-checkout'
import type {BoundAffiliate} from './whop-single-affiliate'
type Env=Record<string,string|undefined>
export const checkoutKey=(t:CheckoutTuple,b:BoundAffiliate)=>createHash('sha256').update(checkoutConfigKeyParts(t,b)).digest('hex')
const ok=(env:Env)=>env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED==='true'&&!!env.WHOP_API_KEY
const id=(x:string,prefix:string)=>new RegExp('^'+prefix+'_[A-Za-z0-9]{1,80}$').test(x)
async function providerRequest(path:string,method:'GET'|'POST',env:Env,fetcher:typeof fetch,body?:unknown,key?:string,version='2026-12-01'):Promise<unknown>{
 if(!ok(env)&&!(method==='GET'&&env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED==='true'&&!!env.WHOP_API_KEY))return null
 try{const r=await fetcher('https://api.whop.com/api/v1/'+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json','Api-Version-Date':version,...(method==='POST'?{'Content-Type':'application/json','Idempotency-Key':key!}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});if(!r.ok){void r.body?.cancel().catch(()=>{});return null}return await leerAcotado(r)}catch{return null}
}
export async function verifyCurrentCheckoutProduct(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch){
 if(!ok(env)||t.sellerId!==WHOP_EXPECTED_BUSINESS||!id(t.productId,'prod')||!id(t.variantId,'plan'))return false
 const [p,v]=await Promise.all([providerRequest('products/'+t.productId,'GET',env,fetcher),providerRequest('variants/'+t.variantId,'GET',env,fetcher)])
 return isCurrentBuyable(t,p,v)
}
/** Read-only route/price/stock check. Affiliate authorization is checked separately. */
export async function verifyCurrentNativeProduct(t:CheckoutTuple,env:Env=process.env,fetcher:typeof fetch=fetch){
 if(env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED!=='true'||!env.WHOP_API_KEY||t.sellerId!==WHOP_EXPECTED_BUSINESS||!id(t.productId,'prod')||!id(t.variantId,'plan'))return false
 const [p,v]=await Promise.all([providerRequest('products/'+t.productId,'GET',env,fetcher),providerRequest('variants/'+t.variantId,'GET',env,fetcher)])
 return isCurrentBuyable(t,p,v,false)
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
