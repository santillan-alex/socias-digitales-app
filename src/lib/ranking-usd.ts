import { UUID_RESULTADO } from './results'
import { netMinorFromDecimal } from './ranking-pilot'

export const RANKING_USD_BUCKET='resultados'
export const RANKING_USD_MAX_PROOF=3*1024*1024
export const RANKING_USD_MIN_DATE='2026-12-01'
export const RANKING_USD_COBERTURA='Comisiones individuales verificadas en USD · 1 USD = 1 punto'
export const RANKING_USD_ESTADOS=['pending','approved','rejected','reversed'] as const
export type EstadoRankingUsd=typeof RANKING_USD_ESTADOS[number]
export type VentaRankingUsd={id:string;issuer:string;commission_date:string;claimed_usd_cents:number;verified_usd_cents:number|null;state:EstadoRankingUsd;submitted_at:string;nombre?:string}
export function rankingUsdHabilitado(value:string|undefined){return value==='true'}
export function hoyArgentina(now:Date=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now)
 return [parts.find(p=>p.type==='year')?.value,parts.find(p=>p.type==='month')?.value,parts.find(p=>p.type==='day')?.value].join('-')
}
export function fechaComisionUsd(value:unknown,now:Date=new Date()){
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value)||value<RANKING_USD_MIN_DATE||value>hoyArgentina(now))return null
 const date=new Date(value+'T12:00:00Z')
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null
}
export function normalizarReferenciaRankingUsd(value:unknown){
 if(typeof value!=='string')return null
 const reference=value.trim().normalize('NFKC').toUpperCase()
 return /^[A-Z0-9][A-Z0-9._-]{2,127}$/.test(reference)?reference:null
}
export function validarEnvioRankingUsd(value:Record<string,unknown>,now:Date=new Date()){
 if(Object.keys(value).sort().join(',')!=='commission,commission_date,id,issuer,reference')return null
 if(typeof value.id!=='string'||!UUID_RESULTADO.test(value.id)||typeof value.issuer!=='string'||typeof value.reference!=='string'||typeof value.commission!=='string')return null
 const issuer=value.issuer.trim().toLowerCase(),reference=normalizarReferenciaRankingUsd(value.reference)
 if(!/^[a-z0-9][a-z0-9-]{0,59}$/.test(issuer)||!reference)return null
 const net=netMinorFromDecimal(value.commission),date=fechaComisionUsd(value.commission_date,now)
 if(net===null||!date)return null
 return {id:value.id.toLowerCase(),issuer,reference,claimed_usd_cents:net,commission_date:date}
}
export function validarRevisionRankingUsd(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const x=value as Record<string,unknown>
 if(Object.keys(x).sort().join(',')!=='action,confirmed,id,reference,verified'||typeof x.id!=='string'||!UUID_RESULTADO.test(x.id)||x.confirmed!==true)return null
 if(x.action==='approved'){
  if(typeof x.verified!=='string')return null
  const verified=netMinorFromDecimal(x.verified),reference=normalizarReferenciaRankingUsd(x.reference)
  return verified===null||!reference?null:{id:x.id.toLowerCase(),action:'approved' as const,verified,reference}
 }
 if((x.action==='rejected'||x.action==='reversed')&&x.verified===null&&x.reference===null)return {id:x.id.toLowerCase(),action:x.action,verified:null,reference:null}
 return null
}
export function clavePruebaRankingUsd(owner:string,id:string,digest:string){
 return UUID_RESULTADO.test(owner)&&UUID_RESULTADO.test(id)&&/^[a-f0-9]{64}$/.test(digest)?`ranking-usd/${owner}/${id}/${digest}.webp`:null
}
export function estadoRankingUsd(value:unknown):value is EstadoRankingUsd{return typeof value==='string'&&(RANKING_USD_ESTADOS as readonly string[]).includes(value)}
export function esVentaRankingUsd(value:unknown):value is VentaRankingUsd{
 if(!value||typeof value!=='object')return false
 const x=value as Record<string,unknown>
 return typeof x.id==='string'&&UUID_RESULTADO.test(x.id)&&typeof x.issuer==='string'&&/^[a-z0-9][a-z0-9-]{0,59}$/.test(x.issuer)&&typeof x.commission_date==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x.commission_date)&&typeof x.submitted_at==='string'&&Number.isFinite(Date.parse(x.submitted_at))&&
  Number.isSafeInteger(x.claimed_usd_cents)&&Number(x.claimed_usd_cents)>0&&Number(x.claimed_usd_cents)<=100000000000&&
  estadoRankingUsd(x.state)&&((x.state==='approved'||x.state==='reversed')?Number.isSafeInteger(x.verified_usd_cents)&&Number(x.verified_usd_cents)>0&&Number(x.verified_usd_cents)<=100000000000:x.verified_usd_cents===null)&&
  (x.nombre===undefined||typeof x.nombre==='string')
}
