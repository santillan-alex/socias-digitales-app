import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
/** One allowlisted physical-product pilot. No arbitrary product or account input. */
export const WHOP_PILOT_TITLE='mochila minnie disney'
export const WHOP_PILOT_ROUTE='mochila-minnie-disney'
export const WHOP_PILOT_PUBLIC_URL='https://whop.com/mujerblack/mochila-minnie-disney/'
export const WHOP_PRODUCT_VERSION='2026-11-30'
export const PRODUCT_STATES=['verificado','sin_variante_publica','sin_resultado','resultado_ambiguo','cuenta_no_verificada','no_autorizado','sin_permiso','limite','error'] as const
export type ProductState=typeof PRODUCT_STATES[number]
export type PrecioPublico={importe:string;moneda:string}
export type ProductoWhopPiloto={id:string;varianteId:string|null;precio:PrecioPublico|null}
export type ResultadoWhopProducto={estado:ProductState;cuenta:typeof WHOP_EXPECTED_BUSINESS;producto:ProductoWhopPiloto|null;consultadoEn:string}
const PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/,PRICE=/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/
function obj(v:unknown):Record<string,unknown>|null{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null}
function validId(v:unknown,re:RegExp,secret?:string):v is string{return typeof v==='string'&&re.test(v)&&(!secret||!v.includes(secret))}
function price(v:unknown,secret?:string):PrecioPublico|null{const p=obj(v);if(!p||typeof p.amount!=='string'||!PRICE.test(p.amount)||Number(p.amount)<=0||typeof p.currency!=='string'||!/^[a-z]{3}$/i.test(p.currency)||secret&&[p.amount,p.currency].some(x=>(x as string).includes(secret)))return null;return{importe:p.amount,moneda:p.currency.toUpperCase()}}
export function proyectarProductoPiloto(value:unknown,secret?:string):{estado:ProductState;producto:ProductoWhopPiloto|null}{
 const root=obj(value),page=obj(root?.page_info)
 if(!root||!Array.isArray(root.data)||root.data.length>10||!page||typeof page.has_next_page!=='boolean')return {estado:'error',producto:null}
 if(page.has_next_page)return {estado:'resultado_ambiguo',producto:null}
 const candidates=root.data.map(obj).filter(p=>p&&p.visibility==='visible'&&p.route===WHOP_PILOT_ROUTE&&typeof p.title==='string'&&p.title.trim().toLowerCase()===WHOP_PILOT_TITLE)
 if(candidates.length===0)return {estado:'sin_resultado',producto:null}
 if(candidates.length!==1)return {estado:'resultado_ambiguo',producto:null}
 const p=candidates[0]!,account=obj(p.account)
 if(account?.id!==WHOP_EXPECTED_BUSINESS||!validId(p.id,PROD,secret))return {estado:'cuenta_no_verificada',producto:null}
 const variant=obj(p.default_variant)
 const precio=variant?.visibility==='visible'&&variant.billing_type==='one_time'&&validId(variant.id,PLAN,secret)?price(variant.initial_price,secret):null
 if(!precio||!variant||!validId(variant.id,PLAN,secret))return {estado:'sin_variante_publica',producto:{id:p.id,varianteId:null,precio:null}}
 return {estado:'verificado',producto:{id:p.id,varianteId:variant.id,precio}}
}
export function esResultadoWhopProducto(value:unknown):value is ResultadoWhopProducto{
 const x=obj(value);if(!x||Object.keys(x).sort().join(',')!=='consultadoEn,cuenta,estado,producto'||x.cuenta!==WHOP_EXPECTED_BUSINESS||!(PRODUCT_STATES as readonly unknown[]).includes(x.estado)||typeof x.consultadoEn!=='string'||!Number.isFinite(Date.parse(x.consultadoEn)))return false
 if(x.producto===null)return x.estado!=='verificado'&&x.estado!=='sin_variante_publica'
 const p=obj(x.producto);if(!p||Object.keys(p).sort().join(',')!=='id,precio,varianteId'||!validId(p.id,PROD))return false
 if(x.estado==='sin_variante_publica')return p.varianteId===null&&p.precio===null
 const v=obj(p.precio)
 return x.estado==='verificado'&&validId(p.varianteId,PLAN)&&!!v&&Object.keys(v).sort().join(',')==='importe,moneda'&&typeof v.importe==='string'&&PRICE.test(v.importe)&&Number(v.importe)>0&&typeof v.moneda==='string'&&/^[A-Z]{3}$/.test(v.moneda)
}
