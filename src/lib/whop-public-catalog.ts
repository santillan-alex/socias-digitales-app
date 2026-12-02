import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {whopFotoPublica} from './whop-photo'
import {fotoSociasPathValida} from './whop-photo-fallback'
import type {InventoryRow,InventoryResult} from './whop-inventory'
export const WHOP_MIRROR_KEY='mujerblack'
export const WHOP_MIRROR_MAX=60
export const WHOP_MIRROR_TTL=48*60*60*1000
const PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/,PRICE=/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2}0{0,4})?$/
const textSafe=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160&&s.trim()===s&&!/[\u0000-\u001f\u007f-\u009f]/.test(s)
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export type MirrorItem={id:string;nombre:string;precioARS:string;categoria:'carteras'|'maquillaje'|'otras';foto:'pendiente'|'disponible';fotoUrl?:string;fotoSociasUrl?:string;productoUrl?:string}
export type MirrorPrivate={productId:string;variantId:string;title:string;priceARS:string;fotoUrl?:string;productoUrl?:string}
export type MirrorPublic={estado:'lista';productos:MirrorItem[];consultadoEn:string|null}|{estado:'error';productos:[];consultadoEn:null}
export const EMPTY_MIRROR:MirrorPublic={estado:'lista',productos:[],consultadoEn:null}
const invalid=():MirrorPublic=>({estado:'error',productos:[],consultadoEn:null})
export function mirrorId(x:unknown):x is string{return typeof x==='string'&&PROD.test(x)}
export function mirrorRevision(x:unknown):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=1&&x<1_000_000_000}
function validPrice(x:unknown):x is string{return typeof x==='string'&&PRICE.test(x)&&Number(x)>0}
export function enlaceProductoWhop(x:unknown):x is string{return typeof x==='string'&&/^https:\/\/whop\.com\/mujerblack\/[a-z0-9][a-z0-9-]{0,159}$/.test(x)}
function privateRow(x:unknown):x is MirrorPrivate{return obj(x)&&Object.keys(x).every(k=>['priceARS','productId','title','variantId','fotoUrl','productoUrl'].includes(k))&&(x.fotoUrl===undefined||typeof x.fotoUrl==='string'&&typeof x.productId==='string'&&whopFotoPublica(x.fotoUrl,undefined,x.productId)===x.fotoUrl)&&(x.productoUrl===undefined||enlaceProductoWhop(x.productoUrl))&&mirrorId(x.productId)&&typeof x.variantId==='string'&&PLAN.test(x.variantId)&&textSafe(x.title)&&validPrice(x.priceARS)}
function distinct(rows:MirrorPrivate[]){return new Set(rows.map(x=>x.productId)).size===rows.length&&new Set(rows.map(x=>x.variantId)).size===rows.length}
export function parseMirrorSelection(input:unknown):{revision:number|null;ids:string[]}|null{
 if(!obj(input)||Object.keys(input).sort().join(',')!=='confirmado,ids,revision'||input.confirmado!==true||input.revision!==null&&!mirrorRevision(input.revision)||!Array.isArray(input.ids)||input.ids.length<1||input.ids.length>WHOP_MIRROR_MAX||!input.ids.every(mirrorId)||new Set(input.ids).size!==input.ids.length)return null
 return {revision:input.revision as number|null,ids:input.ids}
}
export function mirrorSelection(inventory:InventoryResult,ids:string[]):MirrorPrivate[]|null{
 if(inventory.estado!=='lista'||inventory.cuenta!==WHOP_EXPECTED_BUSINESS||!ids.length||ids.length>WHOP_MIRROR_MAX||new Set(ids).size!==ids.length)return null
 const byId=new Map(inventory.productos.map(p=>[p.productoId,p]))
 const rows=ids.map(id=>{const p=byId.get(id) as InventoryRow|undefined;return p&&p.varianteId&&p.precioARS?{productId:p.productoId,variantId:p.varianteId,title:p.titulo,priceARS:p.precioARS,...(p.fotoUrl?{fotoUrl:p.fotoUrl}:{}),...(p.productoUrl?{productoUrl:p.productoUrl}:{})}:null})
 return rows.every(privateRow)&&distinct(rows)?rows:null
}
export function mirrorCategory(title:string):MirrorItem['categoria']{
 const t=title.toLocaleLowerCase('es')
 if(/\b(cartera|mochila|billetera|bolso)\b/.test(t))return 'carteras'
 if(/\b(labial|labios|makeup|lip|mascara|complexion|gloss|cosmeticos)\b/.test(t))return 'maquillaje'
 return 'otras'
}
export function mirrorSnapshot(raw:unknown,now=Date.now()):{revision:number;ids:string[];publico:MirrorPublic}|null{
 if(!obj(raw)||raw.key!==WHOP_MIRROR_KEY||!mirrorRevision(raw.revision)||typeof raw.observed_at!=='string'||!Array.isArray(raw.items)||raw.items.length<1||raw.items.length>WHOP_MIRROR_MAX||!raw.items.every(privateRow)||!distinct(raw.items))return null
 const at=Date.parse(raw.observed_at);if(!Number.isFinite(at)||at>now+60000)return null
 const publico:MirrorPublic=now-at>WHOP_MIRROR_TTL?invalid():{estado:'lista',consultadoEn:raw.observed_at,productos:raw.items.map(x=>({id:x.productId,nombre:x.title,precioARS:x.priceARS,categoria:mirrorCategory(x.title),foto:x.fotoUrl?'disponible':'pendiente',...(x.fotoUrl?{fotoUrl:x.fotoUrl}:{}),...(x.productoUrl?{productoUrl:x.productoUrl}:{})}))}
 return {revision:raw.revision,ids:raw.items.map(x=>x.productId),publico}
}
export function esMirrorPublico(x:unknown):x is MirrorPublic{
 if(!obj(x)||Object.keys(x).sort().join(',')!=='consultadoEn,estado,productos'||!Array.isArray(x.productos)||x.productos.length>WHOP_MIRROR_MAX)return false
 if(x.estado==='error')return x.consultadoEn===null&&!x.productos.length
 if(x.estado!=='lista'||(x.consultadoEn===null?x.productos.length!==0:typeof x.consultadoEn!=='string'||!Number.isFinite(Date.parse(x.consultadoEn))))return false
 return x.productos.every(p=>obj(p)&&Object.keys(p).every(k=>['categoria','foto','id','nombre','precioARS','fotoUrl','fotoSociasUrl','productoUrl'].includes(k))&&(p.productoUrl===undefined||enlaceProductoWhop(p.productoUrl))&&mirrorId(p.id)&&textSafe(p.nombre)&&validPrice(p.precioARS)&&['carteras','maquillaje','otras'].includes(String(p.categoria))&&(p.fotoUrl===undefined||typeof p.fotoUrl==='string'&&whopFotoPublica(p.fotoUrl,undefined,p.id)===p.fotoUrl)&&(p.fotoSociasUrl===undefined||fotoSociasPathValida(p.fotoSociasUrl,p.id))&&(p.foto==='pendiente'&&p.fotoUrl===undefined&&p.fotoSociasUrl===undefined||p.foto==='disponible'&&(p.fotoUrl!==undefined||p.fotoSociasUrl!==undefined)))&&new Set(x.productos.map(p=>p.id)).size===x.productos.length
}
export const formatearARS=(n:string)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2,minimumFractionDigits:0}).format(Number(n))
