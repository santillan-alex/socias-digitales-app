import {enlaceProductoWhop,esMirrorPublico,mirrorId,WHOP_MIRROR_MAX,type MirrorPublic} from './whop-public-catalog'
import {idReto,versionReto} from './reto-catalogo'
export const NATIVE_CONSENT_VERSION=1
export const NATIVE_LINK_MAX=WHOP_MIRROR_MAX
export const NATIVE_PASTE_MAX=100000
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:Record<string,unknown>,v:string)=>Object.keys(x).sort().join(',')===v
export function nativeProductLink(x:unknown):{url:string;productUrl:string}|null{
 if(typeof x!=='string'||x.length>300||/[\s\u0000-\u001f\u007f]/.test(x))return null
 const m=/^(https:\/\/whop\.com\/mujerblack\/[a-z0-9][a-z0-9-]{0,159})\/?\?a=([A-Za-z0-9-]{1,80})$/.exec(x)
 return m&&enlaceProductoWhop(m[1])?{url:x,productUrl:m[1]}:null
}
export function matchesNativeMirror(productId:unknown,url:unknown,mirror:unknown):boolean{
 const e=nativeProductLink(url)
 return !!e&&mirrorId(productId)&&esMirrorPublico(mirror)&&mirror.estado==='lista'&&mirror.productos.filter(p=>p.productoUrl===e.productUrl).length===1&&mirror.productos.some(p=>p.id===productId&&p.productoUrl===e.productUrl)
}
export type NativeLinkState='pendiente'|'aprobada'|'rechazada'|'retirada'
export type NativeLink={productId:string;url:string|null;state:NativeLinkState;revision:number;showcaseRevision:number}
export type NativeLinkInput={action:'submit';productId:string;url:string;expected:number|null;consentVersion:1}|{action:'withdraw';productId:string;expected:number}
export function nativeLinkInput(x:unknown):NativeLinkInput|null{
 if(!obj(x)||!mirrorId(x.productId))return null
 if(x.action==='submit'&&keys(x,'action,consentVersion,expected,productId,url')&&x.consentVersion===1&&(x.expected===null||versionReto(x.expected))&&nativeProductLink(x.url)&&typeof x.url==='string')return {action:'submit',productId:x.productId,url:x.url,expected:x.expected,consentVersion:1}
 if(x.action==='withdraw'&&keys(x,'action,expected,productId')&&versionReto(x.expected))return {action:'withdraw',productId:x.productId,expected:x.expected}
 return null
}
export function nativeReviewInput(x:unknown):{ownerId:string;productId:string;expected:number;decision:'aprobada'|'rechazada'}|null{
 return obj(x)&&keys(x,'confirmed,decision,expected,ownerId,productId')&&x.confirmed===true&&idReto(x.ownerId)&&mirrorId(x.productId)&&versionReto(x.expected)&&(x.decision==='aprobada'||x.decision==='rechazada')?{ownerId:x.ownerId,productId:x.productId,expected:x.expected,decision:x.decision}:null
}
export function nativeLinkDto(x:unknown,ownerId:string):NativeLink|null{
 if(!obj(x)||x.owner_id!==ownerId||!mirrorId(x.product_id)||!versionReto(x.revision)||!versionReto(x.showcase_revision)||x.consent_version!==1||!['pendiente','aprobada','rechazada','retirada'].includes(String(x.state)))return null
 if(x.state==='retirada'?x.native_url!==null:!nativeProductLink(x.native_url))return null
 return {productId:x.product_id,url:x.native_url as string|null,state:x.state as NativeLinkState,revision:x.revision,showcaseRevision:x.showcase_revision}
}
/** Only manually owner-submitted and reviewed link; never asserts provider identity or sale attribution. */
export function projectNativeLinks(rows:readonly NativeLink[],mirror:MirrorPublic,showcaseRevision:number):Record<string,string>{
 const out:Record<string,string>={}
 if(!versionReto(showcaseRevision)||!esMirrorPublico(mirror)||mirror.estado!=='lista'||new Set(rows.map(r=>r.productId)).size!==rows.length)return out
 if(new Set(rows.filter(r=>r.state==='aprobada'&&r.showcaseRevision===showcaseRevision&&matchesNativeMirror(r.productId,r.url,mirror)).map(r=>nativeLinkCode(r.url))).size>1)return out
 for(const r of rows)if(r.state==='aprobada'&&r.showcaseRevision===showcaseRevision&&typeof r.url==='string'&&matchesNativeMirror(r.productId,r.url,mirror))out[r.productId]=r.url
 return out
}

/** Import only literal owner-copied links. Never generate links from a referral code. */
export function nativeLinkCode(url:unknown):string|null{
 const parsed=nativeProductLink(url)
 return parsed?parsed.url.slice(parsed.url.lastIndexOf('?a=')+3):null
}
export function parseNativeLinkBatch(raw:unknown,products:readonly {id:string;productUrl?:string}[]):Array<{productId:string;url:string}>|null{
 if(typeof raw!=='string'||raw.length>NATIVE_PASTE_MAX)return null
 // Clipboard table text may contain names/prices. Only complete literal URL tokens qualify;
 // malformed/foreign URL-like tokens are rejected, never trimmed or interpreted as links.
 const urls=raw.trim().split(/\s+/).filter(x=>/[:][/][/]|www\.|whop\.com/i.test(x))
 if(urls.length<1||urls.length>NATIVE_LINK_MAX)return null
 const out:Array<{productId:string;url:string}>=[],used=new Set<string>()
 let code:string|null=null
 for(const url of urls){
  const parsed=nativeProductLink(url),current=nativeLinkCode(url)
  if(!parsed||!current||code!==null&&code!==current)return null
  code=current
  const matches=products.filter(p=>p.productUrl===parsed.productUrl&&mirrorId(p.id))
  if(matches.length!==1||used.has(matches[0].id))return null
  used.add(matches[0].id);out.push({productId:matches[0].id,url})
 }
 return out
}

export function nativeBatchCoverage(products:readonly {id:string;name:string;productUrl?:string}[],rows:readonly NativeLink[],batch:readonly {productId:string;url:string}[]|null,revision:number|null){
 const current=products.filter(p=>mirrorId(p.id)&&enlaceProductoWhop(p.productUrl)&&products.filter(q=>q.productUrl===p.productUrl).length===1)
 const matching=(row:{productId:string;url:string|null})=>current.some(p=>p.id===row.productId&&nativeProductLink(row.url)?.productUrl===p.productUrl)
 const saved=rows.filter(row=>row.showcaseRevision===revision&&(row.state==='pendiente'||row.state==='aprobada')&&matching(row))
 const codeSet=new Set([...saved.map(x=>nativeLinkCode(x.url)),...(batch??[]).map(x=>nativeLinkCode(x.url))])
 const covered=new Set([...saved.map(x=>x.productId),...(batch??[]).map(x=>x.productId)])
 return {total:current.length,saved:saved.length,approved:saved.filter(x=>x.state==='aprobada').length,missing:current.filter(p=>!covered.has(p.id)),mixed:codeSet.size>1}
}
