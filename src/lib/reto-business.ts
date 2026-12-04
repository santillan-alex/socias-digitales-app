import {idReto,versionReto} from './reto-catalogo'

export const RETO_ARS_POR_USD=1700
export const RETO_BUSINESS_EDICION='2026-12'
export const RETO_BUSINESS_MAX_MINOR=100_000_000_000
export type MonedaReto='ARS'|'USD'
export type EstadoVentaReto='pending'|'approved'|'rejected'|'reversed'
export const RETO_MOTIVOS_REVISION_PROVEEDOR=['refund_or_dispute','event_conflict','provider_review','verification_pending','import_unverified'] as const
export type RetoMotivoRevisionProveedor=typeof RETO_MOTIVOS_REVISION_PROVEEDOR[number]
export type VentaReto={id:string;provider:'whop'|'hotmart'|'mercadopago'|'otro';origin:'manual'|'whop'|'internal';saleDate:string;currency:MonedaReto;grossMinor:number;commissionCurrency:MonedaReto|null;commissionMinor:number|null;state:EstadoVentaReto;revision:number;isTest:boolean;submittedAt:string;verifiedGrossMinor:number|null;verifiedCommissionCurrency:MonedaReto|null;verifiedCommissionMinor:number|null;nombre?:string;providerReview?:true;providerReviewReason?:RetoMotivoRevisionProveedor;internalPaidAt?:string;internalGrossWhopUSDMinor?:number|null;reviewRejectionReason?:string|null}
export const RETO_BUSINESS_MAX_PROOF=3*1024*1024
export const NOMBRES_PLATAFORMA_RETO={whop:'Whop',hotmart:'Hotmart',mercadopago:'Mercado Pago',otro:'Otra plataforma'} as const
export type NegocioReto={facturacionUSD:number|null;comisionUSD:number|null;puntos:number|null}
export const negocioRetoDesconocido=():NegocioReto=>({facturacionUSD:null,comisionUSD:null,puntos:null})
export const negocioRetoCero=():NegocioReto=>({facturacionUSD:0,comisionUSD:0,puntos:0})
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const exact=(x:Record<string,unknown>,keys:string)=>Object.keys(x).sort().join(',')===keys
export const monedaReto=(x:unknown):x is MonedaReto=>x==='ARS'||x==='USD'

/** Decimal input becomes integer cents before any calculation; no float math. */
export function importeMenorReto(value:unknown,permitirCero=false):number|null{
 if(typeof value!=='string'||value.length>20)return null
 const match=/^(0|[1-9]\d{0,10})(?:[.,](\d{1,2}))?$/.exec(value.trim())
 if(!match)return null
 const minor=BigInt(match[1])*BigInt(100)+BigInt((match[2]??'').padEnd(2,'0')||'0')
 return minor>=(permitirCero?BigInt(0):BigInt(1))&&minor<=BigInt(RETO_BUSINESS_MAX_MINOR)?Number(minor):null
}
export function referenciaVentaReto(value:unknown):string|null{
 if(typeof value!=='string')return null
 const s=value.trim().normalize('NFKC')
 return /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(s)?s:null
}
function hoyArgentina(now:Date){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function fechaVentaReto(value:unknown,now=new Date()):string|null{
 if(typeof value!=='string'||!/^2026-12-\d{2}$/.test(value)||value>hoyArgentina(now))return null
 const date=new Date(value+'T12:00:00Z')
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null
}
export function validarVentaManualReto(value:unknown,now=new Date()){
 if(!obj(value)||!exact(value,'commission,commission_currency,currency,gross,id,provider,reference,sale_date')||!idReto(value.id)||!monedaReto(value.currency)||!['whop','hotmart','mercadopago','otro'].includes(String(value.provider)))return null
 const gross=importeMenorReto(value.gross),reference=referenciaVentaReto(value.reference),date=fechaVentaReto(value.sale_date,now)
 const unknown=value.commission===null&&value.commission_currency===null
 const commission=unknown?null:importeMenorReto(value.commission,true)
 if(gross===null||!reference||!date||!unknown&&(!monedaReto(value.commission_currency)||commission===null))return null
 const commissionCurrency=unknown?null:value.commission_currency as MonedaReto
 if(commission!==null&&BigInt(commission)*(commissionCurrency==='USD'?BigInt(RETO_ARS_POR_USD):BigInt(1))>BigInt(gross)*(value.currency==='USD'?BigInt(RETO_ARS_POR_USD):BigInt(1)))return null
 return {id:value.id,provider:value.provider as 'whop'|'hotmart'|'mercadopago'|'otro',reference,saleDate:date,currency:value.currency,grossMinor:gross,commissionCurrency,commissionMinor:commission}
}
export function motivoRechazoReto(value:unknown):string|null{
 if(typeof value!=='string'||value.length>300||/[\u0000-\u001f\u007f-\u009f]/.test(value))return null
 const motivo=value.trim()
 return Array.from(motivo).length>=3&&Array.from(motivo).length<=300?motivo:null
}
export function validarRevisionNegocioReto(value:unknown){
 if(!obj(value)||!exact(value,'action,commission,commission_currency,confirmed,gross,id,reason,reference,revision,verifiedExternally')||value.confirmed!==true||!idReto(value.id)||!versionReto(value.revision)||value.revision>=999999999)return null
 if(value.action==='approved'){
  if(value.verifiedExternally!==true||value.reason!==null)return null
  const gross=importeMenorReto(value.gross),reference=referenciaVentaReto(value.reference)
  const unknown=value.commission===null&&value.commission_currency===null
  const commission=unknown?null:importeMenorReto(value.commission,true)
  if(gross===null||!reference||!unknown&&(!monedaReto(value.commission_currency)||commission===null))return null
  return {id:value.id,revision:value.revision,action:'approved' as const,reason:null,verifiedExternally:true,grossMinor:gross,reference,commissionMinor:commission,commissionCurrency:unknown?null:value.commission_currency as MonedaReto}
 }
 if((value.action==='rejected'||value.action==='reversed')&&value.verifiedExternally===false&&value.gross===null&&value.reference===null&&value.commission===null&&value.commission_currency===null){
  const reason=value.action==='rejected'?motivoRechazoReto(value.reason):null
  if(value.action==='rejected'&&!reason||value.action==='reversed'&&value.reason!==null)return null
  return {id:value.id,revision:value.revision,action:value.action,reason,verifiedExternally:false,grossMinor:null,reference:null,commissionMinor:null,commissionCurrency:null}
 }
 return null
}
export function clavePruebaNegocioReto(owner:string,id:string,digest:string):string|null{return idReto(owner)&&idReto(id)&&/^[a-f0-9]{64}$/.test(digest)?`reto-business/${owner}/${id}/${digest}.webp`:null}
const entero=(value:unknown):bigint|null=>typeof value==='string'&&/^(0|[1-9]\d{0,39})$/.test(value)?BigInt(value):null
function convertirTotales(ars:bigint,usd:bigint):number|null{
 // USD cents = (ARS cents + USD cents * 1700) / 1700, rounded ONCE.
 const rate=BigInt(RETO_ARS_POR_USD),cents=(ars+usd*rate+rate/BigInt(2))/rate
 return cents<=BigInt(Number.MAX_SAFE_INTEGER)?Number(cents)/100:null
}
/** Expects already netted, verified ledger totals. Never accept submissions or
 * legacy commission amounts as gross revenue. Unknown commission stays null. */
export function resumirNegocioReto(raw:unknown):NegocioReto|null{
 if(!obj(raw))return null
 const gARS=entero(raw.gross_ars_minor),gUSD=entero(raw.gross_usd_minor),cARS=entero(raw.commission_ars_minor),cUSD=entero(raw.commission_usd_minor)
 if(gARS===null||gUSD===null||cARS===null||cUSD===null||!Number.isSafeInteger(raw.unknown_commissions)||Number(raw.unknown_commissions)<0||cARS+cUSD*BigInt(RETO_ARS_POR_USD)>gARS+gUSD*BigInt(RETO_ARS_POR_USD))return null
 const gross=convertirTotales(gARS,gUSD),commission=convertirTotales(cARS,cUSD)
 if(gross===null||commission===null)return null
 // Fractional points use completed hundredths. Currency display may round up;
 // that rounding must never award a 300/1000-point prize before its gross total.
 const pointHundredths=(gARS+gUSD*BigInt(RETO_ARS_POR_USD))/BigInt(RETO_ARS_POR_USD)
 return {facturacionUSD:gross,comisionUSD:raw.unknown_commissions===0?commission:null,puntos:Number(pointHundredths)/100}
}
