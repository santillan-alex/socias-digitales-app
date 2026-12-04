import { UUID_RESULTADO } from './results'
import { netMinorFromDecimal } from './ranking-pilot'
export const RANKING_START = '2026-12-01T00:00:00-03:00'
export const RANKING_END = '2027-01-01T00:00:00-03:00'
export function rankingSalesEnabled(value: string | undefined) { return value === 'true' }
export function rankingSalesOpen(now = Date.now()) { return now >= Date.parse(RANKING_START) && now < Date.parse(RANKING_END) }
export type SaleState = 'pending'|'approved'|'rejected'|'reversed'
export type RankingSale = {id:string;owner_id?:string;net_minor:number;state:SaleState}
export type RankingCandidate = {id:string;net_minor:number;created_at:string}
export function validCandidate(row: {id: string; alumna_id:string; mes:string; estado:string;monto:number;archivo_url:string;created_at:string}, owner: string): RankingCandidate|null {
  if (!UUID_RESULTADO.test(row.id)||!UUID_RESULTADO.test(owner)||row.alumna_id!==owner||row.mes!=='Diciembre 2026'||row.estado!=='aprobado'||!rankingSalesOpen(Date.parse(row.created_at))||
      !new RegExp(`^${owner}/${row.id}/[a-f0-9]{64}\\.(png|jpg|webp)$`).test(row.archivo_url ?? '')) return null
  const amount = netMinorFromDecimal(String(row.monto))
  return amount ? {id:row.id,net_minor:amount,created_at:row.created_at}:null
}
export function readRankingCommand(input: unknown, admin: boolean) {
  if (!input || typeof input!=='object') return null
  const value=input as Record<string,unknown>, keys=Object.keys(value)
  if (admin && value.action==='configure' && keys.length===3 && value.confirmed===true && typeof value.rate==='number' && Number.isInteger(value.rate) && value.rate>=1 && value.rate<=10000) return {action:'configure' as const,rate:value.rate}
  if (typeof value.id!=='string' || !UUID_RESULTADO.test(value.id)) return null
  if (!admin && value.action==='submit' && keys.length===3 && value.confirmed===true) return {action:'submit' as const,id:value.id}
  if (admin && (value.action==='approved'||value.action==='rejected'||value.action==='reversed') && keys.length===3 && value.confirmed===true) return {action:value.action,id:value.id}
  return null
}
export function rankingOrder(rows: readonly {owner_id:string;points:string}[]) {
  // Use integers through aggregation and sorting. Convert to formatted decimal only.
  if (rows.some(r=>!UUID_RESULTADO.test(r.owner_id)||!/^\d+$/.test(r.points)) || new Set(rows.map(r=>r.owner_id)).size!==rows.length) return null
  const sorted=rows.filter(r=>BigInt(r.points)>BigInt(0)).slice().sort((a,b)=>BigInt(a.points)>BigInt(b.points)?-1:BigInt(a.points)<BigInt(b.points)?1:a.owner_id.localeCompare(b.owner_id))
  let last: bigint | null=null, position=0
  return sorted.map((r,i)=>{ const value=BigInt(r.points);if(value!==last){position=i+1;last=value};return {...r,position} })
}
