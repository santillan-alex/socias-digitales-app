'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import EstadoPedido from './EstadoPedido'
import {fechaHoraSeguimientoUI,fechaSeguimientoUI,leerPedidosPropiosUI,confirmarPagoInformadoUI,type PedidoPropio} from '@/lib/pedidos-seguimiento-ui'
const boton='inline-flex min-h-11 items-center justify-center rounded-full border border-[#294A38] px-4 py-2 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
function EnlacePagoEnvio({url,ocupado}:{url:string|null;ocupado:boolean}){
 const [mensaje,setMensaje]=useState(''),[copiando,setCopiando]=useState(false),input=useRef<HTMLInputElement|null>(null)
 async function copiar(){
  if(!url||copiando||ocupado)return
  setCopiando(true);setMensaje('')
  try{await navigator.clipboard.writeText(url);setMensaje('Enlace copiado. Compartilo con tu clienta.')}
  catch{input.current?.focus();input.current?.select();setMensaje('Seleccioná y copiá el enlace manualmente.')}
  finally{setCopiando(false)}
 }
 return <div className="mt-3 min-w-0 rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3">
  <p className="text-xs font-semibold text-[#774917]">Pago del envío</p>
  {url?<><label className="mt-2 block text-xs font-medium text-[#655B56]">Enlace para tu clienta<input ref={input} readOnly value={url} onFocus={e=>e.currentTarget.select()} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[#E7DDD5] bg-white px-3 text-sm text-[#294A38]"/></label><button type="button" disabled={copiando||ocupado} onClick={()=>void copiar()} className={`${boton} mt-2 bg-white`}>{copiando?'Copiando…':'Copiar enlace'}</button><p role="status" className="mt-1 text-xs leading-5 text-[#655B56]">{mensaje}</p></>:<p className="mt-1 text-xs leading-5 text-[#655B56]">Flor todavía no dejó el enlace de pago del envío.</p>}
 </div>
}
function TarjetaPedido({pedido:p,confirmando,ocupado,informando,onSolicitar,onCancelar,onInformar}:{pedido:PedidoPropio;confirmando:boolean;ocupado:boolean;informando:boolean;onSolicitar:()=>void;onCancelar:()=>void;onInformar:()=>void}){
 return <article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4">
  <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.fecha)}</p><h4 className="mt-1 text-sm font-semibold leading-5 text-[#211C19] [overflow-wrap:anywhere]">{p.producto.titulo??'Producto sin detalle disponible'}</h4></div><EstadoPedido estado={p.estado}/></div>
  <p className="mt-3 text-xs leading-5 text-[#655B56]">{p.actualizadoAt?'Actualizado: '+fechaHoraSeguimientoUI(p.actualizadoAt):'Todavía no hay una actualización de envío registrada.'}</p>
  {p.estado==='envio_pago_pendiente'&&<><EnlacePagoEnvio url={p.enlacePagoEnvio} ocupado={ocupado}/>{p.enlacePagoEnvio&&(confirmando?<div className="mt-3 rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3"><p className="text-sm font-medium text-[#774917]">¿Tu clienta te confirmó que pagó el envío?</p><p className="mt-1 text-xs leading-5 text-[#655B56]">Flor lo comprobará antes de despachar. Informarlo no verifica el cobro.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={ocupado} onClick={onInformar} className={`${boton} bg-[#294A38] !text-white`}>{informando?'Informando…':'Informar pago a Flor'}</button><button type="button" disabled={ocupado} onClick={onCancelar} className={boton}>Cancelar</button></div></div>:<button type="button" disabled={ocupado} onClick={onSolicitar} className={`${boton} mt-3`}>La clienta informó el pago</button>)}</>}
  {p.estado==='envio_pago_informado'&&<p role="status" className="mt-3 rounded-xl bg-[#FFFAF2] p-3 text-xs font-semibold leading-5 text-[#774917]">Informado a Flor · pendiente de verificación</p>}
 </article>
}
/** Only the own DTO crosses this client surface. It renders neither buyer data
 * nor payment ID; the server controls which verified sales belong to the user. */
export default function MisPedidos(){
 const [pedidos,setPedidos]=useState<PedidoPropio[]|null>(null),[cargando,setCargando]=useState(true),[error,setError]=useState(''),[deshabilitado,setDeshabilitado]=useState(false)
 const [confirmando,setConfirmando]=useState<string|null>(null),[informando,setInformando]=useState<string|null>(null)
 const active=useRef<AbortController|null>(null)
 const actualizar=useCallback(async()=>{
  if(active.current)return
  const c=new AbortController();active.current=c;setCargando(true);setError('');setPedidos(null);setConfirmando(null)
  try{
   const r=await fetch('/api/afiliadas/pedidos',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])})
   if(c.signal.aborted)return
   if(r.status===404){setDeshabilitado(true);return}
   const d=await r.json();if(c.signal.aborted)return
   if(r.ok&&d.estado==='deshabilitado'){setDeshabilitado(true);return}
   const rows=r.ok?leerPedidosPropiosUI(d):null
   if(!rows)throw Error()
   setDeshabilitado(false);setPedidos(rows)
  }catch{if(!c.signal.aborted)setError('No pudimos comprobar tus pedidos. Volvé a intentar.')}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setCargando(false)}}
 },[])
 async function informar(p:PedidoPropio){
  if(active.current||confirmando!==p.id||p.estado!=='envio_pago_pendiente'||!p.enlacePagoEnvio)return
  const c=new AbortController();active.current=c;setInformando(p.id);setError('')
  try{
   const r=await fetch('/api/afiliadas/pedidos',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,revision:p.revision}),signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)])})
   if(c.signal.aborted)return
   const d=await r.json();if(c.signal.aborted)return
   if(r.status===404){setPedidos(null);setDeshabilitado(true);return}
   const confirmado=r.ok?confirmarPagoInformadoUI(d,p):null
   if(!confirmado)throw Error()
   setPedidos(prev=>prev?.map(v=>v.id===p.id&&v.revision===p.revision?confirmado:v)??null)
  }catch{if(!c.signal.aborted){setPedidos(null);setError('No pudimos confirmar el aviso. Actualizá tus pedidos antes de reintentar.')}}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted){setInformando(null);setConfirmando(null)}}}
 }
 const ocupado=cargando||informando!==null
 const tarjeta=(p:PedidoPropio)=><TarjetaPedido pedido={p} key={p.id} confirmando={confirmando===p.id} ocupado={ocupado} informando={informando===p.id} onSolicitar={()=>{if(!active.current)setConfirmando(p.id)}} onCancelar={()=>{if(!active.current)setConfirmando(null)}} onInformar={()=>void informar(p)}/>
 useEffect(()=>{void actualizar();return()=>{active.current?.abort();active.current=null}},[actualizar])
 if(deshabilitado)return null
 return <section id="mis-pedidos" aria-labelledby="mis-pedidos-titulo" className="mt-6 min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#F7F2ED] p-4 sm:p-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#294A38]">Seguimiento de envíos</p><h3 id="mis-pedidos-titulo" className="mt-1 font-serif text-2xl font-semibold text-[#211C19]">Mis pedidos</h3></div><button type="button" className={boton} onClick={()=>void actualizar()} disabled={ocupado}>{cargando?'Consultando…':'Actualizar'}</button></div>
  <p className="mt-2 text-xs leading-5 text-[#655B56]">Estados informados por Flor. No son seguimiento automático del transporte.</p>
  {cargando&&<p role="status" className="mt-3 text-sm text-[#655B56]">Comprobando tus pedidos…</p>}
  {error&&<p role="alert" className="mt-3 rounded-xl border border-[#EC9BB6] bg-[#FFFDFA] p-3 text-sm text-[#7C1D2A]">{error}</p>}
  {pedidos!==null&&(pedidos.length===0?<p role="status" className="mt-4 rounded-xl bg-[#FFFDFA] p-3 text-sm text-[#655B56]">Todavía no hay pedidos de ventas atribuidas a tu cuenta.</p>:<div className="mt-4 space-y-2">{pedidos.slice(0,3).map(tarjeta)}{pedidos.length>3&&<details className="group min-w-0"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl px-2 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-[#294A38]">Ver los otros {pedidos.length-3} pedidos <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></summary><div className="mt-2 space-y-2">{pedidos.slice(3).map(tarjeta)}</div></details>}</div>)}
 </section>
}
