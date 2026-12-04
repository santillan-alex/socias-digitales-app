import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {mirrorSnapshot,mirrorId,type MirrorPrivate} from './whop-public-catalog'
import type {BoundAffiliate} from './whop-single-affiliate'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const CID=/^ch_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/
export type CheckoutTuple={sellerId:string;productId:string;variantId:string;productUrl:string;priceARS:string}
export type ProviderCheckout={id:string;url:string}
export function parseCheckoutBuy(x:unknown):{productId:string}|null{return obj(x)&&Object.keys(x).join(',')==='productId'&&mirrorId(x.productId)?{productId:x.productId}:null}
export function checkoutTuple(raw:unknown,productId:string,now=Date.now()):CheckoutTuple|null{
 const s=mirrorSnapshot(raw,now)
 if(!s||s.publico.estado!=='lista'||!obj(raw)||!Array.isArray(raw.items)||!mirrorId(productId))return null
 const p=(raw.items as MirrorPrivate[]).find(x=>x.productId===productId)
 return p?.productoUrl&&p.agotado!==true?{sellerId:WHOP_EXPECTED_BUSINESS,productId,variantId:p.variantId,productUrl:p.productoUrl,priceARS:p.priceARS}:null
}
/** Render-only: validate the fresh snapshot once for the entire set of cards.
 * This returns IDs, never destinations, and does not cache any authorization.
 * Each explicit purchase still executes the separate full checkoutTuple check. */
export function checkoutProductIds(raw:unknown,productIds:readonly string[],limit:number,now=Date.now()):string[]{
 const s=mirrorSnapshot(raw,now)
 if(!s||s.publico.estado!=='lista'||!obj(raw)||!Array.isArray(raw.items))return []
 const available=new Set((raw.items as MirrorPrivate[]).filter(p=>p.agotado!==true&&Boolean(p.productoUrl)).map(p=>p.productId))
 return [...new Set(productIds)].slice(0,limit).filter(id=>available.has(id))
}
export function isCurrentBuyable(tuple:CheckoutTuple,product:unknown,variant:unknown,requireGlobalProgram=true):boolean{
 if(tuple.sellerId!==WHOP_EXPECTED_BUSINESS||!obj(product)||!obj(variant)||!obj(product.account)||!obj(variant.account)||!obj(variant.product))return false
 if(product.id!==tuple.productId||product.account.id!==tuple.sellerId||product.visibility!=='visible'||typeof product.route!=='string'||tuple.productUrl!=='https://whop.com/mujerblack/'+product.route||!obj(product.default_variant)||product.default_variant.id!==tuple.variantId)return false
 if(requireGlobalProgram&&(product.global_affiliate_status!=='enabled'||typeof product.global_affiliate_percentage!=='number'||!Number.isFinite(product.global_affiliate_percentage)||product.global_affiliate_percentage<=0))return false
 return variant.id===tuple.variantId&&variant.account.id===tuple.sellerId&&variant.product.id===tuple.productId&&variant.visibility==='visible'&&variant.release_method==='buy_now'&&variant.billing_type==='one_time'&&variant.currency==='ars'&&typeof variant.initial_price==='number'&&Number.isFinite(variant.initial_price)&&variant.initial_price===Number(tuple.priceARS)&&variant.unlimited_stock===false&&typeof variant.stock==='number'&&Number.isSafeInteger(variant.stock)&&variant.stock>0
}
/** Official Whop product route plus the literal, verified affiliate code.
 * The caller must independently verify current product authorization first. */
export function personalNativeProductURL(tuple:CheckoutTuple,binding:BoundAffiliate):string|null{
 if(tuple.sellerId!==WHOP_EXPECTED_BUSINESS||binding.sellerId!==tuple.sellerId||!/^[A-Za-z0-9-]{1,80}$/.test(binding.code)||
   !/^https:\/\/whop\.com\/mujerblack\/[a-z0-9][a-z0-9-]{0,159}$/.test(tuple.productUrl))return null
 const url=new URL(tuple.productUrl);url.searchParams.set('a',binding.code);return url.href
}
/** Accept only the direct URL returned on the verified live variant, not a constructed product/cart link. */
export function generalDirectVariantURL(tuple:CheckoutTuple,variant:unknown):string|null{
 if(tuple.sellerId!==WHOP_EXPECTED_BUSINESS||!PLAN.test(tuple.variantId)||!obj(variant)||variant.id!==tuple.variantId||!obj(variant.account)||variant.account.id!==tuple.sellerId||!obj(variant.product)||variant.product.id!==tuple.productId||typeof variant.purchase_url!=='string'||!/^https:\/\/whop\.com\/mujerblack\/[a-z0-9][a-z0-9-]{0,159}$/.test(tuple.productUrl))return null
 const slug=tuple.productUrl.slice('https://whop.com/mujerblack/'.length),plan=tuple.variantId
 const direct=['https://whop.com/'+slug+'/checkout/'+plan,tuple.productUrl+'/checkout/'+plan,'https://whop.com/checkout/'+plan]
 return direct.some(u=>variant.purchase_url===u||variant.purchase_url===u+'/')?variant.purchase_url:null
}
export function verifiedCheckoutResponse(raw:unknown,tuple:CheckoutTuple,binding:BoundAffiliate):ProviderCheckout|null{
 if(tuple.sellerId!==WHOP_EXPECTED_BUSINESS||binding.sellerId!==tuple.sellerId||!PLAN.test(tuple.variantId)||!obj(raw)||raw.account_id!==tuple.sellerId||raw.affiliate_code!==binding.code||raw.mode!=='payment'||!obj(raw.variant)||raw.variant.id!==tuple.variantId||raw.variant.visibility!=='visible'||raw.variant.billing_type!=='one_time'||raw.variant.release_method!=='buy_now'||raw.variant.currency!=='ars'||typeof raw.variant.initial_price!=='number'||!Number.isFinite(raw.variant.initial_price)||raw.variant.initial_price!==Number(tuple.priceARS)||typeof raw.id!=='string'||!CID.test(raw.id)||typeof raw.purchase_url!=='string')return null
 return raw.purchase_url==='https://whop.com/checkout/'+raw.id||raw.purchase_url==='https://whop.com/checkout/'+raw.id+'/'?{id:raw.id,url:raw.purchase_url}:null
}
export function checkoutConfigKeyParts(t:CheckoutTuple,b:BoundAffiliate){return JSON.stringify(['whop-single-checkout-v1',t.sellerId,t.productId,t.variantId,b.affiliateId,b.userId,b.code])}
