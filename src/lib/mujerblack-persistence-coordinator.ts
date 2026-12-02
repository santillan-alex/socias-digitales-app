/** Dormant persistence coordinators. No provider or database connection is opened here.
 * Only a reviewed server adapter may supply the authority and transactional stores.
 */
import { planReconciliacionCatalogo, reconciliacionCatalogoHabilitada, type SelectionIntent } from './whop-catalog-reconcile'
import { iniciarRegistroManual, planRegistroManual, registroManualEnviosHabilitado, type ObservacionPedido, type RegistroManual } from './mujerblack-manual-envios'
import type { InventoryResult } from './whop-inventory'
import type { MirrorPrivate } from './whop-public-catalog'
type Env=Record<string,string|undefined>
type Autoridad={verificarAdminActivo:()=>Promise<{id:string}|null>}
type AccionManual=Parameters<typeof planRegistroManual>[2]
export type RegistroEnvioVista={revision:number;estado:RegistroManual['estado'];quoteRevision:number|null;cotizacion:RegistroManual['cotizacion'];fleteCentavos:number|null;tracking:string|null}
export type RegistroStore={
 leer:(paymentId:string)=>Promise<RegistroManual|null>;
 // One DB transaction: create parent only if absent/rev=0, lock same payment parent,
 // compare revision, append immutable event with unique action id, update revision.
 compareAndAppend:(input:{actorId:string;paymentId:string;expectedRevision:number;next:RegistroManual})=>Promise<'guardado'|'conflicto'|'desconocido'>
}
type RegistroDeps=Autoridad&{observarPedido:(id:string)=>Promise<ObservacionPedido|null>;store:RegistroStore}
type RegistroResultado={estado:'deshabilitado'|'denegado'|'requiere_revision'|'conflicto'|'invalido'|'error'}|{estado:'guardado'|'repetido';vista:RegistroEnvioVista}
const pagoId=(s:unknown):s is string=>typeof s==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(s)
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)
function canonical(x:unknown):unknown{
 if(Array.isArray(x))return x.map(canonical)
 if(x!==null&&typeof x==='object')return Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>[k,canonical(v)]))
 return x
}
const equals=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
export function vistaRegistroManual(r:RegistroManual):RegistroEnvioVista{
 const q=r.cotizacion
 return {revision:r.revision,estado:r.estado,quoteRevision:r.quoteRevision,cotizacion:q?{importeCentavos:q.importeCentavos,destinoPostal:q.destinoPostal,entrega:q.entrega,pesoGramos:q.pesoGramos,altoCm:q.altoCm,anchoCm:q.anchoCm,largoCm:q.largoCm,cotizadaAt:q.cotizadaAt,venceAt:q.venceAt}:null,fleteCentavos:r.fleteCentavos,tracking:r.tracking}
}
/** No user input can supply actor identity, paid observation or next persisted state. */
export async function guardarRegistroManual(input:{paymentId:string;accion:AccionManual},env:Env,deps:RegistroDeps,ahora=()=>Date.now()):Promise<RegistroResultado>{
 if(!registroManualEnviosHabilitado(env))return {estado:'deshabilitado'}
 if(!input||!pagoId(input.paymentId))return {estado:'invalido'}
 try{
  const actor=await deps.verificarAdminActivo()
  if(!actor||!uuid(actor.id))return {estado:'denegado'}
  const observacion=await deps.observarPedido(input.paymentId)
  if(!observacion||observacion.paymentId!==input.paymentId)return {estado:'requiere_revision'}
  const previo=await deps.store.leer(input.paymentId)
  const r=previo??iniciarRegistroManual(observacion,ahora())
  if(!r)return {estado:'requiere_revision'}
  const next=planRegistroManual(r,observacion,input.accion,ahora())
  if(next.estado==='repetido')return {estado:'repetido',vista:vistaRegistroManual(next.registro)}
  if(next.estado!=='propuesta')return {estado:next.estado}
  // Re-check actor immediately before write; SQL must independently enforce this.
  const vigente=await deps.verificarAdminActivo()
  if(vigente?.id!==actor.id)return {estado:'denegado'}
  const result=await deps.store.compareAndAppend({actorId:actor.id,paymentId:input.paymentId,expectedRevision:r.revision,next:next.registro})
  if(result==='conflicto')return {estado:'conflicto'}
  if(result!=='guardado')return {estado:'requiere_revision'}
  const readback=await deps.store.leer(input.paymentId)
  if(!readback||!equals(readback,next.registro))return {estado:'requiere_revision'}
  return {estado:'guardado',vista:vistaRegistroManual(readback)}
 }catch{return {estado:'error'}}
}
type CatalogSnapshot={revision:number|null;observedAt:string|null;items:MirrorPrivate[]}
type CatalogRead={intent:SelectionIntent;snapshot:CatalogSnapshot}
export type CatalogStore={
 leer:()=>Promise<CatalogRead|null>;
 // One reviewed database transaction; compare both revisions, leave desired
 // selection and selection revision unchanged, publish observed snapshot only.
 compareAndRefresh:(input:{expected:{selectionRevision:number;snapshotRevision:number|null};observedAt:string;items:MirrorPrivate[]})=>Promise<'guardado'|'conflicto'|'desconocido'>
}
type CatalogDeps=Autoridad&{leerInventarioVerificado:()=>Promise<InventoryResult>;store:CatalogStore}
type ReconcileResult={estado:'deshabilitado'|'denegado'|'requiere_revision'|'conflicto'|'sin_cambio'|'invalido'|'error'}|{estado:'guardado';revision:number;pendientes:string[]}
export async function reconciliarCatalogoPrivado(env:Env,deps:CatalogDeps,ahora=()=>Date.now()):Promise<ReconcileResult>{
 if(!reconciliacionCatalogoHabilitada(env))return {estado:'deshabilitado'}
 try{
  const actor=await deps.verificarAdminActivo()
  if(!actor||!uuid(actor.id))return {estado:'denegado'}
  const previo=await deps.store.leer()
  if(!previo)return {estado:'requiere_revision'}
  const expected={selectionRevision:previo.intent.revision,snapshotRevision:previo.snapshot.revision}
  const plan=planReconciliacionCatalogo(previo.intent,previo.snapshot.revision,expected,await deps.leerInventarioVerificado(),ahora())
  if(plan.estado!=='propuesta')return {estado:plan.estado}
  if(plan.requiereSoporteVacio)return {estado:'requiere_revision'}
  const vigente=await deps.verificarAdminActivo()
  if(vigente?.id!==actor.id)return {estado:'denegado'}
  const result=await deps.store.compareAndRefresh({expected,observedAt:plan.observedAt,items:plan.items})
  if(result==='conflicto')return {estado:'conflicto'}
  if(result!=='guardado')return {estado:'requiere_revision'}
  const readback=await deps.store.leer(),revision=(expected.snapshotRevision??0)+1
  if(!readback||readback.snapshot.revision!==revision||readback.snapshot.observedAt!==plan.observedAt||!equals(readback.snapshot.items,plan.items)||readback.intent.revision!==expected.selectionRevision||!equals(readback.intent.desiredIds,plan.desiredIds))return {estado:'requiere_revision'}
  return {estado:'guardado',revision,pendientes:[...plan.pendientes]}
 }catch{return {estado:'error'}}
}
