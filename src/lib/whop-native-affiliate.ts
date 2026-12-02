import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {parseClaimLink} from './whop-affiliate-claim'
import {verifiedPhysicalVariant,type CheckoutExpected} from './whop-affiliate-checkout-contract'
const PROD=/^prod_[A-Za-z0-9]{1,80}$/, PLAN=/^plan_[A-Za-z0-9]{1,80}$/, USER=/^user_[A-Za-z0-9]{1,80}$/, ENROLL=/^apaf_[A-Za-z0-9]{1,80}$/
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CODE=/^[A-Za-z0-9-]{1,80}$/, SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const id=(x:unknown,r:RegExp):x is string=>typeof x==='string'&&r.test(x)
const revision=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<1_000_000_000
/** Internal only. Must be assembled from authenticated owner consent and independent reviewed product/identity records, never a request body. */
export type NativeAffiliateExpected={
 ownerId:string;consentRevision:number;consentGranted:true;claimRevision:number;claimState:'pendiente'|'revisada';
 productId:string;variantId:string;productSlug:string;priceARS:string;identityId:string;username:string;claimedCode:string;
}
export function validNativeExpected(e:NativeAffiliateExpected):boolean{
 return !!e&&id(e.ownerId,UUID)&&revision(e.consentRevision)&&e.consentGranted===true&&revision(e.claimRevision)&&['pendiente','revisada'].includes(e.claimState)&&id(e.productId,PROD)&&id(e.variantId,PLAN)&&id(e.identityId,USER)&&id(e.username,CODE)&&id(e.claimedCode,CODE)&&id(e.productSlug,SLUG)&&e.productSlug.length<=150&&typeof e.priceARS==='string'&&/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2}0{0,4})?$/.test(e.priceARS)&&Number(e.priceARS)>0
}
/** Native URL is user-submitted evidence, not an authorization or proof that its code maps to the Whop identity. */
export function nativeLinkMatches(raw:unknown,e:NativeAffiliateExpected):boolean{
 if(!validNativeExpected(e))return false
 const link=parseClaimLink(raw);return link?.productSlug===e.productSlug&&link.code===e.claimedCode&&(raw===`https://whop.com/mujerblack/${e.productSlug}?a=${e.claimedCode}`||raw===`https://whop.com/mujerblack/${e.productSlug}/?a=${e.claimedCode}`)
}
export function exactNativeProduct(raw:unknown,url:unknown,e:NativeAffiliateExpected):boolean{
 if(!nativeLinkMatches(url,e))return false
 const p=obj(raw),account=obj(p?.account),claim=parseClaimLink(url)
 if(!p||!claim||p.id!==e.productId||p.route!==e.productSlug||account?.id!==WHOP_EXPECTED_BUSINESS||account.route!=='mujerblack'||p.visibility!=='visible'||!Array.isArray(p.variants)||p.variants.length>100)return false
 const variants=p.variants.map(obj).filter(x=>x?.id===e.variantId)
 const expected:CheckoutExpected={accountId:WHOP_EXPECTED_BUSINESS,productId:e.productId,variantId:e.variantId,priceARS:e.priceARS,affiliateCode:claim.code,identityId:e.identityId,username:e.username}
 return variants.length===1&&verifiedPhysicalVariant(variants[0],expected)
}
export const NATIVE_AFFILIATE_PAGE_SIZE=20
export const NATIVE_AFFILIATE_MAX_PAGES=5
type Row={id:string;identityId:string;username:string;productId:string;status:'active'|'archived'}
export type AffiliatePage={rows:Row[];next:string|null;total:number|null}
/** Projection ignores every nonessential provider field; especially email/name/rewards. */
export function parseAffiliatePage(raw:unknown,secret?:string):AffiliatePage|null{
 const root=obj(raw),p=obj(root?.page_info)
 if(!root||!p||!Array.isArray(root.data)||root.data.length>NATIVE_AFFILIATE_PAGE_SIZE||typeof p.has_next_page!=='boolean')return null
 const safe=(x:unknown):x is string=>typeof x==='string'&&x.length<=512&&x.length>0&&!/[\u0000-\u001f\u007f]/.test(x)&&(!secret||!x.includes(secret))
 if(p.has_next_page&&(!root.data.length||!safe(p.end_cursor)))return null
 const total=root.total_count===null?null:typeof root.total_count==='number'&&Number.isSafeInteger(root.total_count)&&root.total_count>=0?root.total_count:undefined
 if(total===undefined)return null
 const rows:Row[]=[]
 for(const x of root.data){
  const r=obj(x),u=obj(r?.user),product=obj(r?.product)
  if(!r||!u||!product||!id(r.id,ENROLL)||!id(u.id,USER)||!id(u.username,CODE)||!id(product.id,PROD)||!safe(r.id)||!safe(u.id)||!safe(u.username)||!safe(product.id)||r.status!=='active'&&r.status!=='archived')return null
  rows.push({id:r.id,identityId:u.id,username:u.username,productId:product.id,status:r.status})
 }
 if(new Set(rows.map(x=>x.id)).size!==rows.length)return null
 return {rows,next:p.has_next_page?p.end_cursor as string:null,total}
}
export function exactNativeEnrollment(rows:readonly Row[],e:NativeAffiliateExpected):string|null{
 if(!validNativeExpected(e))return null
 const hits=rows.filter(r=>r.identityId===e.identityId&&r.productId===e.productId)
 return hits.length===1&&hits[0].username===e.username&&hits[0].status==='active'&&id(hits[0].id,ENROLL)?hits[0].id:null
}
/** The native link's code-to-identity binding is NOT documented by this API. It remains commercially blocked even after successful active enrollment and product readback. */
export const nativeAffiliateCommercialAvailable=():false=>false
