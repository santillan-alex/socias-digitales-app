/** Pure catalog reconcile planner. No provider call, persistence or public activation. */
import { mirrorId, mirrorRevision, mirrorSelection, WHOP_MIRROR_MAX, type MirrorPrivate } from './whop-public-catalog'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import type { InventoryResult } from './whop-inventory'
export type SelectionIntent={revision:number;desiredIds:readonly string[]}
export type ReconcileExpected={selectionRevision:number;snapshotRevision:number|null}
export type ReconcilePlan={estado:'conflicto'|'sin_cambio'|'invalido'}|{estado:'propuesta';expected:ReconcileExpected;desiredIds:string[];items:MirrorPrivate[];pendientes:string[];observedAt:string;requiereSoporteVacio:boolean}
export const reconciliacionCatalogoHabilitada=(env:Record<string,string|undefined>)=>env.SOCIAS_WHOP_RECONCILE_ENABLED==='true'
function selectionValid(intent:SelectionIntent):boolean{
 return !!intent&&mirrorRevision(intent.revision)&&Array.isArray(intent.desiredIds)&&intent.desiredIds.length<=WHOP_MIRROR_MAX&&intent.desiredIds.every(mirrorId)&&new Set(intent.desiredIds).size===intent.desiredIds.length
}
export function planReconciliacionCatalogo(intent:SelectionIntent,actualSnapshotRevision:number|null,expected:ReconcileExpected,inventory:InventoryResult,now=Date.now()):ReconcilePlan{
 if(!selectionValid(intent)||actualSnapshotRevision!==null&&!mirrorRevision(actualSnapshotRevision)||!expected||!Number.isFinite(now))return {estado:'invalido'}
 if(intent.revision!==expected.selectionRevision||actualSnapshotRevision!==expected.snapshotRevision)return {estado:'conflicto'}
 if(!inventory||inventory.estado!=='lista'||inventory.cuenta!==WHOP_EXPECTED_BUSINESS||!Array.isArray(inventory.productos))return {estado:'sin_cambio'}
 const observed=Date.parse(inventory.consultadoEn)
 if(!Number.isFinite(observed)||observed>now+60_000||now-observed>120_000)return {estado:'sin_cambio'}
 const seen=new Set<string>(),variants=new Set<string>()
 for(const row of inventory.productos){
  if(!row||!mirrorId(row.productoId)||seen.has(row.productoId)||row.varianteId&&variants.has(row.varianteId))return {estado:'sin_cambio'}
  seen.add(row.productoId);if(row.varianteId)variants.add(row.varianteId)
 }
 const desiredIds=[...intent.desiredIds],pending:string[]=[],valid:string[]=[]
 for(const id of desiredIds){if(seen.has(id)&&mirrorSelection(inventory,[id]))valid.push(id);else pending.push(id)}
 const items=valid.length?mirrorSelection(inventory,valid):[]
 if(!items)return {estado:'sin_cambio'}
 // The existing public snapshot contract rejects empty lists. Do not write this plan
 // until the reviewed DB + DTO empty-state contract permits it.
 return {estado:'propuesta',expected:{...expected},desiredIds,items,pendientes:pending,observedAt:inventory.consultadoEn,requiereSoporteVacio:items.length===0}
}
