import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
export type CheckoutExpected={accountId:string;productId:string;variantId:string;priceARS:string;affiliateCode:string;identityId:string;username:string}
const PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/,USER=/^user_[A-Za-z0-9]{1,80}$/,AFF=/^apaf_[A-Za-z0-9]{1,80}$/,CHECKOUT=/^ch_[A-Za-z0-9]{1,80}$/,CODE=/^[A-Za-z0-9-]{1,80}$/
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const id=(x:unknown,r:RegExp):x is string=>typeof x==='string'&&r.test(x)
const cents=(x:unknown):number|null=>{
 if(typeof x!=='string'&&typeof x!=='number')return null
 const m=/^(0|[1-9]\d{0,9})(?:\.(\d{1,2})0{0,4})?$/.exec(String(x))
 if(!m)return null
 const n=Number(m[1])*100+Number((m[2]??'').padEnd(2,'0'))
 return Number.isSafeInteger(n)&&n>0?n:null
}
const expected=(e:CheckoutExpected)=>e.accountId===WHOP_EXPECTED_BUSINESS&&id(e.productId,PROD)&&id(e.variantId,PLAN)&&id(e.identityId,USER)&&id(e.username,CODE)&&id(e.affiliateCode,CODE)&&cents(e.priceARS)!==null
/** Provider enrollment is separate from ownership of a native affiliate code, which the caller must already prove. */
export function exactActiveEnrollment(completeRows:readonly unknown[],e:CheckoutExpected):boolean{
 if(!expected(e))return false
 const hits=completeRows.map(obj).filter(x=>obj(x?.user)?.id===e.identityId&&obj(x?.product)?.id===e.productId)
 return hits.length===1&&id(hits[0]?.id,AFF)&&hits[0]?.status==='active'&&obj(hits[0]?.user)?.username===e.username
}
export function verifiedPhysicalVariant(raw:unknown,e:CheckoutExpected):boolean{
 const v=obj(raw),price=obj(v?.initial_price_due)
 return expected(e)&&v?.id===e.variantId&&obj(v.account)?.id===e.accountId&&obj(v.product)?.id===e.productId&&v.visibility==='visible'&&v.billing_type==='one_time'&&v.release_method==='buy_now'&&v.currency==='ars'&&price?.currency==='ars'&&cents(price.amount)===cents(e.priceARS)&&v.unlimited_stock===false&&typeof v.stock==='number'&&Number.isSafeInteger(v.stock)&&v.stock>0
}
/** Strict Whop-documented purchase URL forms; no supplied redirect or arbitrary domain. */
function verifiedCheckoutUrl(raw:unknown,variantId:string,configurationId:string):string|null{
 if(typeof raw!=='string'||raw.length>512||/[\s\u0000-\u001f\u007f]/.test(raw))return null
 try{
  const u=new URL(raw)
  if(u.origin!=='https://whop.com'||u.username||u.password||u.hash)return null
  if(u.pathname===`/checkout/${configurationId}/`&&!u.search)return raw
  if(u.pathname===`/checkout/${variantId}/`&&u.search===`?session=${configurationId}`)return raw
  return null
 }catch{return null}
}
/** Call only on provider-authenticated response to creation, independently verify GET readback. */
export function checkoutReceipt(raw:unknown,e:CheckoutExpected):{id:string;purchaseUrl:string}|null{
 const c=obj(raw),v=obj(c?.variant)
 if(!expected(e)||!c||!id(c.id,CHECKOUT)||c.account_id!==e.accountId||c.mode!=='payment'||c.affiliate_code!==e.affiliateCode||!v||v.id!==e.variantId||v.visibility!=='visible'||v.billing_type!=='one_time'||v.release_method!=='buy_now'||v.currency!=='ars'||cents(v.initial_price)!==cents(e.priceARS)||c.redirect_url!==null)return null
 const url=verifiedCheckoutUrl(c.purchase_url,e.variantId,c.id)
 return url?{id:c.id,purchaseUrl:url}:null
}
export function confirmedCheckout(created:unknown,retrieved:unknown,e:CheckoutExpected){
 const a=checkoutReceipt(created,e),b=checkoutReceipt(retrieved,e)
 return a&&b&&a.id===b.id&&a.purchaseUrl===b.purchaseUrl?b:null
}
