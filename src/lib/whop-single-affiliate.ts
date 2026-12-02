import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {mirrorSnapshot,mirrorId,type MirrorPrivate} from './whop-public-catalog'
import {nativeProductLink} from './whop-personal-native-links'
import {idReto,versionReto} from './reto-catalogo'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:Record<string,unknown>,k:string)=>Object.keys(x).sort().join(',')===k
const CODE=/^[A-Za-z0-9-]{1,80}$/,AFF=/^aff_[A-Za-z0-9]{1,80}$/,USER=/^user_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/
export type SingleProof={productId:string;variantId:string;url:string}
export type SingleReference={reference:string;code:string}
export function parseSingleReference(x:unknown):SingleReference|null{
 if(typeof x!=='string'||x.length>300||x.trim()!==x)return null
 if(CODE.test(x))return {reference:x,code:x}
 const p=nativeProductLink(x),code=p?new URL(p.url).searchParams.get('a'):null
 return code&&CODE.test(code)?{reference:x,code}:null
}
/** Paste-friendly input: only trim accidental surrounding whitespace; canonical URL validation stays strict. */
export function parseSingleReferenceInput(x:unknown):SingleReference|null{return typeof x==='string'&&x.length<=320?parseSingleReference(x.trim()):null}
export const codeFromNativeLink=(url:unknown):string|null=>nativeProductLink(url)?parseSingleReference(url)?.code??null:null
export type SingleCodeInput={action:'submit';expected:number|null;consentVersion:2;reference:string}|{action:'withdraw';expected:number}
export function parseSingleCodeInput(x:unknown):SingleCodeInput|null{
 if(!obj(x))return null
 if(x.action==='withdraw'&&keys(x,'action,expected')&&versionReto(x.expected))return {action:'withdraw',expected:x.expected}
 if(x.action!=='submit'||!keys(x,'action,consentVersion,expected,reference')||x.consentVersion!==2||x.expected!==null&&!versionReto(x.expected))return null
 const ref=parseSingleReferenceInput(x.reference);if(!ref)return null
 return {action:'submit',expected:x.expected as number|null,consentVersion:2,reference:ref.reference}
}
export type BoundAffiliate={sellerId:string;affiliateId:string;userId:string;code:string}
export function exactAffiliateFromProvider(raw:unknown,code:string):BoundAffiliate|null{
 if(!CODE.test(code)||!obj(raw)||!Array.isArray(raw.data)||raw.data.length>20||!obj(raw.page_info)||raw.page_info.has_next_page!==false)return null
 const exact=raw.data.filter(x=>obj(x)&&obj(x.user)&&x.user.username===code)
 if(exact.length!==1)return null
 const r=exact[0]
 return obj(r.company)&&r.company.id===WHOP_EXPECTED_BUSINESS&&r.status==='active'&&typeof r.id==='string'&&AFF.test(r.id)&&typeof r.user.id==='string'&&USER.test(r.user.id)?{sellerId:WHOP_EXPECTED_BUSINESS,affiliateId:r.id,userId:r.user.id,code}:null
}
export function validateReferenceInSnapshot(reference:unknown,rawSnapshot:unknown,now=Date.now()):{snapshotRevision:number;proof:SingleProof}|null{
 const link=nativeProductLink(reference),valid=mirrorSnapshot(rawSnapshot,now)
 if(!link||!valid||valid.publico.estado!=='lista'||!obj(rawSnapshot)||!Array.isArray(rawSnapshot.items))return null
 const matching=(rawSnapshot.items as MirrorPrivate[]).filter(p=>p.productoUrl===link.productUrl)
 if(matching.length!==1)return null
 return {snapshotRevision:valid.revision,proof:{productId:matching[0].productId,variantId:matching[0].variantId,url:link.url}}
}
export type SingleCodeState='pendiente'|'revisada'|'rechazada'|'retirada'
export type SingleCodeRecord={ownerId:string;state:SingleCodeState;revision:number;showcaseRevision:number;reference:SingleReference|null;binding:BoundAffiliate|null}
export function singleCodeReviewInput(x:unknown):{ownerId:string;expected:number;decision:'revisada'|'rechazada'}|null{
 return obj(x)&&keys(x,'confirmed,decision,expected,ownerId')&&x.confirmed===true&&idReto(x.ownerId)&&versionReto(x.expected)&&(x.decision==='revisada'||x.decision==='rechazada')?{ownerId:x.ownerId,expected:x.expected,decision:x.decision}:null
}
export function singleCodeDto(x:unknown,ownerId:string):SingleCodeRecord|null{
 if(!obj(x)||x.owner_id!==ownerId||!idReto(ownerId)||x.seller_id!==WHOP_EXPECTED_BUSINESS||x.consent_version!==2||!versionReto(x.revision)||!versionReto(x.showcase_revision)||!['pendiente','revisada','rechazada','retirada'].includes(String(x.state)))return null
 const base={ownerId,state:x.state as SingleCodeState,revision:x.revision,showcaseRevision:x.showcase_revision}
 if(x.state==='retirada')return x.code===null&&x.reference===null&&x.affiliate_id===null&&x.whop_user_id===null?{...base,reference:null,binding:null}:null
 const ref=parseSingleReference(x.reference);if(!ref||ref.code!==x.code)return null
 if(x.state==='revisada'){
  if(typeof x.affiliate_id!=='string'||!AFF.test(x.affiliate_id)||typeof x.whop_user_id!=='string'||!USER.test(x.whop_user_id))return null
  return {...base,reference:ref,binding:{sellerId:WHOP_EXPECTED_BUSINESS,affiliateId:x.affiliate_id,userId:x.whop_user_id,code:ref.code}}
 }
 return x.affiliate_id===null&&x.whop_user_id===null?{...base,reference:ref,binding:null}:null
}
/** A provider-native manifest is not a guessed URL: must come from a supported provider-owned source.
 * No such bulk endpoint is documented today; the adapter remains hard-closed. */
export function projectVerifiedNativeManifest(binding:BoundAffiliate,manifest:unknown,rawSnapshot:unknown,now=Date.now()):Record<string,string>{
 const s=mirrorSnapshot(rawSnapshot,now)
 if(binding.sellerId!==WHOP_EXPECTED_BUSINESS||!AFF.test(binding.affiliateId)||!USER.test(binding.userId)||!CODE.test(binding.code)||!s||s.publico.estado!=='lista'||!obj(rawSnapshot)||!Array.isArray(rawSnapshot.items)||!obj(manifest)||manifest.sellerId!==binding.sellerId||manifest.affiliateId!==binding.affiliateId||manifest.userId!==binding.userId||manifest.code!==binding.code||!Array.isArray(manifest.assets)||manifest.assets.length>60)return {}
 const rows=rawSnapshot.items as MirrorPrivate[],out:Record<string,string>={}
 for(const a of manifest.assets){
  if(!obj(a)||!mirrorId(a.productId)||typeof a.variantId!=='string'||!PLAN.test(a.variantId)||typeof a.url!=='string'||codeFromNativeLink(a.url)!==binding.code||out[a.productId])return {}
  const p=rows.find(x=>x.productId===a.productId&&x.variantId===a.variantId)
  if(!p||nativeProductLink(a.url)?.productUrl!==p.productoUrl)return {}
  out[a.productId]=a.url
 }
 return out
}
export const automaticAffiliateCheckoutAvailable=()=>false
