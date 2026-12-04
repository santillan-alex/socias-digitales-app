'use client'
import {useRef,useState} from 'react'
import type {SingleCodeRecord} from '@/lib/whop-single-affiliate'
export function diagnosticMessage(reason:unknown):string{switch(reason){
 case 'whop_disabled':return 'La lectura de afiliaciones Whop todavía no está habilitada.'
 case 'whop_identity':return 'No pudimos comprobar la cuenta MujerBlack con la credencial actual.'
 case 'whop_http_401':return 'Whop rechazó la credencial (401). Revisá la conexión.'
 case 'whop_http_403':return 'Whop no autorizó la lectura de afiliaciones (403). Revisá el permiso Read affiliates.'
 case 'whop_http_404':return 'Whop no encontró el recurso de afiliaciones (404).'
 case 'whop_http_400':case 'whop_http_422':return 'Whop rechazó los parámetros de consulta. Revisá el contrato del servicio.'
 case 'whop_http_429':return 'Whop limitó temporalmente la consulta (429).'
 case 'whop_invalid_response':return 'La respuesta de Whop no coincide con el formato esperado.'
 case 'whop_incomplete':return 'Whop devolvió resultados incompletos; no se puede confirmar una coincidencia única.'
 case 'whop_no_exact_match':return 'Whop no devolvió una afiliación activa con ese usuario exacto. Revisá el código en el portal.'
 case 'whop_invalid_binding':return 'Whop encontró el usuario, pero la identidad, estado o cuenta no coincidieron.'
 case 'whop_product_both':return 'Whop confirmó inscripciones activas en ambos productos de prueba; no devolvió la vinculación global. No se guardó la revisión.'
 case 'whop_product_one':return 'Whop confirmó una inscripción activa de los dos productos de prueba; no devolvió la vinculación global. No se guardó la revisión.'
 case 'whop_product_none':return 'Whop no devolvió inscripciones activas en los productos de prueba ni la vinculación global.'
 case 'whop_product_incomplete':return 'La consulta de inscripciones de producto quedó incompleta; no se guardó la revisión.'
 case 'whop_product_invalid_response':case 'whop_product_invalid_binding':return 'Whop devolvió inscripciones de producto sin una identidad exacta confirmable.'
 case 'whop_product_http':case 'whop_product_transport':return 'No pudimos consultar las inscripciones de producto de Whop.'
 case 'whop_transport':return 'No pudimos consultar Whop en este momento.'
 case 'showcase_stale':return 'El catálogo personal o su autorización ya no está vigente.'
 case 'reference_stale':return 'No pudimos comprobar el enlace aportado en el catálogo autorizado.'
 case 'stale':case 'not_found':return 'La solicitud cambió o dejó de estar pendiente. Actualizá la página.'
 case 'duplicate_binding':return 'La identidad o código ya está vinculada a otra cuenta.'
 case 'db_write':case 'readback':case 'review_error':return 'No pudimos confirmar que la revisión quedara guardada. Actualizá antes de reintentar.'
 default:return 'No pudimos comprobar la revisión. Actualizá antes de reintentar.'
 }}
type MerchantApproval='legacy'|'ready'|'read_retry_ready'|'proof_pending'|'waiting'|'attempt_exists'|'disabled'|'created'|'already_active'|'blocked'|'identity_unconfirmed'|'read_unavailable'|'write_denied'|'write_unconfirmed'|'claimed'|'unavailable'
type Row=SingleCodeRecord&{alias:string|null;nombre?:string|null;merchantApproval?:MerchantApproval}
const isUpgrade=(row:Row)=>row.state==='revisada'&&row.binding?.proofKind==='product_affiliate'
const isMerchant=(row:Row)=>row.state!=='pendiente'||row.merchantApproval!==undefined&&row.merchantApproval!=='legacy'
const merchantConfirmed=(row:Row)=>row.merchantApproval==='created'||row.merchantApproval==='already_active'
const isProofPending=(row:Row)=>isUpgrade(row)&&row.merchantApproval==='proof_pending'
const isReadRetry=(row:Row)=>row.merchantApproval==='read_retry_ready'&&(row.state==='pendiente'||isUpgrade(row))
const canApproveMerchant=(row:Row)=>isProofPending(row)||isReadRetry(row)||row.merchantApproval==='ready'&&(row.state==='pendiente'||isUpgrade(row))
function merchantMessage(state:unknown):string{switch(state){
 case 'ready':return 'La alumna conectó Whop y envió su solicitud.'
 case 'read_retry_ready':return 'Falló la consulta anterior antes de enviar el alta. Podés volver a comprobar y autorizar la afiliación.'
 case 'proof_pending':return 'El alta ya está confirmada en Whop. Falta comprobar el acceso a todo el catálogo. No se volverá a crear la afiliación.'
 case 'created':case 'already_active':return 'Afiliación confirmada en Whop. La alumna puede continuar su vinculación sin otra aprobación de Flor.'
 case 'waiting':return 'Falta comprobar la identidad o la autorización de la alumna para solicitar el alta en Whop.'
 case 'disabled':return 'El alta de afiliadas desde Socias no está disponible en este momento.'
 case 'identity_unconfirmed':return 'No pudimos confirmar la identidad vinculada en Whop. Revisá la cuenta antes de continuar.'
 case 'read_unavailable':return 'No pudimos consultar la afiliación en Whop. No se confirmó el alta. Actualizá para comprobar si está disponible otro intento seguro.'
 case 'write_denied':return 'Whop no autorizó el alta. Revisá los permisos del negocio antes de continuar.'
 case 'blocked':return 'El estado de afiliación en Whop no permite confirmar el alta. Revisalo en el panel de Whop.'
 case 'write_unconfirmed':return 'No pudimos confirmar el resultado del alta. Revisá el panel de Whop; no repitas la operación.'
 case 'claimed':case 'attempt_exists':return 'Ya hay una operación registrada para esta afiliación. Revisá el panel de Whop antes de continuar.'
 default:return 'No pudimos confirmar el estado del alta. Actualizá y revisá el panel de Whop.'
}}
type EstadoComprobacionPendiente='pending'|'provider_verified'|'stale'|'blocked'|'unavailable'
const puedeComprobarPendiente=(row:Row)=>row.state==='pendiente'&&!!row.alias&&!!row.reference&&row.merchantApproval!==undefined&&['ready','read_retry_ready','claimed','attempt_exists','created','already_active','read_unavailable','write_unconfirmed','unavailable'].includes(row.merchantApproval)
function comprobacionPendienteUI(raw:unknown):EstadoComprobacionPendiente{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return 'unavailable'
 const estado=(raw as Record<string,unknown>).estado
 return estado==='pending'||estado==='provider_verified'||estado==='stale'||estado==='blocked'||estado==='unavailable'?estado:'unavailable'
}
function mensajeComprobacionPendiente(state:EstadoComprobacionPendiente):string{switch(state){
 case 'provider_verified':return 'Whop confirmó una afiliación activa para esta cuenta. La alumna puede tocar «Comprobar vinculación» para terminar. No se creó otra afiliación.'
 case 'pending':return 'Whop todavía no confirma una afiliación activa. La solicitud existente se conserva; la alumna no debe enviar otra.'
 case 'stale':return 'La solicitud cambió. Actualizá la lista antes de continuar.'
 case 'blocked':return 'No pudimos comprobar la autorización de esta solicitud. No se modificó la vinculación.'
 default:return 'No pudimos consultar el estado en Whop. La solicitud se conserva; probá nuevamente más tarde.'
}}
function merchantOutcome(raw:unknown):MerchantApproval{
 switch(raw){case 'created':case 'already_active':case 'blocked':case 'identity_unconfirmed':case 'read_unavailable':case 'write_denied':case 'write_unconfirmed':case 'attempt_exists':case 'disabled':case 'proof_pending':return raw;default:return 'unavailable'}
}
export default function SingleCodeReview({initial,limited=false}:{initial:Row[];limited?:boolean}){
 const [rows,setRows]=useState(initial),[checks,setChecks]=useState<Record<string,EstadoComprobacionPendiente>>({}),[confirm,setConfirm]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[blocked,setBlocked]=useState(false),lock=useRef(false),merchantAttempts=useRef(new Set<string>())
 async function review(row:Row,decision:'revisada'|'rechazada'){if(lock.current||blocked||row.state!=='pendiente'||isMerchant(row)||decision==='revisada'&&(!row.alias||!confirm[row.ownerId]))return;lock.current=true;setBusy(true)
 try{const res=await fetch('/api/admin/whop-single-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerId:row.ownerId,expected:row.revision,decision,confirmed:true}),cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await res.json();if(!res.ok){setBlocked(true);setMsg(diagnosticMessage(d?.diagnostic));return}if(d.record?.ownerId!==row.ownerId||d.record.revision!==row.revision+1||d.record.state!==decision)throw Error();setRows(old=>old.filter(x=>x.ownerId!==row.ownerId));setMsg(decision==='revisada'?'Conexión aprobada. El catálogo usará su código en los productos autorizados.':'Conexión rechazada. La alumna podrá enviar otro enlace.')}catch{setBlocked(true);setMsg('No pudimos comprobar la revisión. Actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}}
 async function approveMerchant(row:Row){
  if(lock.current||blocked||checks[row.ownerId]==='provider_verified'||checks[row.ownerId]==='stale'||merchantAttempts.current.has(row.ownerId)||!canApproveMerchant(row)||!row.alias||!confirm[row.ownerId])return
  merchantAttempts.current.add(row.ownerId);lock.current=true;setBusy(true);setMsg('')
  try{
   const res=await fetch('/api/admin/whop-reto-merchant-approval',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerId:row.ownerId,expected:row.revision,confirmed:true,...(isReadRetry(row)?{retry:true}:{})}),cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await res.json()
   const outcome=merchantOutcome(d?.estado),success=res.ok&&(outcome==='created'||outcome==='already_active')
   const status=success||outcome!=='created'&&outcome!=='already_active'?outcome:'unavailable'
   setRows(old=>old.map(x=>x.ownerId===row.ownerId?{...x,merchantApproval:status}:x))
   setConfirm(old=>({...old,[row.ownerId]:false}));setMsg(merchantMessage(status));if(!success)setBlocked(true)
  }catch{setBlocked(true);setRows(old=>old.map(x=>x.ownerId===row.ownerId?{...x,merchantApproval:'unavailable'}:x));setMsg(merchantMessage('unavailable'))}
  finally{lock.current=false;setBusy(false)}
 }
 async function comprobarPendiente(row:Row){
  if(lock.current||blocked||!puedeComprobarPendiente(row)||checks[row.ownerId]==='stale')return
  lock.current=true;setBusy(true)
  try{
   const r=await fetch('/api/admin/whop-single-code/comprobar-pendiente',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerId:row.ownerId,expected:row.revision,confirmed:true}),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await r.json(),estado=comprobacionPendienteUI(d)
   setChecks(prev=>({...prev,[row.ownerId]:estado==='provider_verified'&&!r.ok?'unavailable':estado}))
   if(estado==='provider_verified'&&r.ok)setConfirm(prev=>({...prev,[row.ownerId]:false}))
  }catch{setChecks(prev=>({...prev,[row.ownerId]:'unavailable'}))}
  finally{lock.current=false;setBusy(false)}
 }
 const pendientes=rows.filter(row=>!merchantConfirmed(row)&&(row.state==='pendiente'||isUpgrade(row))).length
 return <section aria-busy={busy} className="mt-6 space-y-4">
  <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] px-5 py-4">
   <span className="text-sm font-semibold text-[#294A38]">Solicitudes pendientes</span><span className="font-impact text-2xl font-bold tabular-nums text-[#294A38]">{pendientes}{limited?'+':''}</span>
   {limited&&<p className="basis-full text-xs text-[#655B56]">La lista puede estar incompleta. Actualizá para comprobar si hay más.</p>}
  </div>
  {!rows.length&&!limited&&<p role="status" className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm text-[#655B56]">No hay solicitudes pendientes.</p>}
  {rows.map(row=><article key={row.ownerId} className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0 flex-1">
     <h2 className="break-words font-impact text-xl font-semibold">{row.nombre||row.alias||'Alumna'}</h2>
     {row.reference&&<p className="mt-1 break-all text-sm leading-6 text-[#655B56]">Cuenta Whop: @{row.reference.code}</p>}
     {row.alias&&row.nombre&&<p className="break-all text-xs leading-5 text-[#655B56]">Catálogo: {row.alias}</p>}
    </div>
    <span className="rounded-full bg-[#E7EBE3] px-3 py-2 text-xs font-semibold text-[#294A38]">{merchantConfirmed(row)?'Confirmada':isUpgrade(row)?'Acceso al catálogo completo':isMerchant(row)?'Nueva afiliación':'Vinculación anterior'}</span>
   </div>
   {row.reference&&row.reference.reference!==row.reference.code&&<details className="mt-2"><summary className="min-h-11 cursor-pointer py-2 text-xs font-medium text-[#655B56]">Ver enlace aportado</summary><p className="break-all text-xs leading-5 text-[#655B56]">{row.reference.reference}</p></details>}
   {isMerchant(row)?<>
    <p className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-3 text-sm leading-6 text-[#294A38]">{isUpgrade(row)&&row.merchantApproval==='ready'?'La alumna está afiliada a un producto. Confirmá el acceso al catálogo completo sin cambiar las comisiones.':merchantMessage(row.merchantApproval)}</p>
    {puedeComprobarPendiente(row)&&<div className="mt-3 rounded-xl border border-[#D7E4D9] bg-[#EAF0E9] p-3 text-sm leading-6 text-[#294A38]"><p className="text-xs">Comprobá la solicitud existente en Whop. Esta consulta no crea afiliaciones ni cambia comisiones.</p><button type="button" disabled={busy||blocked||checks[row.ownerId]==='stale'} onClick={()=>void comprobarPendiente(row)} className="mt-2 inline-flex min-h-11 rounded-full border border-[#294A38] bg-white px-4 py-2 text-sm font-semibold text-[#294A38] disabled:opacity-50">{busy?'Comprobando…':'Comprobar vinculación'}</button>{checks[row.ownerId]&&<p role="status" className="mt-2 text-xs leading-5">{mensajeComprobacionPendiente(checks[row.ownerId])}</p>}{checks[row.ownerId]==='stale'&&<button type="button" onClick={()=>window.location.reload()} className="min-h-11 px-2 text-xs font-semibold underline">Actualizar lista</button>}</div>}
    {canApproveMerchant(row)&&checks[row.ownerId]!=='provider_verified'&&checks[row.ownerId]!=='stale'&&<>
     <label className="mt-3 flex min-h-11 items-start gap-3 py-2 text-sm leading-6"><input type="checkbox" className="mt-1" checked={confirm[row.ownerId]===true} disabled={busy||blocked} onChange={e=>setConfirm(old=>({...old,[row.ownerId]:e.target.checked}))}/>{isProofPending(row)?'Confirmo comprobar el alta existente. No se creará otra afiliación ni se cambiarán sus comisiones.':isReadRetry(row)?'Revisé su identidad y autorizo repetir la comprobación y el alta solo si sigue sin afiliación en Whop. No se cambian las comisiones.':isUpgrade(row)?'Autorizo su acceso al catálogo completo de MujerBlack, sin cambiar las comisiones.':'Revisé su identidad y autorizo su afiliación a MujerBlack, sin cambiar las comisiones.'}</label>
     <button type="button" disabled={busy||blocked||!row.alias||!canApproveMerchant(row)||!confirm[row.ownerId]} onClick={()=>void approveMerchant(row)} className="mt-3 min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{busy?'Comprobando…':isProofPending(row)?'Comprobar afiliación':isReadRetry(row)?'Reintentar comprobación y aceptar':isUpgrade(row)?'Habilitar catálogo completo':'Aceptar solicitud'}</button>
    </>}
   </>:<>
    <label className="mt-3 flex min-h-11 items-start gap-3 py-2 text-sm leading-6"><input type="checkbox" className="mt-1" checked={confirm[row.ownerId]===true} disabled={busy||blocked} onChange={e=>setConfirm(old=>({...old,[row.ownerId]:e.target.checked}))}/>Corroboré que el enlace pertenece a la titular de esta cuenta Socias y que su afiliación de MujerBlack está aprobada. Whop confirmará el código y la identidad. Esta revisión no acredita comisiones.</label>
    <div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={busy||blocked||!row.alias||!confirm[row.ownerId]} onClick={()=>void review(row,'revisada')} className="min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{busy?'Comprobando…':'Aprobar conexión'}</button><button type="button" disabled={busy||blocked} onClick={()=>void review(row,'rechazada')} className="min-h-11 rounded-full border border-[#D8CFC8] px-5 py-3 text-sm font-semibold text-[#294A38] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Rechazar</button></div>
   </>}
  </article>)}
  {msg&&<p role={blocked?'alert':'status'} className={`rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-4 text-sm leading-6 ${blocked?'text-[#7C1D2A]':'text-[#294A38]'}`}>{msg}</p>}
  {blocked&&<button type="button" onClick={()=>window.location.reload()} className="min-h-11 rounded-full border border-[#D8CFC8] px-5 py-3 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Actualizar y comprobar</button>}
 </section>
}
