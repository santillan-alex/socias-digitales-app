import 'server-only'
import {createAdminClient} from './supabase/admin'
import {idReto,versionReto} from './reto-catalogo'
import {aliasCatalogoPersonal} from './catalogo-personal'
import {leerMuestraPersonalPublica} from './catalogo-personal-server'
import {singleCodeEnabled,singleCodeOwnerEnabled,singleCodeGeneralEnabled} from './whop-single-affiliate-server'
import {singleCodeDto,type BoundAffiliate} from './whop-single-affiliate'
import {verificarAfiliacionWhop,diagnosticarPermisoProductoWhop} from './whop-single-affiliate-provider'
import {WHOP_MIRROR_KEY,WHOP_MIRROR_MAX} from './whop-public-catalog'
import {checkoutTuple,parseCheckoutBuy,personalNativeProductURL,type CheckoutTuple,type ProviderCheckout} from './whop-single-checkout'
import {checkoutKey,createProviderCheckout,retrieveProviderCheckout,verifyCurrentCheckoutProduct,diagnosticarProductoNativo} from './whop-single-checkout-provider'
type DB=ReturnType<typeof createAdminClient>
const cache='whop_single_checkout_cache',fields='cache_key,owner_id,seller_id,affiliate_id,whop_user_id,code,product_id,variant_id,state,checkout_id,purchase_url'
/** No publication or creation unless root explicitly releases commercial QA gate. */
export function checkoutSingleEnabled(alias:string,env:Record<string,string|undefined>=process.env){
 return aliasCatalogoPersonal(alias)&&singleCodeEnabled()&&env.SOCIAS_WHOP_CHECKOUT_CONFIG_CACHE_SCHEMA_READY==='true'&&env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED==='true'&&env.SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY==='true'&&(env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT==='true'&&singleCodeGeneralEnabled()||env.SOCIAS_WHOP_CHECKOUT_CONFIG_PILOT_ALIAS===alias)
}
/** Product links need no checkout configurations, payments or new provider resources. */
export function nativeSingleCatalogEnabled(alias:string,env:Record<string,string|undefined>=process.env){
 return aliasCatalogoPersonal(alias)&&singleCodeEnabled()&&env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED==='true'&&
  env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'&&env.SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY==='true'&&
  (singleCodeGeneralEnabled()||env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_PILOT_ALIAS===alias)
}
type Target={ownerId:string;revision:number;showcaseRevision:number;binding:BoundAffiliate;tuple:CheckoutTuple}
async function bindingForAlias(db:DB,alias:string){
 if(!await leerMuestraPersonalPublica(alias))return null
 const a=await db.from('catalogo_personal_aliases').select('owner_id,slug,muestra_publica,revision_muestra,version_consentimiento_muestra').eq('slug',alias).maybeSingle(),id=a.data?.owner_id
 if(a.error||a.data?.slug!==alias||!idReto(id)||!singleCodeOwnerEnabled(id)||a.data.muestra_publica!==true||a.data.version_consentimiento_muestra!==3||!versionReto(a.data.revision_muestra))return null
 const r=await db.from('whop_single_affiliate_connections').select('owner_id,seller_id,code,reference,affiliate_id,whop_user_id,proof_kind,proof_product_id,showcase_revision,consent_version,state,revision').eq('owner_id',id).maybeSingle()
 if(r.error)return null;const d=singleCodeDto(r.data,id)
 return d?.state==='revisada'&&d.binding&&d.showcaseRevision===a.data.revision_muestra?{ownerId:id,revision:d.revision,showcaseRevision:d.showcaseRevision,binding:d.binding}:null
}
async function target(db:DB,alias:string,productId:string):Promise<Target|null>{
 const [b,s]=await Promise.all([bindingForAlias(db,alias),db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()])
 if(!b||s.error)return null;const tuple=checkoutTuple(s.data,productId);return tuple?{...b,tuple}:null
}
export async function checkoutSingleVisible(alias:string){if(!checkoutSingleEnabled(alias)&&!nativeSingleCatalogEnabled(alias))return false;try{return !!await bindingForAlias(createAdminClient(),alias)}catch{return false}}
function cached(r:unknown,key:string,t:Target):{state:'pending'}|{state:'ready';checkout:ProviderCheckout}|null{
 if(!r||typeof r!=='object')return null;const x=r as Record<string,unknown>,b=t.binding,p=t.tuple
 if(x.cache_key!==key||x.owner_id!==t.ownerId||x.seller_id!==b.sellerId||x.affiliate_id!==b.affiliateId||x.whop_user_id!==b.userId||x.code!==b.code||x.product_id!==p.productId||x.variant_id!==p.variantId)return null
 if(x.state==='pending'&&x.checkout_id===null&&x.purchase_url===null)return {state:'pending'}
 if(x.state==='ready'&&typeof x.checkout_id==='string'&&/^ch_[A-Za-z0-9]{1,80}$/.test(x.checkout_id)&&(x.purchase_url==='https://whop.com/checkout/'+x.checkout_id||x.purchase_url==='https://whop.com/checkout/'+x.checkout_id+'/'))return {state:'ready',checkout:{id:x.checkout_id,url:x.purchase_url}}
 return null
}
async function sameTarget(db:DB,alias:string,productId:string,prior:Target){const t=await target(db,alias,productId);return checkoutSingleEnabled(alias)&&t&&JSON.stringify(t)===JSON.stringify(prior)}
/** Explicit single-product click only; no provider writes on GET, page render, or cache hit. */
export async function prepararCheckoutPersonal(alias:unknown,raw:unknown):Promise<{status:number;url?:string;mode?:'native';diagnostic?:string}>{
 const e=parseCheckoutBuy(raw);if(!aliasCatalogoPersonal(alias)||!e)return {status:400}
 if(nativeSingleCatalogEnabled(alias))return prepararEnlaceNativoPersonal(alias,e.productId)
 if(!checkoutSingleEnabled(alias))return {status:403}
 try{
  const db=createAdminClient(),t=await target(db,alias,e.productId);if(!t)return {status:404}
  const limit=await db.rpc('reserve_whop_single_checkout_rate',{p_owner:t.ownerId,p_product_id:t.tuple.productId});if(limit.error)return {status:503};if(limit.data!==true)return {status:429}
  const b=await verificarAfiliacionWhop(t.binding.code);if(!b||JSON.stringify(b)!==JSON.stringify(t.binding))return {status:422}
  if(!await verifyCurrentCheckoutProduct(t.tuple))return {status:422}
  const key=checkoutKey(t.tuple,b),read=()=>db.from(cache).select(fields).eq('cache_key',key).maybeSingle()
  const prior=await read();if(prior.error)return {status:503}
  if(prior.data){const entry=cached(prior.data,key,t);if(!entry)return {status:409};if(entry.state==='pending')return {status:409}
   const found=await retrieveProviderCheckout(t.tuple,b,entry.checkout.id);if(found?.id!==entry.checkout.id||found.url!==entry.checkout.url||!await sameTarget(db,alias,e.productId,t))return {status:422};return {status:200,url:found.url}
  }
  if(!await sameTarget(db,alias,e.productId,t))return {status:409}
  // Atomic unique insert owns the single configuration attempt; duplicate callers do not retry.
  const reservation=await db.from(cache).insert({cache_key:key,owner_id:t.ownerId,seller_id:b.sellerId,affiliate_id:b.affiliateId,whop_user_id:b.userId,code:b.code,product_id:t.tuple.productId,variant_id:t.tuple.variantId,state:'pending'}).select(fields).maybeSingle()
  if(reservation.error||cached(reservation.data,key,t)?.state!=='pending')return {status:409}
  if(!await sameTarget(db,alias,e.productId,t))return {status:409}
  const created=await createProviderCheckout(t.tuple,b);if(!created)return {status:503}
  const saved=await db.from(cache).update({state:'ready',checkout_id:created.id,purchase_url:created.url,checked_at:new Date().toISOString()}).eq('cache_key',key).eq('state','pending').select(fields).maybeSingle()
  const checked=cached(saved.data,key,t);if(saved.error||checked?.state!=='ready'||checked.checkout.id!==created.id||checked.checkout.url!==created.url||!await sameTarget(db,alias,e.productId,t))return {status:503}
  return {status:200,url:created.url}
 }catch{return {status:503}}
}

/** The browser supplies only productId. Beneficiary, route and code stay server-owned.
 * All Whop requests in this mode are reads; retrying cannot create a charge or checkout. */
async function prepararEnlaceNativoPersonal(alias:string,productId:string):Promise<{status:number;url?:string;mode?:'native';diagnostic?:string}>{
 try{
  const db=createAdminClient(),t=await target(db,alias,productId);if(!t)return {status:404}
  const limit=await db.rpc('reserve_whop_single_checkout_rate',{p_owner:t.ownerId,p_product_id:productId})
  if(limit.error)return {status:503};if(limit.data!==true)return {status:429}
  const [authorized,current]=await Promise.all([diagnosticarPermisoProductoWhop(t.binding,productId),diagnosticarProductoNativo(t.tuple)])
  if(!authorized.ok||!current.ok)return {status:422,diagnostic:!authorized.ok?'permission_'+authorized.reason:'product_'+current.reason}
  const again=await target(db,alias,productId)
  if(!nativeSingleCatalogEnabled(alias)||!again||JSON.stringify(again)!==JSON.stringify(t))return {status:409}
  const url=personalNativeProductURL(t.tuple,t.binding)
  return url?{status:200,url,mode:'native'}:{status:422}
 }catch{return {status:503}}
}

/** Public cards are enabled only after general rollout; no provider calls on render. */
export async function checkoutPublicProducts(alias:string,productIds:readonly string[]):Promise<string[]>{
 if(nativeSingleCatalogEnabled(alias)){
  try{const db=createAdminClient();const [binding,r]=await Promise.all([bindingForAlias(db,alias),db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()]);if(!binding||r.error)return [];return [...new Set(productIds)].slice(0,WHOP_MIRROR_MAX).filter(id=>!!checkoutTuple(r.data,id))}catch{return []}
 }
 if(process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT!=='true'||!singleCodeGeneralEnabled()||!checkoutSingleEnabled(alias))return [];
 try{const db=createAdminClient();const [binding,r]=await Promise.all([bindingForAlias(db,alias),db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()]);if(!binding||r.error)return [];return [...new Set(productIds)].slice(0,60).filter(id=>!!checkoutTuple(r.data,id))}catch{return []}
}
