'use client'
import {useEffect,useState} from 'react'
import s from './RetoVentas.module.css'
type Mode='pilot'|'live'
type Counts={status:'lista'|'denegado'|'incompleto'|'error';dryRun:boolean;mode:Mode;seen:number;imported:number;wouldImport:number;alreadyImported:number;reviewRequired:number;manualCollision:number;skipped:number;motivos?:Record<string,number>}
type Estado={status:'lista';mode:Mode;ultimo:Counts|null;terminado:string|null;requierenRevision:number;enCurso:boolean}|{status:'deshabilitado'|'error';mode:Mode}
const endpoint='/api/admin/reto-whop-sales-sync'
const reasons:Record<string,string>={not_paid:'Sin cobro confirmado',refund_or_dispute:'Devolución o disputa',out_of_edition:'Fuera del período',payment_incomplete:'Información de cobro incompleta',membership_unverified:'Compra no vinculada',affiliate_unverified:'Afiliación no comprobada',commission_unverified:'Comisión no comprobada',currency_mismatch:'Moneda no conciliada',provider_changed:'Información actualizada por Whop'}
const keys=['seen','imported','wouldImport','alreadyImported','reviewRequired','manualCollision','skipped'] as const
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
function count(x:unknown):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=10000}
function mode(x:unknown):x is Mode{return x==='pilot'||x==='live'}
function counts(x:unknown):x is Counts{
 return obj(x)&&mode(x.mode)&&['lista','denegado','incompleto','error'].includes(String(x.status))&&typeof x.dryRun==='boolean'&&keys.every(k=>count(x[k]))&&(x.motivos===undefined||obj(x.motivos)&&Object.entries(x.motivos).every(([k,v])=>Object.hasOwn(reasons,k)&&count(v)))
}
function estado(x:unknown):x is Estado{
 return obj(x)&&mode(x.mode)&&(x.status==='deshabilitado'||x.status==='error'||x.status==='lista'&&(x.ultimo===null||counts(x.ultimo)&&x.ultimo.mode===x.mode)&&(x.terminado===null||typeof x.terminado==='string'&&Number.isFinite(Date.parse(x.terminado)))&&count(x.requierenRevision)&&typeof x.enCurso==='boolean')
}
async function fetchState(signal?:AbortSignal):Promise<Estado>{const res=await fetch(endpoint,{cache:'no-store',credentials:'same-origin',signal}),raw:unknown=await res.json();if(!res.ok||!estado(raw))throw Error();return raw}
const messages:Record<string,string>={ocupado:'Ya se está consultando Whop, o todavía no pasaron dos minutos. Esperá antes de intentar de nuevo.',deshabilitado:'La conexión de ventas todavía no está habilitada.',denegado:'Whop no autorizó la consulta. No se confirmaron ventas nuevas.',incompleto:'No pudimos completar todas las comprobaciones. No tomes este resultado como un cierre de ventas.',error:'No pudimos terminar la consulta. Revisá el historial antes de repetirla.'}
/** Private admin-only operational panel. No provider IDs, buyer data or raw
 * provider messages are rendered. Clicking check never credits a sale. */
export default function RetoWhopSalesSyncAdmin({onSynced}:{onSynced:(mode:Mode)=>Promise<void>}){
 const [state,setState]=useState<Estado|null>(null),[report,setReport]=useState<Counts|null>(null),[busy,setBusy]=useState<'status'|'dry'|'sync'|null>(null),[notice,setNotice]=useState(''),[confirmed,setConfirmed]=useState(false)
 async function check(){
  try{setState(await fetchState())}
  catch{setState(null);setNotice('No pudimos consultar el estado de la conexión.')}
 }
 useEffect(()=>{const c=new AbortController();void fetchState(c.signal).then(raw=>{if(!c.signal.aborted)setState(raw)}).catch(()=>{if(!c.signal.aborted){setState(null);setNotice('No pudimos consultar el estado de la conexión.')}});return()=>c.abort()},[])
 async function update(){if(busy)return;setBusy('status');setNotice('');setReport(null);setConfirmed(false);try{await check()}finally{setBusy(null)}}
 async function run(dryRun:boolean){
  if(busy||state?.status!=='lista'||state.enCurso||!dryRun&&(!confirmed||!state.ultimo?.dryRun||state.ultimo.status!=='lista'))return
  setBusy(dryRun?'dry':'sync');setConfirmed(false);setNotice('')
  try{
   const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(dryRun?{dryRun:true}:{dryRun:false,confirmed:true})}),raw:unknown=await res.json()
   if(counts(raw)&&raw.dryRun===dryRun&&raw.mode===state.mode){
    setReport(raw);setNotice(raw.status==='lista'?dryRun?'Comprobación terminada. No se registró ninguna venta.':'Sincronización terminada. Solo se registraron las ventas verificadas.':messages[raw.status])
    if(!dryRun)await onSynced(raw.mode)
   }else{setNotice(obj(raw)&&typeof raw.status==='string'&&Object.hasOwn(messages,raw.status)?messages[raw.status]:'No pudimos confirmar el resultado. Consultá el estado antes de repetir la acción.')}
   await check()
  }catch{setNotice('No pudimos confirmar el resultado. Consultá el estado antes de repetir la acción.');await check()}
  finally{setBusy(null)}
 }
 const ready=state?.status==='lista',latest=report?.mode===state?.mode?report:ready?state.ultimo:null
 const checked=ready&&state.ultimo?.dryRun===true&&state.ultimo.status==='lista'
 const canWrite=checked&&!state.enCurso&&!busy&&confirmed
 return <section className={`${s.panel} ${s.whopSyncPanel}`} aria-labelledby="whop-sync-title">
  <div className={s.cardHead}><div><p className={s.sectionLabel}>Ventas verificadas</p><h2 id="whop-sync-title">Conexión con Whop</h2><p className={s.help}>Comprobá los cobros y las comisiones reales antes de incorporarlos al tablero.</p></div><span className={`${s.badge} ${ready?s.approved:''}`}>{ready?state.mode==='pilot'?'Prueba privada':'Conexión activa':state?.status==='deshabilitado'?'No habilitada':'Por comprobar'}</span></div>
  {ready&&<><p className={s.status}>{state.mode==='pilot'?'Solo se revisan las dos operaciones autorizadas de prueba. No suman al ranking público.':'Solo se incorporan cobros atribuidos y verificados.'} {state.enCurso?'Hay una consulta en curso.':''}</p>
   {latest&&<><div className={s.whopSyncMetrics} aria-label="Resultado de la última consulta">
    <div><span>Operaciones comprobadas</span><strong>{latest.seen}</strong></div><div><span>{latest.dryRun?'Listas para registrar':'Nuevas registradas'}</span><strong>{latest.dryRun?latest.wouldImport:latest.imported}</strong></div><div><span>Ya registradas</span><strong>{latest.alreadyImported}</strong></div><div><span>Revisión requerida</span><strong>{latest.reviewRequired+latest.manualCollision}</strong></div><div><span>No incorporadas</span><strong>{latest.skipped}</strong></div>
   </div>{latest.motivos&&Object.keys(latest.motivos).length>0&&<p className={s.help}>Detalle de comprobación: {Object.entries(latest.motivos).map(([k,v])=>reasons[k]+': '+v).join(' · ')}.</p>}<p className={s.help}>{latest.dryRun?'Último control sin cambios.':'Última sincronización.'} {latest.status!=='lista'?'La comprobación quedó incompleta.':''}</p></>}
   {!!state.requierenRevision&&<p className={s.status}>{state.requierenRevision} operaciones requieren revisión. No se descuentan ni modifican comisiones sin evidencia del proveedor.</p>}
   {state.terminado&&<p className={s.help}>Última consulta: {new Date(state.terminado).toLocaleString('es-AR',{timeZone:'America/Argentina/Cordoba',hourCycle:'h23'})} (Argentina).</p>}
   <div className={s.actions}><button type="button" className={`${s.button} ${s.secondary}`} disabled={!!busy||state.enCurso} onClick={()=>void run(true)}>{busy==='dry'?'Comprobando…':'Comprobar ventas'}</button></div>
   <label className={s.check}><input type="checkbox" checked={confirmed} disabled={!checked||!!busy||state.enCurso} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo registrar únicamente las operaciones verificadas. No realiza cobros ni cambia comisiones.</label>
   <button type="button" className={s.button} disabled={!canWrite} onClick={()=>void run(false)}>{busy==='sync'?'Sincronizando…':'Registrar ventas verificadas'}</button>
   <p className={s.help}>Primero comprobá las ventas sin registrar cambios. Esperá dos minutos entre consultas. Una devolución o disputa se deja pendiente de revisión.</p>
  </>}
  {!ready&&<p className={s.help}>{state?.status==='deshabilitado'?'La importación no está habilitada en este momento. Las cargas manuales mantienen su funcionamiento.':'Consultá el estado de la conexión.'}</p>}
  <button type="button" className={`${s.button} ${s.secondary}`} disabled={!!busy} onClick={()=>void update()}>{busy==='status'?'Consultando…':'Actualizar estado'}</button>
  {notice&&<p role="status" aria-live="polite" className={s.status}>{notice}</p>}
 </section>
}
