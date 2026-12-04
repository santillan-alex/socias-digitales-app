import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { mirrorSelection, mirrorId, WHOP_MIRROR_MAX, type MirrorPrivate } from './whop-public-catalog'
import type { InventoryResult } from './whop-inventory'
export type Reconciliation={selectedIds:string[];items:MirrorPrivate[];missingIds:string[];observedAt:string}
/** Reconcile only administrator-approved IDs after a complete provider read.
 * Confirmed out-of-stock rows from server enrichment remain displayable; other missing/ineligible IDs remain approved but are not displayed. Never auto-add any product.
 */
export function reconciliarCatalogoWhop(approved:unknown,inventory:InventoryResult):Reconciliation|null{
 if(!Array.isArray(approved)||!approved.length||approved.length>WHOP_MIRROR_MAX||!approved.every(mirrorId)||new Set(approved).size!==approved.length||inventory.estado!=='lista'||inventory.cuenta!==WHOP_EXPECTED_BUSINESS||!Number.isFinite(Date.parse(inventory.consultadoEn)))return null
 const eligible=new Map(inventory.productos.filter(p=>p.varianteId&&p.precioARS&&!p.stockCeroInformado).map(p=>[p.productoId,p]))
 const current=approved.filter(id=>eligible.has(id)),missing=approved.filter(id=>!eligible.has(id))
 const items=current.length?mirrorSelection(inventory,current):[]
 if(!items)return null
 return {selectedIds:[...approved],items,missingIds:missing,observedAt:inventory.consultadoEn}
}
