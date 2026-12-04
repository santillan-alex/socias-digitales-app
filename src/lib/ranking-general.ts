import { UUID_RESULTADO } from './results'
import { esCuentaPrueba } from './test-accounts'

export const RANKING_GENERAL_COBERTURA='Puntos verificados de la edición de diciembre 2026'
export type PerfilRankingGeneral={id:string;nombre?:string|null;rol?:string|null;estado?:string|null;tipo_usuario?:string|null;desafio_socias_habilitada?:boolean|null;desafio_socias_estado?:string|null;socias_farmaci_habilitada?:boolean|null}
export type AccesoRankingGeneral={usuaria_id:string;habilitada:boolean}
export type RetoRankingGeneral={usuaria_id:string;estado:string}
export type TotalRankingGeneral={owner_id:string;points:string}
export type FilaRankingGeneral={id:string;nombre:string;puntos:string;posicion:number|null}
export type RankingGeneralPropio={puntos:string;posicion:number|null}
export function rankingGeneralHabilitado(valor:string|undefined){return valor==='true'}

// Eligibility is the union of explicitly active business contexts. It is a
// read permission for this ranking only; it never modifies access to another
// module. A pure free account or a pending/revoked-only Reto is not an affiliate.
export function participaRankingGeneral(perfil:PerfilRankingGeneral,afiliadas:ReadonlySet<string>,retoAprobadas:ReadonlySet<string>){
 return UUID_RESULTADO.test(perfil.id)&&!esCuentaPrueba(perfil.id)&&perfil.rol!=='admin'&&perfil.estado==='activa'&&(
  perfil.tipo_usuario==='socia'||(perfil.desafio_socias_habilitada===true&&perfil.desafio_socias_estado==='habilitada')||perfil.socias_farmaci_habilitada===true||afiliadas.has(perfil.id)||retoAprobadas.has(perfil.id)
 )
}
export function filasRankingGeneral(perfiles:readonly PerfilRankingGeneral[],accesos:readonly AccesoRankingGeneral[],reto:readonly RetoRankingGeneral[],totales:readonly TotalRankingGeneral[]):FilaRankingGeneral[]|null{
 if(perfiles.some(p=>!UUID_RESULTADO.test(p.id))||new Set(perfiles.map(p=>p.id)).size!==perfiles.length||
    accesos.some(a=>!UUID_RESULTADO.test(a.usuaria_id)||a.habilitada!==true)||new Set(accesos.map(a=>a.usuaria_id)).size!==accesos.length||
    reto.some(r=>!UUID_RESULTADO.test(r.usuaria_id)||r.estado!=='aprobada')||new Set(reto.map(r=>r.usuaria_id)).size!==reto.length||
    totales.some(t=>!UUID_RESULTADO.test(t.owner_id)||typeof t.points!=='string'||!/^(0|[1-9]\d{0,40})$/.test(t.points))||new Set(totales.map(t=>t.owner_id)).size!==totales.length)return null
 const afiliadas=new Set(accesos.map(a=>a.usuaria_id)),retoAprobadas=new Set(reto.map(r=>r.usuaria_id)),porId=new Map(totales.map(t=>[t.owner_id,t.points]))
 const rows=perfiles.filter(p=>participaRankingGeneral(p,afiliadas,retoAprobadas)).map(p=>({id:p.id,nombre:p.nombre?.trim().slice(0,120)||'Afiliada',puntos:porId.get(p.id)??'0',posicion:null as number|null}))
 rows.sort((a,b)=>BigInt(a.puntos)>BigInt(b.puntos)?-1:BigInt(a.puntos)<BigInt(b.puntos)?1:a.nombre.localeCompare(b.nombre,'es-AR')||a.id.localeCompare(b.id))
 let previous:bigint|null=null,position=0
 return rows.map((row,index)=>{
  const points=BigInt(row.puntos)
  if(points===BigInt(0))return row
  if(previous!==points){position=index+1;previous=points}
  return {...row,posicion:position}
 })
}
export function propioRankingGeneral(rows:readonly FilaRankingGeneral[],owner:string):RankingGeneralPropio|null{
 const row=rows.find(r=>r.id===owner)
 return row?{puntos:row.puntos,posicion:row.posicion}:null
}
export function formatearPuntosGeneral(raw:string){
 const value=BigInt(raw),whole=value/BigInt(100),dec=value%BigInt(100)
 return whole.toLocaleString('es-AR')+(dec===BigInt(0)?'':','+String(dec).padStart(2,'0').replace(/0$/,''))
}
