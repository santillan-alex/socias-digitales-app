import {idReto} from './reto-catalogo'
import {RETO_BUSINESS_MAX_MINOR} from './reto-business'
import type {OrderDto} from './whop-orders'
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export const internalCommissionPaymentId=(x:unknown):x is string=>typeof x==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x)
const minor=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=1&&x<=RETO_BUSINESS_MAX_MINOR
const rate=(x:unknown):x is number=>x===3000
const date=(x:unknown):x is string=>typeof x==='string'&&x.length<=50&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))
/** Compute the pending commission exclusively in Argentine peso cents. */
export function calcularComisionInterna(grossMinor:number,rateBps:number){if(!minor(grossMinor)||!rate(rateBps))return null;const ars=Number((BigInt(grossMinor)*BigInt(rateBps)+BigInt(5000))/BigInt(10000));return ars>0?{arsMinor:ars}:null}
export function validarDeclaracionComisionInterna(v:unknown){
 if(!obj(v)||Object.keys(v).sort().join(',')!=='confirmado,expectedGrossMinor,ownerId,paymentId,rateBps,tasasConfirmadas'||v.confirmado!==true||v.tasasConfirmadas!==true||!internalCommissionPaymentId(v.paymentId)||!idReto(v.ownerId)||!minor(v.expectedGrossMinor)||!rate(v.rateBps)||!calcularComisionInterna(v.expectedGrossMinor,v.rateBps))return null
 return {paymentId:v.paymentId,ownerId:v.ownerId,expectedGrossMinor:v.expectedGrossMinor,rateBps:v.rateBps}
}
/** A manual exception is limited to the verified multi-product checkout incident. */
export function lineasComisionInterna(lines:readonly unknown[]):string[]|null{
 if(lines.length<2||lines.length>100)return null;const pairs=new Set<string>(),result:string[]=[]
 for(const x of lines){if(!obj(x)||typeof x.productId!=='string'||!/^prod_[A-Za-z0-9]{1,80}$/.test(x.productId)||typeof x.variantId!=='string'||!/^plan_[A-Za-z0-9]{1,80}$/.test(x.variantId)||typeof x.quantity!=='number'||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>10000)return null
  const pair=x.productId+':'+x.variantId;if(pairs.has(pair))return null;pairs.add(pair);result.push(pair+':'+x.quantity)}
 return result.sort()
}
/** Trusted exact paid physical checkout only; no recipient/buyer fields retained. */
export function importePedidoComisionInterna(p:Pick<OrderDto,'paymentId'|'paymentStatus'|'blocks'|'lines'|'paidAt'|'updatedAt'|'charged'>,paymentId:string):number|null{
 if(p.paymentId!==paymentId||p.paymentStatus!=='pagado'||p.blocks.some(x=>['payment_review','refund_review','items_review'].includes(x))||!lineasComisionInterna(p.lines)||!date(p.paidAt)||!date(p.updatedAt)||Date.parse(p.updatedAt)<Date.parse(p.paidAt)||!p.charged||p.charged.currency!=='ars'||p.charged.decimals!==2)return null
 const m=/^(0|[1-9]\d{0,10})(?:\.(\d{1,2}))?$/.exec(p.charged.amount);if(!m)return null;const n=Number(BigInt(m[1])*BigInt(100)+BigInt((m[2]??'').padEnd(2,'0')||'0'));return minor(n)?n:null
}
export const estadosComisionInterna=['pendiente','revision_pago','atribucion_proveedor','registro_existente','pagada','pagada_en_revision'] as const
export type EstadoComisionInterna=typeof estadosComisionInterna[number]
export type LiquidacionInterna={moneda:'USD';importeMinor:number;pagadaAt:string;metodo:'whop_transfer_manual';evidencia:'whop_system_dm'}
export type LiquidacionInternaAdmin=LiquidacionInterna&{referencia:string}
export type ComisionInterna={id:string;paidAt:string;declaradoAt:string;grossARSMinor:number;providerGrossUSDMinor:number|null;rateBps:number;commissionARSMinor:number;estado:EstadoComisionInterna;liquidacion:LiquidacionInterna|null;source:'admin_declaration'}
export type ComisionInternaAdmin=Omit<ComisionInterna,'liquidacion'>&{ownerId:string;paymentId:string;liquidacion:LiquidacionInternaAdmin|null}
const moneda=(x:unknown):x is LiquidacionInterna['moneda']=>x==='USD'
const minuto=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(x)&&date(x)&&new Date(x).toISOString()===x
const huella=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
const liquidada=(x:unknown)=>x==='pagada'||x==='pagada_en_revision'
/** Only the confirmed, already executed transfer, never payment or FX instructions. */
export function validarLiquidacionInterna(v:unknown){
 if(!obj(v)||Object.keys(v).sort().join(',')!=='actualCurrency,actualPaidAt,actualPaidMinor,commissionId,confirmado,evidenceKind,method,ownerId,paymentId,reconocerVenta'||v.confirmado!==true||v.reconocerVenta!==true||!idReto(v.commissionId)||!idReto(v.ownerId)||!internalCommissionPaymentId(v.paymentId)||!minor(v.actualPaidMinor)||!moneda(v.actualCurrency)||!minuto(v.actualPaidAt)||v.method!=='whop_transfer_manual'||v.evidenceKind!=='whop_system_dm')return null
 return {commissionId:v.commissionId,ownerId:v.ownerId,paymentId:v.paymentId,actualCurrency:v.actualCurrency,actualPaidMinor:v.actualPaidMinor,actualPaidAt:v.actualPaidAt,method:v.method,evidenceKind:v.evidenceKind}
}
export function fechaLiquidacionWhop(fecha:string,hora:string){if(!/^\d{4}-\d\d-\d\d$/.test(fecha)||!/^\d\d:\d\d$/.test(hora))return null;const d=new Date(fecha+'T'+hora+':00-03:00');if(!Number.isFinite(d.getTime()))return null;const iso=d.toISOString();const local=new Date(d.getTime()-3*60*60*1000).toISOString();return local.slice(0,16)===fecha+'T'+hora&&minuto(iso)?iso:null}
export function importeLiquidacionMinor(text:string){const m=/^(0|[1-9]\d{0,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());if(!m)return null;const n=Number(BigInt(m[1])*BigInt(100)+BigInt((m[2]??'').padEnd(2,'0')||'0'));return minor(n)?n:null}
const int=(x:unknown)=>typeof x==='string'&&/^\d{1,12}$/.test(x)?Number(x):x
export function comisionInternaDto(raw:unknown,admin:boolean,owner:string):ComisionInterna|ComisionInternaAdmin|null{
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='actual_currency,actual_method,actual_minor,actual_paid_at,commission_ars_minor,declared_at,evidence_digest,evidence_kind,gross_ars_minor,id,owner_id,payment_id,provider_gross_usd_minor,provider_paid_at,rate_bps,state'||!idReto(raw.id)||!idReto(raw.owner_id)||!date(raw.provider_paid_at)||!date(raw.declared_at)||!rate(raw.rate_bps)||!estadosComisionInterna.includes(raw.state as EstadoComisionInterna)||admin&&!internalCommissionPaymentId(raw.payment_id)||!admin&&(raw.owner_id!==owner||raw.payment_id!==null))return null
 const gross=int(raw.gross_ars_minor),ars=int(raw.commission_ars_minor),providerUSD=int(raw.provider_gross_usd_minor);if(providerUSD!==null&&!minor(providerUSD))return null
 if(!minor(gross))return null;const calculated=calcularComisionInterna(gross,raw.rate_bps);if(!calculated||calculated.arsMinor!==ars)return null
 let liquidacion:LiquidacionInterna|null=null
 if(liquidada(raw.state)){
  const amount=int(raw.actual_minor);if(!moneda(raw.actual_currency)||!minor(amount)||!date(raw.actual_paid_at)||raw.actual_method!=='whop_transfer_manual'||raw.evidence_kind!=='whop_system_dm'||(admin?!huella(raw.evidence_digest):raw.evidence_digest!==null))return null
  const payAt=new Date(raw.actual_paid_at).toISOString();if(!minuto(payAt)||Date.parse(payAt)<Math.floor(Date.parse(raw.provider_paid_at)/60000)*60000)return null
  liquidacion={moneda:raw.actual_currency,importeMinor:amount,pagadaAt:payAt,metodo:'whop_transfer_manual',evidencia:'whop_system_dm'}
 }else if([raw.actual_currency,raw.actual_minor,raw.actual_paid_at,raw.actual_method,raw.evidence_kind,raw.evidence_digest].some(x=>x!==null))return null
 const base:ComisionInterna={id:raw.id,paidAt:raw.provider_paid_at,declaradoAt:raw.declared_at,grossARSMinor:gross,providerGrossUSDMinor:providerUSD,rateBps:raw.rate_bps,commissionARSMinor:calculated.arsMinor,estado:raw.state as EstadoComisionInterna,liquidacion,source:'admin_declaration'}
 return admin?{...base,ownerId:raw.owner_id,paymentId:raw.payment_id as string,liquidacion:liquidacion?{...liquidacion,referencia:raw.evidence_digest as string}:null}:base
}

export type CandidataComisionInterna={id:string;nombre:string;alias:string}
export function candidataComisionInterna(raw:unknown):CandidataComisionInterna|null{
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='alias,id,nombre'||!idReto(raw.id)||typeof raw.nombre!=='string'||raw.nombre.length<1||raw.nombre.length>120||/[\x00-\x1f\x7f]/.test(raw.nombre)||typeof raw.alias!=='string'||raw.alias.length<3||raw.alias.length>32||!/^[a-z]+(?:-[a-z]+)*$/.test(raw.alias))return null
 return {id:raw.id,nombre:raw.nombre,alias:raw.alias}
}
/** Validate the public-to-session projection again before rendering. Owner DTO never contains a provider payment or owner identifier. */
export function leerComisionInternaUI(raw:unknown,admin:boolean):ComisionInterna|ComisionInternaAdmin|null{
 if(!obj(raw)||Object.keys(raw).sort().join(',')!==(admin?'commissionARSMinor,declaradoAt,estado,grossARSMinor,id,liquidacion,ownerId,paidAt,paymentId,providerGrossUSDMinor,rateBps,source':'commissionARSMinor,declaradoAt,estado,grossARSMinor,id,liquidacion,paidAt,providerGrossUSDMinor,rateBps,source')||raw.source!=='admin_declaration'||!idReto(raw.id)||!date(raw.paidAt)||!date(raw.declaradoAt)||!minor(raw.grossARSMinor)||raw.providerGrossUSDMinor!==null&&!minor(raw.providerGrossUSDMinor)||!rate(raw.rateBps)||!estadosComisionInterna.includes(raw.estado as EstadoComisionInterna)||admin&&(!idReto(raw.ownerId)||!internalCommissionPaymentId(raw.paymentId)))return null
 const calc=calcularComisionInterna(raw.grossARSMinor,raw.rateBps);if(!calc||calc.arsMinor!==raw.commissionARSMinor)return null
 const l=raw.liquidacion;if(liquidada(raw.estado)){
  if(!obj(l)||Object.keys(l).sort().join(',')!==(admin?'evidencia,importeMinor,metodo,moneda,pagadaAt,referencia':'evidencia,importeMinor,metodo,moneda,pagadaAt')||!minor(l.importeMinor)||!moneda(l.moneda)||!minuto(l.pagadaAt)||Date.parse(l.pagadaAt)<Math.floor(Date.parse(raw.paidAt)/60000)*60000||l.metodo!=='whop_transfer_manual'||l.evidencia!=='whop_system_dm'||admin&&!huella(l.referencia))return null
 }else if(l!==null)return null
 return raw as unknown as ComisionInterna|ComisionInternaAdmin
}
