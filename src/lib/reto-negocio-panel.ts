import {importeMenorReto,RETO_ARS_POR_USD,RETO_BUSINESS_MAX_MINOR,resumirNegocioReto} from './reto-business'
export const PERIODOS_NEGOCIO_RETO=['7d','10d','mes'] as const
export type PeriodoNegocioReto=typeof PERIODOS_NEGOCIO_RETO[number]
export type MetricasPanelNegocio={facturacionUSD:number;comisionUSD:number|null;ventas:number;comisionesSinVerificar:number}
export type DiaPanelNegocio=MetricasPanelNegocio&{fecha:string}
export type MetaPanelNegocio={mes:string;objetivoUSD:number|null;objetivoARS:number|null;revision:number;facturacionUSD:number;editable:boolean}
export type PanelNegocioReto={estado:'lista';periodo:PeriodoNegocioReto;desde:string;hasta:string;tasaARS:1700;vistaPrevia:boolean;totales:MetricasPanelNegocio;dias:DiaPanelNegocio[];meta:MetaPanelNegocio}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:Record<string,unknown>,v:string[])=>Object.keys(x).sort().join(',')===v.slice().sort().join(',')
const fecha=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x
const mesValido=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)
export const periodoNegocioReto=(x:unknown):x is PeriodoNegocioReto=>typeof x==='string'&&(PERIODOS_NEGOCIO_RETO as readonly string[]).includes(x)
export function consultarPeriodoNegocioReto(url:URL):PeriodoNegocioReto|null{
 if(url.searchParams.size===0)return 'mes'
 if(url.searchParams.size!==1||url.searchParams.getAll('periodo').length!==1)return null
 const p=url.searchParams.get('periodo');return periodoNegocioReto(p)?p:null
}
export function validarMetaNegocioReto(raw:unknown):{mes:string;revision:number;objetivoMinor:number}|null{
 if(!obj(raw)||!keys(raw,['mes','revision','objetivoUSD'])||!mesValido(raw.mes)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999998)return null
 const minor=importeMenorReto(raw.objetivoUSD)
 return minor===null?null:{mes:raw.mes,revision:raw.revision,objetivoMinor:minor}
}
const rawKeys=['gross_ars_minor','gross_usd_minor','commission_ars_minor','commission_usd_minor'] as const
type ParsedMetrics={view:MetricasPanelNegocio;money:bigint[];completosUSD:number}
function leerMetricas(raw:unknown,daily=false):ParsedMetrics|null{
 if(!obj(raw)||!keys(raw,[...rawKeys,'unknown_commissions','ventas',...(daily?['fecha']:[])])||typeof raw.ventas!=='number'||!Number.isSafeInteger(raw.ventas)||raw.ventas<0||typeof raw.unknown_commissions!=='number'||!Number.isSafeInteger(raw.unknown_commissions)||raw.unknown_commissions<0||raw.unknown_commissions>raw.ventas)return null
 const money:bigint[]=[]
 for(const k of rawKeys){const v=raw[k];if(typeof v!=='string'||!/^(0|[1-9]\d{0,39})$/.test(v))return null;money.push(BigInt(v))}
 if((money[0]+money[1]>BigInt(0))!==(raw.ventas>0))return null
 const s=resumirNegocioReto(raw)
 if(!s||s.facturacionUSD===null||s.puntos===null||raw.unknown_commissions===0&&s.comisionUSD===null)return null
 return {view:{facturacionUSD:s.facturacionUSD,comisionUSD:s.comisionUSD,ventas:raw.ventas,comisionesSinVerificar:raw.unknown_commissions},money,completosUSD:s.puntos}
}
function moverFecha(s:string,delta:number):string{
 const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10)
}
function leerMeta(raw:unknown,mes:string,gross:number,editable:boolean):MetaPanelNegocio|null{
 if(!obj(raw)||!keys(raw,['mes','objetivo_usd_minor','revision','editable'])||raw.mes!==mes||raw.editable!==editable||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999999)return null
 if(raw.objetivo_usd_minor===null&&raw.revision===0)return {mes,objetivoUSD:null,objetivoARS:null,revision:0,facturacionUSD:gross,editable}
 if(typeof raw.objetivo_usd_minor!=='string'||!/^[1-9]\d{0,11}$/.test(raw.objetivo_usd_minor)||raw.revision===0)return null
 const n=Number(raw.objetivo_usd_minor)
 if(!Number.isSafeInteger(n)||n>RETO_BUSINESS_MAX_MINOR)return null
 return {mes,objetivoUSD:n/100,objetivoARS:n*RETO_ARS_POR_USD/100,revision:raw.revision,facturacionUSD:gross,editable}
}
/** Reject malformed/foreign projections and verify the daily raw cents sum
 * matches the authoritative period BEFORE conversion. */
export function leerPanelNegocioReto(raw:unknown,periodo:PeriodoNegocioReto,preview:boolean):PanelNegocioReto|null{
 if(!obj(raw)||!keys(raw,['status','periodo','desde','hasta','vista_previa','totales','dias','meta','meta_totales','hoy'])||raw.status!=='ok'||raw.periodo!==periodo||raw.vista_previa!==preview||!fecha(raw.hasta)||!fecha(raw.desde)||!fecha(raw.hoy)||raw.hoy<'2026-12-01'||raw.hasta!==(raw.hoy<'2026-12-31'?raw.hoy:'2026-12-31')||!Array.isArray(raw.dias)||raw.dias.length<1||raw.dias.length>31)return null
 const natural=periodo==='mes'?'2026-12-01':moverFecha(raw.hasta,periodo==='7d'?-6:-9),desde=natural<'2026-12-01'?'2026-12-01':natural
 if(raw.desde!==desde||raw.dias.length!==Math.round((Date.parse(raw.hasta)-Date.parse(desde))/86400000)+1)return null
 const total=leerMetricas(raw.totales),mes=leerMetricas(raw.meta_totales)
 if(!total||!mes)return null
 const meta=leerMeta(raw.meta,'2026-12',mes.completosUSD,raw.hoy<='2026-12-31')
 if(!meta)return null
 const dias:DiaPanelNegocio[]=[],sum=rawKeys.map(()=>BigInt(0));let ventas=0,unknown=0
 for(let i=0;i<raw.dias.length;i++){
  const d=raw.dias[i],p=leerMetricas(d,true)
  if(!p||!obj(d)||d.fecha!==moverFecha(desde,i))return null
  for(let j=0;j<sum.length;j++)sum[j]+=p.money[j]
  ventas+=p.view.ventas;unknown+=p.view.comisionesSinVerificar
  if(!Number.isSafeInteger(ventas)||!Number.isSafeInteger(unknown))return null
  dias.push({fecha:d.fecha as string,...p.view})
 }
 if(sum.some((n,i)=>n!==total.money[i])||ventas!==total.view.ventas||unknown!==total.view.comisionesSinVerificar)return null
 if(periodo==='mes'&&(mes.money.some((n,i)=>n!==total.money[i])||mes.view.ventas!==ventas||mes.view.comisionesSinVerificar!==unknown))return null
 return {estado:'lista',periodo,desde,hasta:raw.hasta,tasaARS:RETO_ARS_POR_USD,vistaPrevia:preview,totales:total.view,dias,meta}
}
