import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
export const CONSENT_WHOP_LINK_VERSION=1
export type ClaimState='pendiente'|'revisada'|'rechazada'|'retirada'
export type AffiliateClaim={code:string|null;productSlug:string|null;revision:number;state:ClaimState}
export type ClaimInput={kind:'submit';url:string;consentVersion:1;expected:number|null}|{kind:'withdraw';expected:number}
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:Record<string,unknown>,s:string)=>Object.keys(x).sort().join(',')===s
const rev=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<1_000_000_000
const code=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x)
const slug=(x:unknown):x is string=>typeof x==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x)&&x.length<=150

/** Parses only a known observed link shape as untrusted evidence. This does NOT verify its owner, commission or validity. Never dereference it. */
export function parseClaimLink(raw:unknown):{code:string;productSlug:string}|null{
 if(typeof raw!=='string'||raw.length>300||/[\s\u0000-\u001f\u007f]/.test(raw))return null
 try{
  const u=new URL(raw),match=/^\/mujerblack\/([a-z0-9-]+)\/?$/.exec(u.pathname),a=u.searchParams.get('a')
  if(u.origin!=='https://whop.com'||u.username||u.password||u.hash||!match||!slug(match[1])||!code(a)||u.search!=='?a='+a)return null
  return {code:a,productSlug:match[1]}
 }catch{return null}
}
export function parseClaimInput(raw:unknown):ClaimInput|null{
 if(!obj(raw))return null
 if(raw.kind==='submit'&&keys(raw,'consentVersion,expected,kind,url')&&raw.consentVersion===CONSENT_WHOP_LINK_VERSION&&(raw.expected===null||rev(raw.expected))&&typeof raw.url==='string'&&parseClaimLink(raw.url))return {kind:'submit',url:raw.url,consentVersion:1,expected:raw.expected}
 if(raw.kind==='withdraw'&&keys(raw,'expected,kind')&&rev(raw.expected))return {kind:'withdraw',expected:raw.expected}
 return null
}
export function parseClaimReview(raw:unknown):{expected:number;decision:'revisada'|'rechazada'}|null{
 return obj(raw)&&keys(raw,'decision,expected')&&rev(raw.expected)&&(raw.decision==='revisada'||raw.decision==='rechazada')?{expected:raw.expected,decision:raw.decision}:null
}
export function claimDto(row:unknown,ownerId:string):AffiliateClaim|null{
 if(!obj(row)||row.owner_id!==ownerId||row.seller_id!==WHOP_EXPECTED_BUSINESS||!rev(row.revision)||!['pendiente','revisada','rechazada','retirada'].includes(String(row.state))||row.consent_version!==1)return null
 if(row.state==='retirada')return row.claimed_code===null&&row.claimed_product_slug===null?{code:null,productSlug:null,revision:row.revision,state:'retirada'}:null
 if(!code(row.claimed_code)||!slug(row.claimed_product_slug))return null
 return {code:row.claimed_code,productSlug:row.claimed_product_slug,revision:row.revision,state:row.state as ClaimState}
}
/** No user-submitted link or Flor review can authorize a purchase link. */
export const claimCanPublishCheckout=(_claim:AffiliateClaim|null):false=>false
