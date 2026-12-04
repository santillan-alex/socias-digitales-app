import {fechaVentaReto,monedaReto,NOMBRES_PLATAFORMA_RETO,RETO_ARS_POR_USD,RETO_BUSINESS_MAX_MINOR,resumirNegocioReto,type MonedaReto,type NegocioReto} from './reto-business'
import {idReto} from './reto-catalogo'

export const STORY_WIDTH=1080,STORY_HEIGHT=1920
export const RETO_STORY_TAG='@florschauman'
export const RETO_STORY_CAPTION='Cada venta cuenta. Mis resultados del Reto Diciembre ✨ '+RETO_STORY_TAG
export type StoryPeriod='diciembre'|'semana'
type Provider=keyof typeof NOMBRES_PLATAFORMA_RETO
const PROVIDERS=['whop','hotmart','mercadopago','otro'] as const
type Acc={ars:bigint;usd:bigint;cars:bigint;cusd:bigint;unknown:number;ventas:number}
type Approved={provider:Provider;fecha:string;moneda:MonedaReto;facturacion:number;comisionMoneda:MonedaReto|null;comision:number|null}
export type StoryFuente={nombre:string;facturacionUSD:number;ventas:number;peso:number}
export type StoryDia={fecha:string;facturacionUSD:number;ventas:number;peso:number}
export type HistoriaReto={vistaPrevia:boolean;periodo:StoryPeriod;desde:string;hasta:string;negocio:{facturacionUSD:number;comisionUSD:number|null;puntos:number};ventas:number;fuentes:StoryFuente[];dias:StoryDia[]}
export type HistoriasReto={diciembre:HistoriaReto;semana:HistoriaReto}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const empty=():Acc=>({ars:BigInt(0),usd:BigInt(0),cars:BigInt(0),cusd:BigInt(0),unknown:0,ventas:0})
const minor=(x:unknown,zero=false):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=(zero?0:1)&&x<=RETO_BUSINESS_MAX_MINOR
const weight=(acc:Acc)=>acc.ars+acc.usd*BigInt(RETO_ARS_POR_USD)
function add(a:Acc,s:Approved){
 a.ventas++
 if(s.moneda==='ARS')a.ars+=BigInt(s.facturacion);else a.usd+=BigInt(s.facturacion)
 if(s.comision===null)a.unknown++;else if(s.comisionMoneda==='ARS')a.cars+=BigInt(s.comision);else a.cusd+=BigInt(s.comision)
}
function summary(a:Acc){
 const value=resumirNegocioReto({gross_ars_minor:String(a.ars),gross_usd_minor:String(a.usd),commission_ars_minor:String(a.cars),commission_usd_minor:String(a.cusd),unknown_commissions:a.unknown})
 return value&&value.facturacionUSD!==null&&value.puntos!==null?{facturacionUSD:value.facturacionUSD,comisionUSD:value.comisionUSD,puntos:value.puntos}:null
}
function same(a:NegocioReto,b:unknown){
 return obj(b)&&b.facturacionUSD===a.facturacionUSD&&b.comisionUSD===a.comisionUSD&&b.puntos===a.puntos
}
const dayOf=(n:number)=>'2026-12-'+String(n).padStart(2,'0')
const dayNumber=(date:string)=>Number(date.slice(-2))
function argentinaDay(now:Date){
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
 return date<'2026-12-01'?null:date>'2026-12-31'?31:dayNumber(date)
}
function ratio(value:bigint,denominator:bigint){return denominator>BigInt(0)?Number(value*BigInt(10000)/denominator)/10000:0}
function project(approved:Approved[],vistaPrevia:boolean,periodo:StoryPeriod,start:number,end:number):HistoriaReto|null{
 const desde=dayOf(start),hasta=dayOf(end),total=empty(),sources=new Map<Provider,Acc>(),dates=new Map<string,Acc>()
 for(let day=start;day<=end;day++)dates.set(dayOf(day),empty())
 for(const s of approved){
  const day=dates.get(s.fecha);if(!day)continue
  add(total,s);add(day,s)
  let source=sources.get(s.provider);if(!source){source=empty();sources.set(s.provider,source)}add(source,s)
 }
 const negocio=summary(total);if(!negocio)return null
 const totalWeight=weight(total),peak=[...dates.values()].reduce((m,d)=>weight(d)>m?weight(d):m,BigInt(0))
 const fuentes:StoryFuente[]=[],dias:StoryDia[]=[]
 for(const provider of PROVIDERS){
  const a=sources.get(provider);if(!a)continue
  const value=summary(a);if(!value)return null
  fuentes.push({nombre:NOMBRES_PLATAFORMA_RETO[provider],facturacionUSD:value.facturacionUSD,ventas:a.ventas,peso:ratio(weight(a),totalWeight)})
 }
 fuentes.sort((a,b)=>b.peso-a.peso||b.ventas-a.ventas||a.nombre.localeCompare(b.nombre,'es-AR'))
 for(const [fecha,a] of dates){
  const value=summary(a);if(!value)return null
  dias.push({fecha,facturacionUSD:value.facturacionUSD,ventas:a.ventas,peso:ratio(weight(a),peak)})
 }
 return {vistaPrevia,periodo,desde,hasta,negocio,ventas:total.ventas,fuentes,dias}
}
/** Only the authenticated own-sales API may feed this projection. The complete
 * Reto edition is reconstructed from approved ledger credits (not declared
 * amounts) and compared against the server's net total AND every source.
 * A concurrent reversal/read inconsistency or unsupported partial debit blocks
 * the entire share instead of fabricating a chart or an apparently exact period. */
export function proyectarHistoriasReto(raw:unknown,now=new Date()):HistoriasReto|null{
 if(!Number.isFinite(now.getTime())||!obj(raw)||typeof raw.vistaPrevia!=='boolean'||raw.estadoNegocio!==(raw.vistaPrevia?'vista_previa':'listo')||!Array.isArray(raw.ventas)||raw.ventas.length>1000||!Array.isArray(raw.desglose)||raw.desglose.length>4)return null
 const end=argentinaDay(now);if(end===null)return null
 const ids=new Set<string>(),approved:Approved[]=[],total=empty(),sources=new Map<Provider,Acc>()
 for(const row of raw.ventas){
  if(!obj(row)||!idReto(row.id)||ids.has(row.id)||row.isTest!==raw.vistaPrevia||!PROVIDERS.includes(row.provider as Provider)||!['manual','whop','internal'].includes(String(row.origin))||!['pending','approved','rejected','reversed'].includes(String(row.state))||!fechaVentaReto(row.saleDate,now))return null
  ids.add(row.id)
  if(row.origin==='internal'&&(row.isTest!==false||row.provider!=='whop'||row.state!=='approved'||row.currency!=='ARS'||row.verifiedCommissionCurrency!=='USD'||typeof row.internalPaidAt!=='string'||!Number.isFinite(Date.parse(row.internalPaidAt))||row.internalGrossWhopUSDMinor!==null&&!minor(row.internalGrossWhopUSDMinor)||row.providerReview!==undefined))return null
  // A quarantined provider credit remains immutable history, not revenue.
  // Don't count it in any period, source or export; require exact redaction.
  if(row.providerReview===true){
   if(row.origin!=='whop'||row.provider!=='whop'||row.verifiedGrossMinor!==null||row.verifiedCommissionMinor!==null||row.verifiedCommissionCurrency!==null)return null
   continue
  }
  if(row.providerReview!==undefined)return null
  if(row.state!=='approved'&&row.state!=='reversed'){
   if(row.verifiedGrossMinor!==null||row.verifiedCommissionMinor!==null||row.verifiedCommissionCurrency!==null)return null
   continue
  }
  if(!monedaReto(row.currency)||!minor(row.verifiedGrossMinor)||(row.verifiedCommissionMinor===null)!==(row.verifiedCommissionCurrency===null)||row.verifiedCommissionMinor!==null&&(!minor(row.verifiedCommissionMinor,true)||!monedaReto(row.verifiedCommissionCurrency)))return null
  const provider=row.provider as Provider
  let source=sources.get(provider);if(!source){source=empty();sources.set(provider,source)}
  // Reversed rows keep their historical credit in the DTO; never count it.
  if(row.state==='reversed')continue
  const s:Approved={provider,fecha:row.saleDate as string,moneda:row.currency,facturacion:row.verifiedGrossMinor,comision:row.verifiedCommissionMinor as number|null,comisionMoneda:row.verifiedCommissionCurrency as MonedaReto|null}
  approved.push(s);add(total,s);add(source,s)
 }
 const confirmed=summary(total)
 if(!confirmed||!same(confirmed,raw.negocio)||sources.size!==raw.desglose.length)return null
 const seenSources=new Set<string>()
 for(const source of raw.desglose){
  if(!obj(source)||typeof source.plataforma!=='string'||seenSources.has(source.plataforma))return null
  const provider=PROVIDERS.find(p=>NOMBRES_PLATAFORMA_RETO[p]===source.plataforma)
  if(!provider||!sources.has(provider))return null
  seenSources.add(source.plataforma)
  const confirmedSource=summary(sources.get(provider)!)
  if(!confirmedSource||!same(confirmedSource,source.negocio))return null
 }
 const diciembre=project(approved,raw.vistaPrevia,'diciembre',1,end),semana=project(approved,raw.vistaPrevia,'semana',Math.max(1,end-6),end)
 return diciembre&&semana&&same(diciembre.negocio,confirmed)?{diciembre,semana}:null
}
export const dineroHistoriaReto=(n:number)=>'USD '+new Intl.NumberFormat('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n)
export const numeroHistoriaReto=(n:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(n)
export const periodoHistoriaReto=(h:HistoriaReto)=>String(dayNumber(h.desde)).padStart(2,'0')+'–'+String(dayNumber(h.hasta)).padStart(2,'0')+' DIC · 2026'

export type StoryPrivacy={mostrarFacturacion:boolean;mostrarComision:boolean}
export type StoryVisible={principal:{label:string;valor:string};secundarios:{label:string;valor:string}[];fuentes:{label:string;valor:string;peso:number}[];serie:{dia:string;valor:number;peso:number}[];chartLabel:string;periodo:string;vistaPrevia:boolean;ventas:number}
/** Apply privacy before any renderer sees the values. When revenue is hidden,
 * both charts switch to sale counts and never encode amounts or points. */
export function contenidoHistoriaReto(h:HistoriaReto,opciones:StoryPrivacy):StoryVisible{
 const gross=opciones.mostrarFacturacion,commission=opciones.mostrarComision,topCount=Math.max(0,...h.dias.map(d=>d.ventas))
 const ventaTexto=(n:number)=>numeroHistoriaReto(n)+(n===1?' venta':' ventas')
 return {
  principal:gross?{label:'FACTURACIÓN VERIFICADA',valor:dineroHistoriaReto(h.negocio.facturacionUSD)}:{label:'VENTAS VERIFICADAS',valor:ventaTexto(h.ventas)},
  secundarios:[
   ...(gross?[{label:'VENTAS APROBADAS',valor:numeroHistoriaReto(h.ventas)},{label:'PUNTOS DEL RETO',valor:numeroHistoriaReto(h.negocio.puntos)}]:[{label:'PLATAFORMAS ACTIVAS',valor:numeroHistoriaReto(h.fuentes.length)}]),
   ...(commission?[{label:'COMISIÓN GANADA',valor:h.negocio.comisionUSD===null?'Sin informar':dineroHistoriaReto(h.negocio.comisionUSD)}]:[])
  ],
  fuentes:h.fuentes.map(f=>({label:f.nombre,valor:gross?dineroHistoriaReto(f.facturacionUSD):ventaTexto(f.ventas),peso:gross?f.peso:h.ventas?f.ventas/h.ventas:0})).sort((a,b)=>b.peso-a.peso||a.label.localeCompare(b.label,'es-AR')),
  serie:h.dias.map(d=>({dia:d.fecha.slice(-2),valor:gross?d.facturacionUSD:d.ventas,peso:gross?d.peso:topCount?d.ventas/topCount:0})),
  chartLabel:gross?'Facturación por día':'Ventas por día',periodo:periodoHistoriaReto(h),vistaPrevia:h.vistaPrevia,ventas:h.ventas,
 }
}
