'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import type {OrderDto} from '@/lib/whop-orders'
import EstadoPedido from '@/components/pedidos/EstadoPedido'
import { ESTADOS_SEGUIMIENTO_PEDIDO, estadoSeguimientoPedido, enlacePagoEnvioUI, leerSeguimientoAdminUI, leerSeguimientosGuardadosUI, confirmarSeguimientoAdminUI, requiereRevisionComprobanteUI, fechaSeguimientoUI, fechaHoraSeguimientoUI, urlWhatsappAfiliadaUI, type EstadoSeguimientoPedido, type SeguimientoAdminPedido, type PedidoGuardadoAdmin } from '@/lib/pedidos-seguimiento-ui'

type PedidoReciente = Omit<OrderDto,'seguimiento'> & { seguimiento: SeguimientoAdminPedido | null }
type Feedback = { mensaje: string; error: boolean }
const dinero=(x:OrderDto['charged'])=>x?new Intl.NumberFormat('es-AR',{style:'currency',currency:x.currency.toUpperCase()}).format(Number(x.amount)):'Sin comprobar'
const boton='inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-[#294A38] px-4 py-2 text-center text-sm font-semibold leading-5 text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
function pagoTexto(p:OrderDto['paymentStatus']){return ({pagado:"Pagado",reembolsado:"Reembolsado",reembolso_parcial:"Reembolso parcial",revision:"En revisión"})[p]??"Sin comprobar"}

function AfiliadaPedido({seguimiento}:{seguimiento:SeguimientoAdminPedido|null}){
 const afiliada=seguimiento?.afiliada, whatsapp=afiliada?.whatsapp?urlWhatsappAfiliadaUI(afiliada.whatsapp):null
 return <div className="min-w-0 rounded-xl border border-[#D7E4D9] bg-[#EAF0E9] p-3"><p className="text-xs font-semibold text-[#294A38]">Afiliada de esta venta</p>{afiliada?<><p className="mt-2 text-sm font-semibold [overflow-wrap:anywhere]">{afiliada.nombre}</p><p className="mt-1 text-sm leading-5 text-[#294A38] [overflow-wrap:anywhere]">{afiliada.whatsapp??'Sin teléfono registrado'}</p>{whatsapp&&<a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>Abrir WhatsApp ↗</a>}</>:<p className="mt-2 text-sm leading-5 text-[#655B56]">Sin afiliada comprobada</p>}</div>
}

function SeguimientoControl({s,elegido,enlaceElegido,onElegir,onEnlace,onGuardar,revisionConfirmada,onRevisar,busy,saving,bloqueado,feedback}:{s:SeguimientoAdminPedido|null;elegido?:EstadoSeguimientoPedido;enlaceElegido?:string;onElegir:(v:EstadoSeguimientoPedido)=>void;onEnlace:(v:string)=>void;onGuardar:()=>void;revisionConfirmada:boolean;onRevisar:(v:boolean)=>void;busy:boolean;saving:boolean;bloqueado:boolean;feedback?:Feedback}){
 if(!s)return <div className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#F4EFEA] p-3 text-sm text-[#655B56]">Estado sin comprobar. Verificá este pedido en Whop antes de actualizar el envío.</div>
 const actual=elegido??s.estado
 const raw=enlaceElegido??s.enlacePagoEnvio??''
 const enlace=actual==='envio_pago_pendiente'&&raw.trim()?enlacePagoEnvioUI(raw.trim()):null
 const invalido=actual==='envio_pago_pendiente'&&!!raw.trim()&&!enlace
 const cambio=actual!==s.estado||enlace!==s.enlacePagoEnvio
 const exigeRevision=requiereRevisionComprobanteUI(s,actual)
 return <div className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold text-[#294A38]">Estado informado por Flor</p><p className="mt-1 text-xs leading-5 text-[#746A64]">{s.actualizadoAt?'Último cambio: '+fechaHoraSeguimientoUI(s.actualizadoAt):'Recibido · todavía no hay una actualización guardada.'}</p></div><EstadoPedido estado={s.estado}/></div>
  {(s.comprobanteDisponible||s.estado==='envio_pago_informado')&&<div role="status" className="mt-3 min-w-0 rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3"><p className="text-xs font-semibold leading-5 text-[#774917]">{s.comprobanteRevisado?'Comprobante de envío revisado por Flor':s.comprobanteDisponible?'Envío pagado informado · comprobante pendiente de revisión':'Pago informado · sin comprobante adjunto'}</p><p className="mt-1 text-xs leading-5 text-[#655B56]">{s.comprobanteRevisado?'El comprobante ya fue revisado.':s.comprobanteDisponible?'Comprobá el pago antes de preparar o despachar. Este aviso no confirma el cobro.':'Volvé a solicitar el comprobante antes de preparar o despachar.'}</p>{s.comprobanteDisponible&&<a href={'/api/admin/pedidos/seguimiento/'+encodeURIComponent(s.id)+'/comprobante'} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>Ver comprobante de envío ↗</a>}</div>}
  {s.editable?<div className="mt-3 space-y-3">
   <label className="block min-w-0 text-xs font-medium text-[#655B56]">Cambiar estado <select value={actual} disabled={busy||bloqueado} onChange={e=>{if(estadoSeguimientoPedido(e.target.value))onElegir(e.target.value)}} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 py-2 text-base text-[#211C19] focus-visible:outline-2 focus-visible:outline-[#294A38] disabled:opacity-50">{Object.entries(ESTADOS_SEGUIMIENTO_PEDIDO).filter(([id])=>id!=='envio_pago_informado'||s.estado===id).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   {actual==='envio_pago_pendiente'&&<label className="block min-w-0 text-xs font-medium text-[#655B56]">Enlace de pago del envío (opcional)<input type="url" inputMode="url" value={raw} maxLength={500} placeholder="https://www.andreani.com/…" disabled={busy||bloqueado} aria-invalid={invalido} onChange={e=>onEnlace(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-[#294A38] disabled:opacity-50"/><span className="mt-1 block text-xs leading-5">Pegá el enlace de Andreani que ya comprobaste. La afiliada podrá copiarlo y reenviarlo a su clienta. No se genera un cobro ni se envía automáticamente.</span>{invalido&&<span role="alert" className="mt-1 block text-[#7C1D2A]">Ingresá un enlace admitido de Andreani o dejá el campo vacío.</span>}</label>}
   {actual!=='envio_pago_pendiente'&&!!s.enlacePagoEnvio&&<p className="text-xs leading-5 text-[#655B56]">Al cambiar el estado, se retira este enlace del seguimiento.</p>}
   {exigeRevision&&<div className="rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3">{s.comprobanteDisponible?<label className="flex min-h-11 items-start gap-2 text-xs font-semibold leading-5 text-[#774917]"><input type="checkbox" checked={revisionConfirmada} disabled={busy||bloqueado} onChange={e=>onRevisar(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#294A38]"/><span>Revisé el comprobante y confirmé el pago del envío.</span></label>:<p role="alert" className="text-xs leading-5 text-[#774917]">Falta un comprobante. Solicitá el pago nuevamente antes de continuar con el despacho.</p>}</div>}
   <button type="button" disabled={busy||bloqueado||!cambio||invalido||exigeRevision&&(!s.comprobanteDisponible||!revisionConfirmada)} onClick={onGuardar} className={`${boton} border-transparent bg-[#294A38] !text-white`}>{saving?'Guardando…':'Guardar seguimiento'}</button>
  </div>:<><p className="mt-3 text-xs leading-5 text-[#7C1D2A]">No se puede editar: el pago o los datos de este pedido requieren comprobación.</p>{s.estado==='envio_pago_pendiente'&&s.enlacePagoEnvio&&<label className="mt-2 block text-xs font-medium text-[#655B56]">Enlace guardado<input readOnly value={s.enlacePagoEnvio} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 text-sm"/></label>}</>}
  {feedback&&<p role={feedback.error?'alert':'status'} className={`mt-3 break-words text-xs leading-5 ${feedback.error?'text-[#7C1D2A]':'text-[#294A38]'}`}>{feedback.mensaje}</p>}
 </div>
}

export default function PedidosWhop({habilitado,seguimientoHabilitado=false}:{habilitado:boolean;seguimientoHabilitado?:boolean}){
 const [pedidos,setPedidos]=useState<PedidoReciente[]|null>(null),[estado,setEstado]=useState(''),[unknown,setUnknown]=useState(0),[cargando,setCargando]=useState(false)
 const [guardados,setGuardados]=useState<PedidoGuardadoAdmin[]|null>(null),[cargandoGuardados,setCargandoGuardados]=useState(false),[errorGuardados,setErrorGuardados]=useState('')
 const [filtro,setFiltro]=useState<'todos'|EstadoSeguimientoPedido|'sin_comprobar'>('todos')
 const [elegidos,setElegidos]=useState<Record<string,EstadoSeguimientoPedido>>({}),[enlaces,setEnlaces]=useState<Record<string,string>>({}),[feedback,setFeedback]=useState<Record<string,Feedback>>({}),[bloqueados,setBloqueados]=useState<Record<string,boolean>>({}),[guardando,setGuardando]=useState<string|null>(null),[revisados,setRevisados]=useState<Record<string,boolean>>({})
 const enCurso=useRef(false),guardandoRef=useRef(false),historiaRef=useRef<AbortController|null>(null),versionAcceso=useRef(0)
 const denegar=useCallback(()=>{versionAcceso.current++;setPedidos(null);setGuardados(null);setEstado('No pudimos comprobar tu acceso. Ingresá nuevamente.');setErrorGuardados('')},[])
 const cargarGuardados=useCallback(async()=>{
  if(!seguimientoHabilitado||historiaRef.current)return
  const c=new AbortController(),version=versionAcceso.current;historiaRef.current=c;setCargandoGuardados(true);setErrorGuardados('');setGuardados(null)
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])});const d=await r.json()
   if(c.signal.aborted||version!==versionAcceso.current)return
   if(r.status===401||r.status===403){denegar();return}
   const rows=r.ok?leerSeguimientosGuardadosUI(d):null
   if(!rows)throw Error()
   setGuardados(rows)
  }catch{if(!c.signal.aborted&&version===versionAcceso.current)setErrorGuardados('No pudimos comprobar los seguimientos guardados. Volvé a intentar.')}
  finally{if(historiaRef.current===c){historiaRef.current=null;if(!c.signal.aborted)setCargandoGuardados(false)}}
 },[seguimientoHabilitado,denegar])
 useEffect(()=>{void cargarGuardados();return()=>{historiaRef.current?.abort();historiaRef.current=null}},[cargarGuardados])

 async function consultarWhop(){
  if(enCurso.current||!habilitado)return;const version=versionAcceso.current;enCurso.current=true;setCargando(true);setEstado('');setPedidos(null);setUnknown(0)
  try{const r=await fetch('/api/admin/pedidos/whop',{method:'POST',cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(45000)});const d=await r.json();
   if(version!==versionAcceso.current)return
   if(r.status===401||r.status===403){denegar();return}
   if(!r.ok||d.estado!=='lista'||!Array.isArray(d.pedidos))throw Error()
   const rows:PedidoReciente[]=d.pedidos.map((p:OrderDto & {seguimiento?:unknown})=>({...p,seguimiento:seguimientoHabilitado?leerSeguimientoAdminUI(p.seguimiento,p.paymentId):null}))
   if(new Set(rows.map(p=>p.paymentId)).size!==rows.length)throw Error()
   setPedidos(rows);setUnknown(Number.isInteger(d.sinClasificar)&&d.sinClasificar>=0?d.sinClasificar:0);setEstado('Lista consultada en Whop. Verificá nuevamente antes de despachar.')
  }catch{if(version===versionAcceso.current)setEstado('No pudimos consultar los pedidos completos. Usá el panel de Whop para comprobarlos.')}finally{enCurso.current=false;setCargando(false)}
 }
 async function actualizar(){
  if(guardandoRef.current||enCurso.current||historiaRef.current)return
  setFeedback({});setBloqueados({});setElegidos({});setEnlaces({});setRevisados({})
  await Promise.all([consultarWhop(),cargarGuardados()])
 }
 function elegir(id:string,v:EstadoSeguimientoPedido){setRevisados(prev=>({...prev,[id]:false}));setElegidos(prev=>({...prev,[id]:v}));setFeedback(prev=>{const next={...prev};delete next[id];return next})}
 function elegirEnlace(id:string,v:string){setEnlaces(prev=>({...prev,[id]:v}));setFeedback(prev=>{const next={...prev};delete next[id];return next})}
 async function guardar(s:SeguimientoAdminPedido){
  const deseado=elegidos[s.id]??s.estado,raw=(enlaces[s.id]??s.enlacePagoEnvio??'').trim()
  const enlace=deseado==='envio_pago_pendiente'&&raw?enlacePagoEnvioUI(raw):null
  const exigeRevision=requiereRevisionComprobanteUI(s,deseado),confirmarRevision=exigeRevision&&s.comprobanteDisponible&&revisados[s.id]===true
  if(!seguimientoHabilitado||!s.editable||(deseado==='envio_pago_pendiente'&&!!raw&&!enlace)||(s.estado===deseado&&s.enlacePagoEnvio===enlace)||exigeRevision&&!confirmarRevision||bloqueados[s.id]||guardandoRef.current||enCurso.current||historiaRef.current)return
  guardandoRef.current=true;setGuardando(s.id)
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:s.id,revision:s.revision,estado:deseado,enlacePagoEnvio:enlace,...(confirmarRevision?{comprobanteRevisado:true}:{})}),signal:AbortSignal.timeout(40000)})
   const d=await r.json()
   if(r.status===401||r.status===403){denegar();return}
   if(r.status===409){setFeedback(p=>({...p,[s.id]:{error:true,mensaje:'El pedido cambió. Actualizá los pedidos antes de volver a guardar.'}}));setBloqueados(p=>({...p,[s.id]:true}));return}
   const actualizado=r.ok?confirmarSeguimientoAdminUI(d.seguimiento,s,deseado,enlace,confirmarRevision):null
   if(!actualizado)throw Error()
   setPedidos(prev=>prev?.map(p=>p.paymentId===s.id?{...p,seguimiento:actualizado}:p)??null)
   setGuardados(prev=>prev?.map(p=>p.id===s.id?{...p,...actualizado}:p)??null)
   setElegidos(prev=>({...prev,[s.id]:actualizado.estado}));setEnlaces(prev=>({...prev,[s.id]:actualizado.enlacePagoEnvio??''}))
   setRevisados(prev=>({...prev,[s.id]:false}));setFeedback(p=>({...p,[s.id]:{error:false,mensaje:'Seguimiento guardado. Ya se refleja en el seguimiento.'}}))
  }catch{
   setFeedback(p=>({...p,[s.id]:{error:true,mensaje:'No pudimos confirmar que se guardó. Actualizá los pedidos antes de reintentar.'}}));setBloqueados(p=>({...p,[s.id]:true}))
  }finally{guardandoRef.current=false;setGuardando(null)}
 }
 const recienteIDs=new Set(pedidos?.map(p=>p.paymentId)??[])
 const resto=(guardados??[]).filter(p=>!recienteIDs.has(p.id))
 const coincide=(s:SeguimientoAdminPedido|null)=>filtro==='todos'||(filtro==='sin_comprobar'?!s:s?.estado===filtro)
 const seguimientoReciente=(p:PedidoReciente)=>{
  const historico=(guardados??[]).find(g=>g.id===p.paymentId)
  return historico&&(!p.seguimiento||historico.revision>p.seguimiento.revision)?{...historico,editable:false}:p.seguimiento
 }
 const recientesFiltrados=(pedidos??[]).filter(p=>coincide(seguimientoReciente(p))),guardadosFiltrados=resto.filter(coincide)
 const ocupado=cargando||cargandoGuardados||guardando!==null
 const control=(s:SeguimientoAdminPedido|null)=><SeguimientoControl s={s} elegido={s?elegidos[s.id]:undefined} enlaceElegido={s?enlaces[s.id]:undefined} onElegir={v=>{if(s)elegir(s.id,v)}} onEnlace={v=>{if(s)elegirEnlace(s.id,v)}} onGuardar={()=>{if(s)void guardar(s)}} revisionConfirmada={!!(s&&revisados[s.id])} onRevisar={value=>{if(s)setRevisados(prev=>({...prev,[s.id]:value}))}} busy={ocupado} saving={!!s&&guardando===s.id} bloqueado={!!(s&&bloqueados[s.id])} feedback={s?feedback[s.id]:undefined}/>
 return <section aria-labelledby="pedidos-whop-titulo" className="mt-8 min-w-0">
  <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 id="pedidos-whop-titulo" className="font-serif text-2xl font-semibold">Pedidos de Whop</h2><p className="mt-2 text-xs leading-5 text-[#746A64]">{seguimientoHabilitado?'Consultá las ventas recientes y registrá el estado de entrega. Los seguimientos guardados se conservan después de siete días.':'Consulta acotada a pagos de los últimos siete días. Solo lectura. No realiza cobros ni despachos.'}</p></div>{(habilitado||seguimientoHabilitado)&&<button type="button" disabled={ocupado} onClick={()=>void actualizar()} className={`${boton} bg-[#294A38] !text-white`}>{cargando||cargandoGuardados?'Consultando…':pedidos===null&&habilitado?'Consultar ventas':'Actualizar pedidos'}</button>}</div>
  {!habilitado&&<p role="status" className="mt-4 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm leading-6 text-[#655B56]">La consulta de ventas recientes todavía no está disponible. Verificá los pedidos en Whop.</p>}
  {seguimientoHabilitado&&<p className="mt-3 text-xs leading-5 text-[#655B56]">Las actualizaciones son manuales y no modifican Whop, sus cobros, stock o comisiones. No son seguimiento automático del transporte.</p>}
  {estado&&<p role="status" className="mt-3 break-words text-sm leading-5 text-[#655B56]">{estado}</p>}
  {unknown>0&&<p role="alert" className="mt-2 rounded-xl bg-[#F4CAD8]/50 p-3 text-sm">{unknown} pagos necesitan clasificación manual antes de mostrarse como pedidos físicos.</p>}
  {cargandoGuardados&&<p role="status" className="mt-4 text-sm text-[#655B56]">Comprobando los seguimientos guardados…</p>}
  {errorGuardados&&<p role="alert" className="mt-4 rounded-xl border border-[#EC9BB6] bg-[#FFFDFA] p-3 text-sm text-[#7C1D2A]">{errorGuardados}</p>}
  {seguimientoHabilitado&&((pedidos?.length??0)>0||(guardados?.length??0)>0)&&<label className="mt-5 block max-w-xs text-xs font-semibold text-[#294A38]">Filtrar por estado<select value={filtro} onChange={e=>setFiltro(e.target.value as typeof filtro)} className="mt-1 min-h-11 w-full rounded-xl border border-[#E7DDD5] bg-white px-3 text-base text-[#211C19]"><option value="todos">Todos los pedidos</option>{Object.entries(ESTADOS_SEGUIMIENTO_PEDIDO).map(([k,v])=><option key={k} value={k}>{v}</option>)}<option value="sin_comprobar">Sin comprobar</option></select></label>}
  {pedidos!==null&&<div className="mt-6 min-w-0"><h3 className="text-base font-semibold">Pedidos recientes <span className="ml-1 text-xs font-normal text-[#746A64]">Últimos 7 días</span></h3>{pedidos.length===0?<p className="mt-3 rounded-xl bg-[#F4EFEA] p-3 text-sm text-[#655B56]">No hay pedidos físicos comprobados en esta consulta.</p>:recientesFiltrados.length===0?<p className="mt-3 text-sm text-[#655B56]">No hay pedidos recientes con este estado.</p>:<div className="mt-3 space-y-3">{recientesFiltrados.map(p=>{const s=seguimientoReciente(p);return <article key={p.paymentId} className="min-w-0 rounded-[22px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
   <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.paidAt)}</p><h4 className="mt-1 break-words text-base font-semibold">{p.destination?.name??'Destinatario sin comprobar'}</h4><p className="mt-1 break-all text-xs text-[#746A64]">{p.paymentId}</p></div><p className="font-impact text-lg font-semibold text-[#294A38]">{dinero(p.charged)}</p></div>
   <dl className="mt-3 grid min-w-0 gap-2 rounded-xl bg-[#F4EFEA] p-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-[#746A64]">Pago en Whop</dt><dd className="mt-1 font-medium">{pagoTexto(p.paymentStatus)}</dd></div><div><dt className="text-xs text-[#746A64]">Envío</dt><dd className="mt-1 font-medium">{s?<EstadoPedido estado={s.estado}/>:'Estado sin comprobar'}</dd></div></dl>
   <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2"><div className="min-w-0 rounded-xl border border-[#E7DDD5] p-3"><p className="text-xs font-semibold text-[#294A38]">Productos</p><ul className="mt-2 space-y-1 text-sm leading-6">{p.lines.map((l,i)=><li className="[overflow-wrap:anywhere]" key={l.id??i}>{l.quantity===null?'Cantidad por confirmar · ':l.quantity+' × '}{l.title} <span className="text-xs text-[#746A64]">· {l.sku??'SKU pendiente'}</span></li>)}</ul></div><div className="min-w-0 rounded-xl border border-[#E7DDD5] p-3"><p className="text-xs font-semibold text-[#294A38]">Destino del pedido</p><p className="mt-2 break-words text-sm leading-6">{p.destination?[p.destination.line1,p.destination.line2,p.destination.city,p.destination.state,p.destination.postalCode,p.destination.country].filter(Boolean).join(', '):'Dirección de envío no disponible'}</p><p className="mt-2 text-xs text-[#746A64]">Teléfono de la compradora</p><p className="mt-1 break-words text-sm">{p.phone??'Sin informar en Whop'}</p></div></div>
   {p.blocks.length>0&&<p role="alert" className="mt-3 rounded-xl bg-[#F4CAD8]/50 p-3 text-sm">Necesita revisión antes de preparar el envío.</p>}
   {seguimientoHabilitado?<><div className="mt-3"><AfiliadaPedido seguimiento={s}/></div>{control(s)}</>:<p className="mt-3 text-xs text-[#746A64]">Verificá embalaje, cotización, condiciones de envío y afiliación en el pedido.</p>}
  </article>})}</div>}</div>}
  {seguimientoHabilitado&&guardados!==null&&<section aria-label="Seguimientos guardados" className="mt-6 min-w-0"><h3 className="text-base font-semibold">Seguimientos guardados</h3><p className="mt-1 text-xs leading-5 text-[#746A64]">Pedidos con un estado registrado que no aparecen en la consulta de ventas de arriba. Verificá el pago antes de despachar.</p>{guardados.length===0?<p className="mt-3 rounded-xl bg-[#F4EFEA] p-3 text-sm text-[#655B56]">Todavía no hay seguimientos guardados.</p>:guardadosFiltrados.length===0?<p className="mt-3 text-sm text-[#655B56]">{resto.length===0?'Todos los seguimientos están en los pedidos recientes.':'No hay seguimientos con este estado.'}</p>:<div className="mt-3 space-y-3">{guardadosFiltrados.map(p=><article key={p.id} className="min-w-0 rounded-[22px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.fecha)}</p><h4 className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{p.producto.titulo??'Producto sin detalle disponible'}</h4><p className="mt-1 break-all text-xs text-[#746A64]">{p.id}</p></div><EstadoPedido estado={p.estado}/></div><div className="mt-3"><AfiliadaPedido seguimiento={p}/></div>{control(p)}</article>)}</div>}</section>}
 </section>
}
