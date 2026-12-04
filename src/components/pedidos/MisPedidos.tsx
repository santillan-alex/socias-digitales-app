'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import EstadoPedido from './EstadoPedido'
import {FormularioClienteSocia} from './FormularioClientePedido'
import ContactoPedido from './ContactoPedido'
import {fechaHoraSeguimientoUI,fechaSeguimientoUI,leerPedidosPropiosUI,confirmarPagoInformadoUI,confirmarModalidadEnvioUI,puedeElegirModalidadEnvioUI,puedeElegirVendedoraEnvioUI,puedeInformarPagoEnvioUI,leerPedidoPropioDetalleUI,envioResumenUI,comprobanteEnvioValidoUI,type PedidoPropio,type ModalidadEnvio} from '@/lib/pedidos-seguimiento-ui'
import DatosEnvioForm,{ReferenciaDatosWhop,ResumenDatosEnvio} from './DatosEnvioForm'
import {datosEnvioVacios,normalizarDatosEnvioUI,type DatosEnvio,type ReferenciaWhop} from '@/lib/pedidos-datos-envio-ui'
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
function TarjetaPedido({pedido:p,compacto=false,confirmando,ocupado,informando,archivo,errorArchivo,datos,referencia,detalleCargando,errorDetalle,bloqueado,onDatos,onArchivo,onSolicitar,onRecomprobar,onCancelar,onInformar,modalidadElegida,errorModalidad,modalidadBloqueada,onElegirModalidad,onConfirmarModalidad,onComprobarModalidad}:{pedido:PedidoPropio;compacto?:boolean;confirmando:boolean;ocupado:boolean;informando:boolean;archivo:File|null;errorArchivo:string;datos:DatosEnvio|null;referencia:ReferenciaWhop|null;detalleCargando:boolean;errorDetalle:string;bloqueado:boolean;onDatos:(d:DatosEnvio)=>void;onArchivo:(f:File|null)=>void;onSolicitar:()=>void;onRecomprobar:()=>void;onCancelar:()=>void;onInformar:()=>void;modalidadElegida:ModalidadEnvio|null;errorModalidad:string;modalidadBloqueada:boolean;onElegirModalidad:(m:ModalidadEnvio)=>void;onConfirmarModalidad:()=>void;onComprobarModalidad:()=>void}){
 const Container=compacto?'section':'article',puede=puedeInformarPagoEnvioUI(p),puedeElegir=puedeElegirModalidadEnvioUI(p),puedeVendedora=puedeElegirVendedoraEnvioUI(p),vendedora=p.envio.modalidad==='vendedora',completo=p.envio.estado==='completo',valido=!!datos&&!!normalizarDatosEnvioUI(datos),hayPrueba=!!archivo||p.comprobanteDisponible||p.envio.cubiertoPorFlor
 return <Container aria-label={compacto?'Seguimiento del envío de esta venta':undefined} className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4">
  {compacto&&<p className="mb-2 text-[10px] font-semibold uppercase tracking-[.15em] text-[#294A38]">Envío de esta venta</p>}
  <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1">{!compacto&&<p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.fecha)}</p>}<h4 className="mt-1 text-sm font-semibold leading-5 text-[#211C19] [overflow-wrap:anywhere]">{p.producto.titulo??'Producto sin detalle disponible'}</h4></div><EstadoPedido estado={p.estado}/></div>
  <p className="mt-2 text-xs leading-5 text-[#655B56]">{p.actualizadoAt?'Actualizado: '+fechaHoraSeguimientoUI(p.actualizadoAt):'Todavía no hay una actualización de envío registrada.'}</p>
  {p.estado!=='entregado'&&<ContactoPedido id={p.id} revision={p.revision} habilitado={!ocupado}/>}
  {puedeElegir&&<fieldset disabled={ocupado} className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#F7F2ED] p-3">
   <legend className="px-1 text-xs font-semibold text-[#294A38]">¿A quién enviamos este pedido?</legend>
   <p className="mb-3 text-xs leading-5 text-[#655B56]">{puedeVendedora?'Elegí el destino y guardalo. Esta elección se registra una sola vez para que Flor pueda organizar el envío.':'Este pedido anterior ya tiene información de envío. Podés registrar el destino a la clienta sin perder el seguimiento guardado.'}</p>
   <div className="grid min-w-0 gap-2 sm:grid-cols-2">{([{modo:'vendedora',titulo:'Envío a la vendedora',detalle:'Flor te envía el pedido y vos coordinás la entrega.'},{modo:'clienta',titulo:'Envío a la clienta',detalle:'Flor organiza el envío al domicilio de tu clienta.'}] as const).filter(op=>op.modo!=='vendedora'||puedeVendedora).map(op=><label key={op.modo} className={`flex min-h-[76px] min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-5 focus-within:outline-2 focus-within:outline-[#294A38] ${modalidadElegida===op.modo?'border-[#294A38] bg-[#EAF0E9]':'border-[#E7DDD5] bg-[#FFFDFA]'}`}><input type="radio" name={'destino-'+p.id} checked={modalidadElegida===op.modo} disabled={ocupado||modalidadBloqueada} onChange={()=>onElegirModalidad(op.modo)} className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]"/><span className="min-w-0"><strong className="block break-words text-[#294A38]">{op.titulo}</strong><small className="mt-1 block text-xs leading-5 text-[#655B56]">{op.detalle}</small></span></label>)}</div>
   <button type="button" disabled={ocupado||modalidadBloqueada||!modalidadElegida} onClick={onConfirmarModalidad} className={`${boton} mt-3 w-full bg-[#294A38] !text-white sm:w-auto`}>{informando?'Guardando…':'Guardar destino'}</button>
  </fieldset>}
  {p.envio.modalidad!==undefined&&!puedeVendedora&&<div className={`mt-3 rounded-xl border p-3 text-xs leading-5 ${vendedora?'border-[#D7E4D9] bg-[#EAF0E9] text-[#294A38]':'border-[#E7DDD5] bg-[#F7F2ED] text-[#655B56]'}`}><p className="font-semibold">{vendedora?'Envío a la vendedora':p.envio.modalidad==='clienta'?'Envío a la clienta':'Destino sin definir · pedido anterior'}</p>{vendedora&&<p className="mt-1">Flor organizará el envío a la vendedora. No necesitás completar datos de Andreani ni adjuntar un comprobante de tu clienta.</p>}</div>}
  {errorModalidad&&<p role="alert" className="mt-2 text-xs leading-5 text-[#7C1D2A]">{errorModalidad}</p>}
  {modalidadBloqueada&&<button type="button" disabled={ocupado} onClick={onComprobarModalidad} className={`${boton} mt-2 bg-white`}>Volver a comprobar el destino</button>}
  {p.estado==='envio_pago_pendiente'&&!p.envio.cubiertoPorFlor&&!puedeVendedora&&!vendedora&&<EnlacePagoEnvio url={p.enlacePagoEnvio} ocupado={ocupado}/>}
  {p.envio.cubiertoPorFlor&&!vendedora&&<p role="status" className="mt-3 rounded-xl bg-[#EAF0E9] p-3 text-xs font-semibold text-[#294A38]">Envío cubierto por Flor · no hace falta adjuntar comprobante.</p>}
  {puede&&!confirmando&&<div className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#F7F2ED] p-3"><p className="text-xs font-semibold text-[#294A38]">{completo?'Datos de envío completos':'Faltan los datos de envío'}</p><p className="mt-1 text-xs leading-5 text-[#655B56]">{p.envio.cubiertoPorFlor?'Confirmá los datos que necesita Andreani.':completo?'Adjuntá o reutilizá el comprobante del envío.':'Completá los datos que necesita Andreani y adjuntá el comprobante.'}</p><button type="button" disabled={ocupado} onClick={onSolicitar} className={`${boton} mt-3 bg-[#294A38] !text-white`}>{p.envio.cubiertoPorFlor?'Confirmar datos de envío':completo?'Informar envío pagado':'Completar datos de envío'}</button></div>}
  {!puede&&!confirmando&&completo&&!vendedora&&<button type="button" disabled={ocupado} onClick={onSolicitar} className={`${boton} mt-3`}>Ver datos de envío</button>}
  {confirmando&&!vendedora&&!puedeVendedora&&<div className="mt-3 min-w-0 rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold text-[#774917]">{puede?'Datos para Andreani':'Datos de envío'}</h4><button type="button" disabled={ocupado} onClick={onCancelar} className="min-h-11 text-xs font-semibold text-[#655B56] underline">Cerrar</button></div>
    {detalleCargando&&<p role="status" className="mt-2 text-xs leading-5 text-[#655B56]">Comprobando datos de este pedido…</p>}
    {errorDetalle&&<p role="alert" className="mt-2 text-xs leading-5 text-[#7C1D2A]">{errorDetalle}</p>}
    {bloqueado&&<button type="button" disabled={ocupado} onClick={onRecomprobar} className={`${boton} mt-2 bg-white`}>Volver a comprobar</button>}
    {datos&&<>{puede?<><p className="mb-3 text-xs leading-5 text-[#655B56]">Revisá los datos de la persona que recibe el pedido. Flor los usará junto al comprobante para organizar el despacho.</p><ReferenciaDatosWhop referencia={referencia}/><DatosEnvioForm valor={datos} onChange={onDatos} ocupado={ocupado}/><div className="mt-4 border-t border-[#E6C6A0] pt-3">{!p.envio.cubiertoPorFlor&&<><p className="text-sm font-semibold text-[#774917]">Comprobante de pago del envío</p>{p.comprobanteDisponible&&<p className="mt-1 text-xs leading-5 text-[#294A38]">Ya hay un comprobante guardado. Podés reutilizarlo o adjuntar uno nuevo.</p>}
    <label className="mt-2 block min-w-0 text-xs font-semibold text-[#655B56]">{p.comprobanteDisponible?'Adjuntar otro comprobante (opcional)':'Adjuntar comprobante *'}<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required={!p.comprobanteDisponible} disabled={ocupado} aria-invalid={!!errorArchivo} onChange={e=>onArchivo(e.currentTarget.files?.[0]??null)} className="mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-[#E7DDD5] bg-white px-2 py-2 text-xs text-[#211C19] file:mr-2 file:rounded-md file:border-0 file:bg-[#F4EFEA] file:px-3 file:py-2 file:text-[#294A38]"/><span className="mt-1 block font-normal leading-5">PDF, JPG, PNG o WebP · hasta 3 MB. Que se vean la fecha y el importe.</span></label>
    {archivo&&<p className="mt-1 break-all text-xs text-[#294A38]">Adjunto seleccionado: {archivo.name}</p>}{errorArchivo&&<p role="alert" className="mt-1 text-xs text-[#7C1D2A]">{errorArchivo}</p>}</>}
    <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={ocupado||bloqueado||!valido||!hayPrueba||!!errorArchivo} onClick={onInformar} className={`${boton} bg-[#294A38] !text-white`}>{informando?'Enviando…':p.envio.cubiertoPorFlor?'Enviar datos a Flor':'Enviar datos y comprobante a Flor'}</button><button type="button" disabled={ocupado} onClick={onCancelar} className={boton}>Cancelar</button></div><p className="mt-2 text-xs leading-5 text-[#655B56]">Flor va a revisar la información y el pago antes del despacho.</p></div></>:<ResumenDatosEnvio valor={datos}/>}</>}
  </div>}
  {p.estado==='envio_pago_informado'&&!vendedora&&<p role="status" className="mt-3 rounded-xl bg-[#FFFAF2] p-3 text-xs font-semibold leading-5 text-[#774917]">{completo&&(p.comprobanteDisponible||p.envio.cubiertoPorFlor)?'Envío informado · listo para revisión por Flor':p.comprobanteDisponible?'Comprobante recibido · falta revisar los datos de envío':'Pago informado · pendiente de información y revisión por Flor'}</p>}
  {p.comprobanteDisponible&&<a href={'/api/afiliadas/pedidos/'+encodeURIComponent(p.id)+'/comprobante'} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>{vendedora?'Ver comprobante anterior ↗':'Ver comprobante guardado ↗'}</a>}
 </Container>
}
/** A single own-order request serves all exact sale cards. Fetch only one
 * selected detail, never bulk-read recipients or expose identifiers of Whop. */
export function usePedidosPropios(habilitado=true,formularioClienteHabilitado=false){
 const [pedidos,setPedidos]=useState<PedidoPropio[]|null>(null),[cargando,setCargando]=useState(habilitado),[error,setError]=useState(''),[deshabilitado,setDeshabilitado]=useState(!habilitado)
 const [confirmando,setConfirmando]=useState<string|null>(null),[informando,setInformando]=useState<string|null>(null),[archivo,setArchivo]=useState<File|null>(null),[errorArchivo,setErrorArchivo]=useState('')
 const [datos,setDatos]=useState<DatosEnvio|null>(null),[referencia,setReferencia]=useState<ReferenciaWhop|null>(null),[revisionDetalle,setRevisionDetalle]=useState<number|null>(null),[detalleCargando,setDetalleCargando]=useState(false),[errorDetalle,setErrorDetalle]=useState(''),[bloqueado,setBloqueado]=useState(false)
 const [eleccion,setEleccion]=useState<{id:string;modo:ModalidadEnvio}|null>(null),[falloModalidad,setFalloModalidad]=useState<{id:string;mensaje:string;bloqueado:boolean}|null>(null)
 const active=useRef<AbortController|null>(null)
 const resetModalidad=()=>{setEleccion(null);setFalloModalidad(null)}
 const resetDraft=()=>{setConfirmando(null);setArchivo(null);setErrorArchivo('');setDatos(null);setReferencia(null);setRevisionDetalle(null);setDetalleCargando(false);setErrorDetalle('');setBloqueado(false)}
 const actualizar=useCallback(async()=>{
  if(!habilitado||active.current)return
  const c=new AbortController();active.current=c;setCargando(true);setError('')
  try{
   const r=await fetch('/api/afiliadas/pedidos',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])})
   if(c.signal.aborted)return
   if(r.status===401||r.status===403){resetDraft();resetModalidad();setPedidos(null);setError('No pudimos comprobar tu acceso. Ingresá nuevamente.');return}
   if(r.status===404){resetDraft();resetModalidad();setDeshabilitado(true);setPedidos(null);return}
   const d=await r.json();if(c.signal.aborted)return
   if(r.ok&&d.estado==='deshabilitado'){resetDraft();resetModalidad();setDeshabilitado(true);setPedidos(null);return}
   const rows=r.ok?leerPedidosPropiosUI(d):null;if(!rows)throw Error()
   setDeshabilitado(false);setPedidos(rows.map(p=>({...p,envio:envioResumenUI(p.envio)})));setFalloModalidad(null);setEleccion(prev=>prev&&rows.some(p=>p.id===prev.id&&puedeElegirModalidadEnvioUI(p))?prev:null)
  }catch{if(!c.signal.aborted){setDeshabilitado(false);setPedidos(null);setError('No pudimos comprobar tus pedidos. Volvé a intentar.')}}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setCargando(false)}}
 },[habilitado])
 async function cargarDetalle(p:PedidoPropio,conservar=false){
  if(!habilitado||active.current||p.envio.modalidad==='vendedora'||puedeElegirVendedoraEnvioUI(p))return
  if(!conservar){resetDraft();setConfirmando(p.id)}
  const c=new AbortController();active.current=c;setDetalleCargando(true);setErrorDetalle('')
  try{
   const r=await fetch('/api/afiliadas/pedidos?id='+encodeURIComponent(p.id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])})
   if(c.signal.aborted)return
   if(r.status===401||r.status===403||r.status===404){resetDraft();resetModalidad();setPedidos(null);setError('No pudimos comprobar tu acceso a este pedido. Actualizá tus ventas.');return}
   const d=await r.json();if(c.signal.aborted)return
   const detalle=r.ok?leerPedidoPropioDetalleUI(d,p.id):null
   if(!detalle)throw Error()
   setPedidos(prev=>prev?.map(v=>v.id===p.id?{...detalle,envio:envioResumenUI(detalle.envio)}:v)??null)
   if(!conservar||!datos||!puedeInformarPagoEnvioUI(detalle))setDatos(detalle.envio.datos??datosEnvioVacios())
   setReferencia(detalle.envio.referenciaWhop);setRevisionDetalle(detalle.revision);setBloqueado(false)
  }catch{if(!c.signal.aborted){setBloqueado(true);setErrorDetalle('No pudimos comprobar los datos. Volvé a intentar.')}}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setDetalleCargando(false)}}
 }
 function aplicarDestino(detalle:PedidoPropio,abrirCliente:boolean){
  setPedidos(prev=>prev?.map(v=>v.id===detalle.id?{...detalle,envio:envioResumenUI(detalle.envio)}:v)??null)
  if(detalle.envio.modalidad!==null){setEleccion(null);setFalloModalidad(null)}
  if(detalle.envio.modalidad==='clienta'&&abrirCliente&&puedeInformarPagoEnvioUI(detalle)){
   resetDraft();setConfirmando(detalle.id);setDatos(detalle.envio.datos??datosEnvioVacios());setReferencia(detalle.envio.referenciaWhop);setRevisionDetalle(detalle.revision)
  }else if(detalle.envio.modalidad==='vendedora')resetDraft()
 }
 async function guardarDestino(p:PedidoPropio,soloComprobar=false){
  const modo=eleccion?.id===p.id?eleccion.modo:null
  if(!habilitado||active.current||!soloComprobar&&(!modo||!puedeElegirModalidadEnvioUI(p)||modo==='vendedora'&&!puedeElegirVendedoraEnvioUI(p)||falloModalidad?.bloqueado))return
  const c=new AbortController();active.current=c;setInformando(p.id);setFalloModalidad(null)
  let confirmado:PedidoPropio|null=null
  try{
   if(!soloComprobar&&modo){
    const body=new FormData();body.set('id',p.id);body.set('revision',String(p.revision));body.set('modalidad',modo)
    const r=await fetch('/api/afiliadas/pedidos',{method:'POST',cache:'no-store',credentials:'same-origin',body,signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)])})
    if(c.signal.aborted)return
    if(r.status===401||r.status===403||r.status===404){resetDraft();resetModalidad();setPedidos(null);setError('No pudimos comprobar tu acceso a este pedido. Actualizá tus ventas.');return}
    const d=await r.json();if(c.signal.aborted)return
    confirmado=r.ok?confirmarModalidadEnvioUI(d,p,modo):null
    if(!confirmado)throw Error()
    aplicarDestino(confirmado,false)
   }
   const r=await fetch('/api/afiliadas/pedidos?id='+encodeURIComponent(p.id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])})
   if(c.signal.aborted)return
   if(r.status===401||r.status===403||r.status===404){resetDraft();resetModalidad();setPedidos(null);setError('No pudimos comprobar tu acceso a este pedido. Actualizá tus ventas.');return}
   const d=await r.json();if(c.signal.aborted)return
   const detalle=r.ok?leerPedidoPropioDetalleUI(d,p.id):null
   if(!detalle||detalle.revision<(confirmado?.revision??p.revision)||confirmado&&detalle.envio.modalidad!==confirmado.envio.modalidad)throw Error()
   aplicarDestino(detalle,true)
   if(detalle.envio.modalidad===null&&!puedeElegirModalidadEnvioUI(detalle)){setEleccion(null);setFalloModalidad({id:p.id,mensaje:'Este pedido ya tiene un envío registrado. Conservamos el seguimiento anterior.',bloqueado:false})}
  }catch{if(!c.signal.aborted)setFalloModalidad({id:p.id,mensaje:confirmado?'Destino guardado. No pudimos comprobar los datos adicionales; actualizá antes de continuar.':'No pudimos confirmar el destino. Volvé a comprobar antes de guardar nuevamente.',bloqueado:true})}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setInformando(null)}}
 }
 async function informar(p:PedidoPropio){
  const normal=datos&&normalizarDatosEnvioUI(datos)
  if(!habilitado||active.current||confirmando!==p.id||revisionDetalle!==p.revision||!puedeInformarPagoEnvioUI(p)||!normal||bloqueado||errorArchivo||(archivo?!comprobanteEnvioValidoUI(archivo):!p.comprobanteDisponible&&!p.envio.cubiertoPorFlor))return
  const c=new AbortController();active.current=c;setInformando(p.id);setErrorDetalle('')
  try{
   const body=new FormData();body.set('id',p.id);body.set('revision',String(p.revision));body.set('datosEnvio',JSON.stringify(normal));if(archivo&&!p.envio.cubiertoPorFlor)body.set('comprobante',archivo)
   const r=await fetch('/api/afiliadas/pedidos',{method:'POST',cache:'no-store',credentials:'same-origin',body,signal:AbortSignal.any([c.signal,AbortSignal.timeout(30000)])})
   if(c.signal.aborted)return
   if(r.status===401||r.status===403||r.status===404){resetDraft();resetModalidad();setPedidos(null);setError('No pudimos comprobar tu acceso a este pedido. Actualizá tus ventas.');return}
   const d=await r.json();if(c.signal.aborted)return
   const confirmado=r.ok?confirmarPagoInformadoUI(d,p):null
   if(!confirmado)throw Error()
   setPedidos(prev=>prev?.map(v=>v.id===p.id&&v.revision===p.revision?{...confirmado,envio:envioResumenUI(confirmado.envio)}:v)??null);resetDraft()
  }catch{if(!c.signal.aborted){setBloqueado(true);setErrorDetalle('No pudimos confirmar el envío. Conservamos tus datos y el archivo; volvé a comprobar antes de reintentar.')}}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setInformando(null)}}
 }
 const ocupado=cargando||detalleCargando||informando!==null
 const tarjeta=(p:PedidoPropio,compacto=false)=>{const contenido=<TarjetaPedido pedido={p} compacto={compacto} key={p.id} confirmando={confirmando===p.id} ocupado={ocupado||Boolean(falloModalidad?.bloqueado&&falloModalidad.id!==p.id)} informando={informando===p.id} archivo={confirmando===p.id?archivo:null} errorArchivo={confirmando===p.id?errorArchivo:''} datos={confirmando===p.id?datos:null} referencia={confirmando===p.id?referencia:null} detalleCargando={confirmando===p.id&&detalleCargando} errorDetalle={confirmando===p.id?errorDetalle:''} bloqueado={confirmando===p.id&&(bloqueado||revisionDetalle!==p.revision)} onDatos={d=>{if(!active.current&&confirmando===p.id)setDatos(d)}} onArchivo={f=>{if(active.current||confirmando!==p.id)return;setArchivo(comprobanteEnvioValidoUI(f)?f:null);setErrorArchivo(f&&!comprobanteEnvioValidoUI(f)?'Usá un PDF o imagen JPG, PNG o WebP de hasta 3 MB.':'')}} onSolicitar={()=>void cargarDetalle(p)} onRecomprobar={()=>void cargarDetalle(p,true)} onCancelar={()=>{if(!active.current)resetDraft()}} onInformar={()=>void informar(p)} modalidadElegida={eleccion?.id===p.id?eleccion.modo:null} errorModalidad={falloModalidad?.id===p.id?falloModalidad.mensaje:''} modalidadBloqueada={falloModalidad?.id===p.id&&falloModalidad.bloqueado||false} onElegirModalidad={m=>{if(!active.current&&puedeElegirModalidadEnvioUI(p)&&(m!=='vendedora'||puedeElegirVendedoraEnvioUI(p))&&!falloModalidad?.bloqueado){resetDraft();setEleccion({id:p.id,modo:m})}}} onConfirmarModalidad={()=>void guardarDestino(p)} onComprobarModalidad={()=>void guardarDestino(p,true)}/>;return formularioClienteHabilitado&&p.envio.modalidad==='clienta'&&['recibido','envio_pago_pendiente'].includes(p.estado)&&p.envio.estado==='incompleto'&&!p.comprobanteDisponible?<div key={p.id} className="min-w-0">{contenido}<FormularioClienteSocia key={p.id+':'+p.revision} id={p.id} revision={p.revision}/></div>:contenido}
 useEffect(()=>{if(habilitado)void actualizar();return()=>{active.current?.abort();active.current=null}},[actualizar,habilitado])
 return {pedidos,cargando,error,deshabilitado:!habilitado||deshabilitado,ocupado,actualizar,tarjeta}
}
/** Own DTO contains only the product, state and opaque sale UUID. */
export default function MisPedidos(){
 const {pedidos,cargando,error,deshabilitado,ocupado,actualizar,tarjeta}=usePedidosPropios()
 if(deshabilitado)return null
 return <section id="mis-pedidos" aria-labelledby="mis-pedidos-titulo" className="mt-6 min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#F7F2ED] p-4 sm:p-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#294A38]">Seguimiento de envíos</p><h3 id="mis-pedidos-titulo" className="mt-1 font-serif text-2xl font-semibold text-[#211C19]">Mis pedidos</h3></div><button type="button" className={boton} onClick={()=>void actualizar()} disabled={ocupado}>{cargando?'Consultando…':'Actualizar'}</button></div>
  <p className="mt-2 text-xs leading-5 text-[#655B56]">Estados informados por Flor. No son seguimiento automático del transporte.</p>
  {cargando&&<p role="status" className="mt-3 text-sm text-[#655B56]">Comprobando tus pedidos…</p>}
  {error&&<p role="alert" className="mt-3 rounded-xl border border-[#EC9BB6] bg-[#FFFDFA] p-3 text-sm text-[#7C1D2A]">{error}</p>}
  {pedidos!==null&&(pedidos.length===0?<p role="status" className="mt-4 rounded-xl bg-[#FFFDFA] p-3 text-sm text-[#655B56]">Todavía no hay pedidos de ventas atribuidas a tu cuenta.</p>:<div className="mt-4 space-y-2">{pedidos.slice(0,3).map(p=>tarjeta(p))}{pedidos.length>3&&<details className="group min-w-0"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl px-2 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-[#294A38]">Ver los otros {pedidos.length-3} pedidos <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></summary><div className="mt-2 space-y-2">{pedidos.slice(3).map(p=>tarjeta(p))}</div></details>}</div>)}
 </section>
}
