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
type Row=SingleCodeRecord&{alias:string|null}
export default function SingleCodeReview({initial}:{initial:Row[]}){
 const [rows,setRows]=useState(initial),[confirm,setConfirm]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[blocked,setBlocked]=useState(false),lock=useRef(false)
 async function review(row:Row,decision:'revisada'|'rechazada'){if(lock.current||blocked||decision==='revisada'&&!confirm[row.ownerId])return;lock.current=true;setBusy(true)
 try{const res=await fetch('/api/admin/whop-single-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerId:row.ownerId,expected:row.revision,decision,confirmed:true}),cache:'no-store',signal:AbortSignal.timeout(35000)}),d=await res.json();if(!res.ok){setBlocked(true);setMsg(diagnosticMessage(d?.diagnostic));return}if(d.record?.ownerId!==row.ownerId||d.record.revision!==row.revision+1||d.record.state!==decision)throw Error();setRows(old=>old.filter(x=>x.ownerId!==row.ownerId));setMsg('Revisión guardada. No habilita ventas automáticas.')}catch{setBlocked(true);setMsg('No pudimos comprobar la revisión. Actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}}
 return <section className="mt-6 divide-y divide-[#E7DDD5]">{!rows.length&&<p role="status">No hay solicitudes pendientes.</p>}{rows.map(row=><article key={row.ownerId} className="py-4"><h2 className="font-serif text-xl">{row.alias??'Muestra no vigente'}</h2>{row.reference&&<p className="mt-2 text-sm break-all">{row.reference.reference}</p>}<label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={confirm[row.ownerId]===true} onChange={e=>setConfirm(old=>({...old,[row.ownerId]:e.target.checked}))}/>Corroboré que esta referencia pertenece a la titular de esta cuenta Socias y que su afiliación de MujerBlack está aprobada. Whop debe confirmar el código exacto y su identidad. Esta revisión no acredita comisiones.</label><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy||blocked||!row.alias||!confirm[row.ownerId]} onClick={()=>void review(row,'revisada')} className="min-h-11 rounded-full bg-[#294A38] px-5 text-white disabled:opacity-50">Registrar revisión</button><button type="button" disabled={busy||blocked} onClick={()=>void review(row,'rechazada')} className="min-h-11 rounded-full border px-5">Rechazar</button></div></article>)}{msg&&<p role={blocked?'alert':'status'}>{msg}</p>}</section>
}
