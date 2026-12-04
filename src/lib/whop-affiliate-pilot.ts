import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { WHOP_PILOT_ROUTE,WHOP_PILOT_TITLE } from './whop-catalog-probe'
/** Fixed backpack, verified public product before this pilot. Never accepts a caller-supplied ID. */
export const WHOP_AFFILIATE_PRODUCT='prod_ScTdorBmWmNwM'
export const WHOP_AFFILIATE_PLAN='plan_9ilOF1X2iWfEs'
export const WHOP_AFFILIATE_VERSION='2026-11-30'
export const AFFILIATE_STATES=['verificado','cuenta_no_verificada','producto_no_verificado','no_autorizado','sin_permiso','limite','error'] as const
export type EstadoAfiliacionWhop=typeof AFFILIATE_STATES[number]
export type ProgramaAfiliacion={estado:'enabled'|'disabled'|null;porcentaje:number|null}
export type ConfigAfiliacion={global:ProgramaAfiliacion;miembros:ProgramaAfiliacion}
export type ResultadoAfiliacion={estado:EstadoAfiliacionWhop;configuracion:ConfigAfiliacion|null;consultadoEn:string}
function obj(v:unknown):Record<string,unknown>|null{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null}
function programa(estado:unknown,porcentaje:unknown):ProgramaAfiliacion|null{
 if(estado!==null&&estado!=='enabled'&&estado!=='disabled')return null
 if(porcentaje!==null&&(typeof porcentaje!=='number'||!Number.isFinite(porcentaje)||porcentaje<0||porcentaje>100))return null
 return {estado,porcentaje}
}
export function proyectarAfiliacionMochila(v:unknown):ConfigAfiliacion|null{
 const p=obj(v),cuenta=obj(p?.account),plan=obj(p?.default_variant)
 if(!p||p.id!==WHOP_AFFILIATE_PRODUCT||cuenta?.id!==WHOP_EXPECTED_BUSINESS||p.route!==WHOP_PILOT_ROUTE||typeof p.title!=='string'||p.title.trim().toLowerCase()!==WHOP_PILOT_TITLE||p.visibility!=='visible'||plan?.id!==WHOP_AFFILIATE_PLAN||plan.visibility!=='visible'||plan.billing_type!=='one_time')return null
 const global=programa(p.global_affiliate_status,p.global_affiliate_percentage),miembros=programa(p.member_affiliate_status,p.member_affiliate_percentage)
 return global&&miembros?{global,miembros}:null
}
export function esResultadoAfiliacion(v:unknown):v is ResultadoAfiliacion{
 const r=obj(v);if(!r||Object.keys(r).sort().join(',')!=='configuracion,consultadoEn,estado'||!(AFFILIATE_STATES as readonly unknown[]).includes(r.estado)||typeof r.consultadoEn!=='string'||!Number.isFinite(Date.parse(r.consultadoEn)))return false
 if(r.estado!=='verificado')return r.configuracion===null
 const c=obj(r.configuracion);if(!c||Object.keys(c).sort().join(',')!=='global,miembros')return false
 return ['global','miembros'].every(k=>{const p=obj(c[k]);return !!p&&Object.keys(p).sort().join(',')==='estado,porcentaje'&&!!programa(p.estado,p.porcentaje)})
}
