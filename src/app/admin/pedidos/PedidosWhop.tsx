'use client'
import {FormularioClienteFlor} from '@/components/pedidos/FormularioClientePedido'
import {useCallback,useEffect,useRef,useState} from 'react'
import type {OrderDto} from '@/lib/whop-orders'
import EstadoPedido from '@/components/pedidos/EstadoPedido'
import { ESTADOS_SEGUIMIENTO_PEDIDO, estadoSeguimientoPedido, enlacePagoEnvioUI, leerSeguimientoAdminUI, leerSeguimientosGuardadosUI, confirmarSeguimientoAdminUI, requiereRevisionComprobanteUI, requiereDatosDespachoUI, requiereEntregaPreviaUI, leerPedidoAdminDetalleUI, envioResumenUI, comprobanteEnvioValidoUI, fechaSeguimientoUI, fechaHoraSeguimientoUI, urlWhatsappAfiliadaUI, type EstadoSeguimientoPedido, type SeguimientoAdminPedido, type PedidoGuardadoAdmin } from '@/lib/pedidos-seguimiento-ui'

import DatosEnvioForm,{ReferenciaDatosWhop,ResumenDatosEnvio} from '@/components/pedidos/DatosEnvioForm'
import {datosEnvioVacios,normalizarDatosEnvioUI,type DatosEnvio,type ReferenciaWhop} from '@/lib/pedidos-datos-envio-ui'

import {ComisionesInternasAdmin,type PedidoParaComision} from '@/components/reto/ComisionesInternas'
import {importePedidoComisionInterna} from '@/lib/reto-comisiones-internas'

type PedidoReciente = Omit<OrderDto,'seguimiento'> & { seguimiento: SeguimientoAdminPedido | null }
type Feedback = { mensaje: string; error: boolean }
const dinero=(x:OrderDto['charged'])=>x?new Intl.NumberFormat('es-AR',{style:'currency',currency:x.currency.toUpperCase()}).format(Number(x.amount)):'Sin comprobar'
export const INTERVALO_PEDIDOS_WHOP_MS=90_000
const boton='inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-[#294A38] px-4 py-2 text-center text-sm font-semibold leading-5 text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
function pagoTexto(p:OrderDto['paymentStatus']){return ({pagado:"Pagado",reembolsado:"Reembolsado",reembolso_parcial:"Reembolso parcial",revision:"En revisión"})[p]??"Sin comprobar"}

type ModalidadEntrega='vendedora'|'clienta'|null
type FiltroModalidadEntrega='todos'|'sin_definir'|Exclude<ModalidadEntrega,null>
const modalidadEntrega=(s:SeguimientoAdminPedido|null):ModalidadEntrega=>s?.envio.modalidad??null
const esEnvioVendedora=(s:SeguimientoAdminPedido|null)=>modalidadEntrega(s)==='vendedora'
const esEstadoPagoEnvio=(estado:EstadoSeguimientoPedido)=>estado==='envio_pago_pendiente'||estado==='envio_pago_informado'
export const coincideModalidadEntrega=(s:SeguimientoAdminPedido|null,filtro:FiltroModalidadEntrega)=>filtro==='todos'||(filtro==='sin_definir'?modalidadEntrega(s)===null:modalidadEntrega(s)===filtro)
function ModalidadPedido({s}:{s:SeguimientoAdminPedido|null}){
 const modo=modalidadEntrega(s)
 const texto=modo==='vendedora'?'Envío a la vendedora':modo==='clienta'?'Envío a la clienta':'Sin definir'
 const color=modo==='vendedora'?'border-[#BCD9C8] bg-[#EAF0E9] text-[#294A38]':modo==='clienta'?'border-[#EAB1C3] bg-[#F4CAD8]/60 text-[#7C1D2A]':'border-[#E7DDD5] bg-[#F4EFEA] text-[#655B56]'
 return <span aria-label={'Modalidad de entrega: '+texto} className={'inline-flex max-w-full rounded-full border px-3 py-1.5 text-xs font-semibold leading-4 '+color}>{texto}</span>
}
function EstadoPedidoModal({s}:{s:SeguimientoAdminPedido}){
 return esEnvioVendedora(s)&&esEstadoPagoEnvio(s.estado)?<span className="text-xs font-semibold text-[#655B56]">Seguimiento anterior</span>:<EstadoPedido estado={s.estado}/>
}

function AfiliadaPedido({seguimiento}:{seguimiento:SeguimientoAdminPedido|null}){
 const afiliada=seguimiento?.afiliada, whatsapp=afiliada?.whatsapp?urlWhatsappAfiliadaUI(afiliada.whatsapp):null
 return <div className="min-w-0 rounded-xl border border-[#D7E4D9] bg-[#EAF0E9] p-3"><p className="text-xs font-semibold text-[#294A38]">Afiliada de esta venta</p>{afiliada?<><p className="mt-2 text-sm font-semibold [overflow-wrap:anywhere]">{afiliada.nombre}</p><p className="mt-1 text-sm leading-5 text-[#294A38] [overflow-wrap:anywhere]">{afiliada.whatsapp??'Sin teléfono registrado'}</p>{whatsapp&&<a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>Abrir WhatsApp ↗</a>}</>:<p className="mt-2 text-sm leading-5 text-[#655B56]">Sin afiliada comprobada</p>}</div>
}

function SeguimientoControl({s,elegido,enlaceElegido,onElegir,onEnlace,onGuardar,revisionConfirmada,onRevisar,busy,saving,bloqueado,feedback}:{s:SeguimientoAdminPedido|null;elegido?:EstadoSeguimientoPedido;enlaceElegido?:string;onElegir:(v:EstadoSeguimientoPedido)=>void;onEnlace:(v:string)=>void;onGuardar:()=>void;revisionConfirmada:boolean;onRevisar:(v:boolean)=>void;busy:boolean;saving:boolean;bloqueado:boolean;feedback?:Feedback}){
 if(!s)return <div className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#F4EFEA] p-3 text-sm text-[#655B56]">Estado sin comprobar. Verificá este pedido en Whop antes de actualizar el envío.</div>
 const aVendedora=esEnvioVendedora(s)
 const actual=elegido??s.estado
 const raw=aVendedora?'':enlaceElegido??s.enlacePagoEnvio??''
 const enlace=actual==='envio_pago_pendiente'&&raw.trim()?enlacePagoEnvioUI(raw.trim()):null
 const invalido=actual==='envio_pago_pendiente'&&!!raw.trim()&&!enlace
 const cambio=actual!==s.estado||enlace!==s.enlacePagoEnvio
 const estadoPagoNoPermitido=aVendedora&&esEstadoPagoEnvio(actual)
 const exigeRevision=requiereRevisionComprobanteUI(s,actual),faltanDatosDespacho=requiereDatosDespachoUI(s,actual),faltaEntregaPrevia=requiereEntregaPreviaUI(s,actual)
 return <div className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold text-[#294A38]">Estado informado por Flor</p><p className="mt-1 text-xs leading-5 text-[#746A64]">{s.actualizadoAt?'Último cambio: '+fechaHoraSeguimientoUI(s.actualizadoAt):'Recibido · todavía no hay una actualización guardada.'}</p></div><EstadoPedidoModal s={s}/></div>
  {aVendedora&&<div role="status" className="mt-3 rounded-xl bg-[#EAF0E9] p-3 text-xs leading-5 text-[#294A38]"><p className="font-semibold">La vendedora recibe el pedido.</p><p className="mt-1">Coordiná la entrega con ella. No corresponde solicitar el pago o comprobante de Andreani para esta modalidad.</p>{s.envio.cubiertoPorFlor&&<p className="mt-2 text-[#655B56]">Cobertura anterior registrada; no es un requisito de esta entrega.</p>}{s.enlacePagoEnvio&&<p className="mt-2 break-all text-[#655B56]">Enlace anterior (histórico): {s.enlacePagoEnvio}</p>}{s.comprobanteDisponible&&<a href={'/api/admin/pedidos/seguimiento/'+encodeURIComponent(s.id)+'/comprobante'} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>Ver comprobante anterior ↗</a>}</div>}
  {!aVendedora&&s.envio.cubiertoPorFlor&&<div role="status" className="mt-3 rounded-xl bg-[#EAF0E9] p-3 text-xs font-semibold text-[#294A38]">Envío cubierto por Flor · no requiere comprobante de la compradora.</div>}
  {!aVendedora&&(s.comprobanteDisponible||!s.envio.cubiertoPorFlor&&s.estado==='envio_pago_informado')&&<div role="status" className="mt-3 min-w-0 rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3"><p className="text-xs font-semibold leading-5 text-[#774917]">{s.comprobanteRevisado?'Comprobante de envío revisado por Flor':s.comprobanteDisponible?'Envío pagado informado · comprobante pendiente de revisión':'Pago informado · sin comprobante adjunto'}</p><p className="mt-1 text-xs leading-5 text-[#655B56]">{s.envio.cubiertoPorFlor?'Comprobante original conservado. El costo fue cubierto por Flor.':s.comprobanteRevisado?'El comprobante ya fue revisado.':s.comprobanteDisponible?'Comprobá el pago antes de preparar o despachar. Este aviso no confirma el cobro.':'Volvé a solicitar el comprobante antes de preparar o despachar.'}</p>{s.comprobanteDisponible&&<a href={'/api/admin/pedidos/seguimiento/'+encodeURIComponent(s.id)+'/comprobante'} target="_blank" rel="noopener noreferrer" className={`${boton} mt-2 bg-white`}>Ver comprobante de envío ↗</a>}</div>}
  {s.editable?<div className="mt-3 space-y-3">
   <label className="block min-w-0 text-xs font-medium text-[#655B56]">Cambiar estado <select value={actual} disabled={busy||bloqueado} onChange={e=>{if(estadoSeguimientoPedido(e.target.value))onElegir(e.target.value)}} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 py-2 text-base text-[#211C19] focus-visible:outline-2 focus-visible:outline-[#294A38] disabled:opacity-50">{Object.entries(ESTADOS_SEGUIMIENTO_PEDIDO).filter(([id])=>aVendedora?(!esEstadoPagoEnvio(id as EstadoSeguimientoPedido)||id===s.estado):id!=='envio_pago_informado'||s.estado===id).map(([id,label])=><option key={id} value={id} disabled={aVendedora&&esEstadoPagoEnvio(id as EstadoSeguimientoPedido)}>{aVendedora&&esEstadoPagoEnvio(id as EstadoSeguimientoPedido)?'Seguimiento anterior':label}</option>)}</select></label>
   {!aVendedora&&actual==='envio_pago_pendiente'&&<label className="block min-w-0 text-xs font-medium text-[#655B56]">Enlace de pago del envío (opcional)<input type="url" inputMode="url" value={raw} maxLength={500} placeholder="https://www.andreani.com/…" disabled={busy||bloqueado} aria-invalid={invalido} onChange={e=>onEnlace(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-[#294A38] disabled:opacity-50"/><span className="mt-1 block text-xs leading-5">Pegá el enlace de Andreani que ya comprobaste. La afiliada podrá copiarlo y reenviarlo a su clienta. No se genera un cobro ni se envía automáticamente.</span>{invalido&&<span role="alert" className="mt-1 block text-[#7C1D2A]">Ingresá un enlace admitido de Andreani o dejá el campo vacío.</span>}</label>}
   {!aVendedora&&actual!=='envio_pago_pendiente'&&!!s.enlacePagoEnvio&&<p className="text-xs leading-5 text-[#655B56]">Al cambiar el estado, se retira este enlace del seguimiento.</p>}
   {faltanDatosDespacho&&<p role="alert" className="rounded-xl bg-[#FFFAF2] p-3 text-xs font-semibold leading-5 text-[#774917]">Completá los datos y el comprobante, o confirmá el envío cubierto por Flor, antes de preparar o despachar.</p>}
   {faltaEntregaPrevia&&<p role="alert" className="rounded-xl bg-[#FFFAF2] p-3 text-xs font-semibold leading-5 text-[#774917]">Registrá primero Enviado o Listo para retirar.</p>}
   {exigeRevision&&<div className="rounded-xl border border-[#E6C6A0] bg-[#FFFAF2] p-3">{s.comprobanteDisponible?<label className="flex min-h-11 items-start gap-2 text-xs font-semibold leading-5 text-[#774917]"><input type="checkbox" checked={revisionConfirmada} disabled={busy||bloqueado} onChange={e=>onRevisar(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#294A38]"/><span>Revisé el comprobante y confirmé el pago del envío.</span></label>:<p role="alert" className="text-xs leading-5 text-[#774917]">Falta un comprobante. Solicitá el pago nuevamente antes de continuar con el despacho.</p>}</div>}
   <button type="button" disabled={busy||bloqueado||!cambio||invalido||estadoPagoNoPermitido||faltanDatosDespacho||faltaEntregaPrevia||exigeRevision&&(!s.comprobanteDisponible||!revisionConfirmada)} onClick={onGuardar} className={`${boton} border-transparent bg-[#294A38] !text-white`}>{saving?'Guardando…':'Guardar seguimiento'}</button>
  </div>:<><p className="mt-3 text-xs leading-5 text-[#7C1D2A]">No se puede editar: el pago o los datos de este pedido requieren comprobación.</p>{!aVendedora&&s.estado==='envio_pago_pendiente'&&s.enlacePagoEnvio&&<label className="mt-2 block text-xs font-medium text-[#655B56]">Enlace guardado<input readOnly value={s.enlacePagoEnvio} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 text-sm"/></label>}</>}
  {feedback&&<p role={feedback.error?'alert':'status'} className={`mt-3 break-words text-xs leading-5 ${feedback.error?'text-[#7C1D2A]':'text-[#294A38]'}`}>{feedback.mensaje}</p>}
 </div>
}

const permiteEditarDatos=(s:SeguimientoAdminPedido)=>!esEnvioVendedora(s)&&s.editable&&!['preparando','enviado','en_camino','entregado'].includes(s.estado)
const permiteAdjuntarAdmin=(s:SeguimientoAdminPedido)=>permiteEditarDatos(s)&&['recibido','envio_pago_pendiente','envio_pago_informado'].includes(s.estado)
function DatosEnvioAdmin({s,abierto,datos,referencia,cargando,error,bloqueado,archivo,errorArchivo,cubierto,onCubierto,ocupado,onAbrir,onRecomprobar,onCerrar,onDatos,onArchivo,onGuardar}:{s:SeguimientoAdminPedido|null;abierto:boolean;datos:DatosEnvio|null;referencia:ReferenciaWhop|null;cargando:boolean;error:string;bloqueado:boolean;archivo:File|null;errorArchivo:string;cubierto:boolean;onCubierto:(v:boolean)=>void;ocupado:boolean;onAbrir:()=>void;onRecomprobar:()=>void;onCerrar:()=>void;onDatos:(v:DatosEnvio)=>void;onArchivo:(f:File|null)=>void;onGuardar:()=>void}){
 if(!s)return null
 if(esEnvioVendedora(s)){
  if(s.envio.estado!=='completo')return null
  return <section aria-label="Datos de envío anteriores" className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-3"><p className="text-xs font-semibold text-[#655B56]">Datos de envío anteriores</p><p className="mt-1 text-xs leading-5 text-[#655B56]">Se conservan como historial; no son un requisito ni se toman como destino de esta entrega.</p>{!abierto?<button type="button" disabled={ocupado} onClick={onAbrir} className={`${boton} mt-2 bg-white`}>Ver datos anteriores</button>:<div className="mt-3 min-w-0"><button type="button" onClick={onCerrar} disabled={ocupado} className="min-h-11 text-xs font-semibold underline text-[#655B56]">Cerrar</button>{cargando&&<p role="status" className="text-xs text-[#655B56]">Comprobando datos anteriores…</p>}{error&&<p role="alert" className="text-xs text-[#7C1D2A]">{error}</p>}{bloqueado&&<button type="button" onClick={onRecomprobar} disabled={ocupado} className={boton}>Volver a comprobar</button>}{datos&&!bloqueado&&<ResumenDatosEnvio valor={datos}/>}</div>}</section>
 }
 const completo=s.envio.estado==='completo',editable=permiteEditarDatos(s),valido=!!datos&&!!normalizarDatosEnvioUI(datos)
 return <section aria-label="Datos para Andreani" className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-3">
  <p className="text-xs font-semibold text-[#294A38]">Datos para Andreani</p><p role="status" className={`mt-1 text-sm font-semibold ${completo?'text-[#294A38]':'text-[#774917]'}`}>{completo?'Datos completos · listos para revisión':'Faltan datos del destinatario'}</p><p className="mt-1 text-xs leading-5 text-[#655B56]">{completo?'Revisá los datos antes de preparar el despacho.':'Completá nombre, DNI, teléfono, email y domicilio.'}</p>
  {s.estado==='preparando'&&s.editable&&<p className="mt-2 text-xs leading-5 text-[#655B56]">Para corregir los datos, cambiá primero el estado a Pago de envío pendiente o Recibido.</p>}
  {!abierto?<button type="button" disabled={ocupado} onClick={onAbrir} className={`${boton} mt-3 bg-white`}>{completo?'Ver datos de envío':editable?'Completar datos de envío':'Ver información disponible'}</button>:<div className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-white p-3">
   <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-[#294A38]">{editable?'Información del destinatario':'Datos guardados'}</p><button type="button" onClick={onCerrar} disabled={ocupado} className="min-h-11 text-xs font-semibold underline text-[#655B56]">Cerrar</button></div>
   {cargando&&<p role="status" className="text-sm text-[#655B56]">Comprobando datos del pedido…</p>}{error&&<p role="alert" className="mt-2 text-xs leading-5 text-[#7C1D2A]">{error}</p>}{bloqueado&&<button onClick={onRecomprobar} type="button" disabled={ocupado} className={boton}>Volver a comprobar</button>}
   {datos&&<>{editable?<><ReferenciaDatosWhop referencia={referencia}/><DatosEnvioForm valor={datos} onChange={onDatos} ocupado={ocupado}/><label className="mt-3 flex min-h-11 items-start gap-2 rounded-xl border border-[#D7E4D9] bg-[#EAF0E9] p-3 text-xs font-semibold leading-5 text-[#294A38]"><input type="checkbox" checked={cubierto} disabled={ocupado} onChange={e=>onCubierto(e.currentTarget.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#294A38]"/><span>Confirmo que este pedido ofrecía envío gratis y Flor cubre el costo.<small className="block font-normal">No se le pedirá comprobante a la compradora.</small></span></label>{permiteAdjuntarAdmin(s)&&!cubierto&&<div className="mt-3 border-t border-[#E7DDD5] pt-3"><p className="text-xs font-semibold text-[#294A38]">Comprobante de pago (opcional para guardar los datos)</p>{s.comprobanteDisponible&&<p className="mt-1 text-xs text-[#655B56]">Ya hay un comprobante guardado; podés conservarlo.</p>}<label className="mt-2 block text-xs font-semibold text-[#655B56]">Adjuntar comprobante<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={ocupado} aria-invalid={!!errorArchivo} onChange={e=>onArchivo(e.currentTarget.files?.[0]??null)} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[#E7DDD5] bg-white p-2 text-xs"/><span className="mt-1 block font-normal">PDF, JPG, PNG o WebP · hasta 3 MB.</span></label>{archivo&&<p className="mt-1 break-all text-xs text-[#294A38]">Adjunto seleccionado: {archivo.name}</p>}{errorArchivo&&<p role="alert" className="mt-1 text-xs text-[#7C1D2A]">{errorArchivo}</p>}</div>}<button type="button" onClick={onGuardar} disabled={ocupado||bloqueado||!valido||!!errorArchivo} className={`${boton} mt-3 bg-[#294A38] !text-white`}>Guardar datos de envío</button></>:<><ReferenciaDatosWhop referencia={referencia}/><ResumenDatosEnvio valor={datos}/></>}</>}
  </div>}
 </section>
}
export default function PedidosWhop({habilitado,seguimientoHabilitado=false,comisionesInternas=false,formularioClienteHabilitado=false}:{habilitado:boolean;seguimientoHabilitado?:boolean;comisionesInternas?:boolean;formularioClienteHabilitado?:boolean}){
 const [pedidos,setPedidos]=useState<PedidoReciente[]|null>(null),[estado,setEstado]=useState(''),[unknown,setUnknown]=useState(0),[cargando,setCargando]=useState(false)
 const [guardados,setGuardados]=useState<PedidoGuardadoAdmin[]|null>(null),[cargandoGuardados,setCargandoGuardados]=useState(false),[errorGuardados,setErrorGuardados]=useState('')
 const [filtro,setFiltro]=useState<'todos'|EstadoSeguimientoPedido|'sin_comprobar'>('todos')
 const [filtroModalidad,setFiltroModalidad]=useState<FiltroModalidadEntrega>('todos')
 const [elegidos,setElegidos]=useState<Record<string,EstadoSeguimientoPedido>>({}),[enlaces,setEnlaces]=useState<Record<string,string>>({}),[feedback,setFeedback]=useState<Record<string,Feedback>>({}),[bloqueados,setBloqueados]=useState<Record<string,boolean>>({}),[guardando,setGuardando]=useState<string|null>(null),[revisados,setRevisados]=useState<Record<string,boolean>>({})
 const [detalleId,setDetalleId]=useState<string|null>(null),[datosEnvio,setDatosEnvio]=useState<DatosEnvio|null>(null),[referenciaEnvio,setReferenciaEnvio]=useState<ReferenciaWhop|null>(null),[detalleRevision,setDetalleRevision]=useState<number|null>(null),[detalleCargando,setDetalleCargando]=useState(false),[detalleError,setDetalleError]=useState(''),[detalleBloqueado,setDetalleBloqueado]=useState(false),[archivoEnvio,setArchivoEnvio]=useState<File|null>(null),[archivoError,setArchivoError]=useState(''),[cubierto,setCubierto]=useState(false)
 const [consultaVencida,setConsultaVencida]=useState(false),[historiaVencida,setHistoriaVencida]=useState(false),[ultimaConsulta,setUltimaConsulta]=useState<number|null>(null),[sinAcceso,setSinAcceso]=useState(false),[cantidadBorradores,setCantidadBorradores]=useState(0)
 const detalleRef=useRef<AbortController|null>(null),consultaRef=useRef<AbortController|null>(null)
 const detalleAbiertoRef=useRef(false),borradoresRef=useRef(new Set<string>()),ultimoIntento=useRef<number|null>(null),accesoDenegado=useRef(false)
 function marcarBorrador(id:string,pendiente:boolean){if(pendiente)borradoresRef.current.add(id);else borradoresRef.current.delete(id);setCantidadBorradores(borradoresRef.current.size)}
 function registrarBorrador(s:SeguimientoAdminPedido,deseado:EstadoSeguimientoPedido,raw:string,revisionConfirmada:boolean){
  const enlace=deseado==='envio_pago_pendiente'?raw.trim():null
  marcarBorrador(s.id,Boolean(bloqueados[s.id])||deseado!==s.estado||(enlace||null)!==s.enlacePagoEnvio||revisionConfirmada)
 }
 const enCurso=useRef(false),guardandoRef=useRef(false),historiaRef=useRef<AbortController|null>(null),versionAcceso=useRef(0)
 const cerrarDetalle=()=>{detalleAbiertoRef.current=false;setDetalleId(null);setDatosEnvio(null);setReferenciaEnvio(null);setDetalleRevision(null);setDetalleError('');setDetalleBloqueado(false);setArchivoEnvio(null);setArchivoError('');setCubierto(false)}
 const denegar=useCallback(()=>{versionAcceso.current++;accesoDenegado.current=true;consultaRef.current?.abort();consultaRef.current=null;enCurso.current=false;historiaRef.current?.abort();historiaRef.current=null;detalleRef.current?.abort();detalleRef.current=null;detalleAbiertoRef.current=false;borradoresRef.current.clear();setCantidadBorradores(0);setElegidos({});setEnlaces({});setRevisados({});setFeedback({});setBloqueados({});setDetalleId(null);setDatosEnvio(null);setReferenciaEnvio(null);setArchivoEnvio(null);setDetalleCargando(false);setCargando(false);setCargandoGuardados(false);setPedidos(null);setGuardados(null);setUnknown(0);setUltimaConsulta(null);setSinAcceso(true);setEstado('No pudimos comprobar tu acceso. Ingresá nuevamente.');setErrorGuardados('')},[])
 const cargarGuardados=useCallback(async()=>{
  if(!seguimientoHabilitado||historiaRef.current||accesoDenegado.current)return
  const c=new AbortController(),version=versionAcceso.current;historiaRef.current=c;setCargandoGuardados(true);setErrorGuardados('')
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(20000)])});
   if(c.signal.aborted||version!==versionAcceso.current)return
   if(r.status===401||r.status===403){denegar();return}
   const d=await r.json();if(c.signal.aborted||version!==versionAcceso.current)return
   const rows=r.ok?leerSeguimientosGuardadosUI(d):null
   if(!rows)throw Error()
   setGuardados(rows);setHistoriaVencida(false)
  }catch{if(!c.signal.aborted&&version===versionAcceso.current){setHistoriaVencida(true);setErrorGuardados('No pudimos actualizar los seguimientos guardados. La lista anterior no se puede editar hasta comprobarla.')}}
  finally{if(historiaRef.current===c){historiaRef.current=null;if(!c.signal.aborted)setCargandoGuardados(false)}}
 },[seguimientoHabilitado,denegar])
 const consultarWhop=useCallback(async()=>{
  if(enCurso.current||!habilitado||accesoDenegado.current)return
  const c=new AbortController(),version=versionAcceso.current;consultaRef.current=c;enCurso.current=true;setCargando(true)
  try{const r=await fetch('/api/admin/pedidos/whop',{method:'POST',cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(45000)])});
   if(c.signal.aborted||version!==versionAcceso.current)return
   if(r.status===401||r.status===403){denegar();return}
   const d=await r.json();if(c.signal.aborted||version!==versionAcceso.current)return
   if(!r.ok||d.estado!=='lista'||!Array.isArray(d.pedidos))throw Error()
   const rows:PedidoReciente[]=d.pedidos.map((p:OrderDto & {seguimiento?:unknown})=>({...p,seguimiento:seguimientoHabilitado?leerSeguimientoAdminUI(p.seguimiento,p.paymentId):null}))
   if(new Set(rows.map(p=>p.paymentId)).size!==rows.length)throw Error()
   setPedidos(rows);setUnknown(Number.isInteger(d.sinClasificar)&&d.sinClasificar>=0?d.sinClasificar:0);setConsultaVencida(false);setUltimaConsulta(Date.now());setEstado('Lista consultada en Whop. Verificá nuevamente antes de despachar.')
  }catch{if(!c.signal.aborted&&version===versionAcceso.current){setConsultaVencida(true);setEstado('No pudimos actualizar los pedidos completos. Si ves una lista anterior, comprobala en Whop antes de despachar.')}}
  finally{if(consultaRef.current===c){consultaRef.current=null;enCurso.current=false;if(!c.signal.aborted)setCargando(false)}}
 },[habilitado,seguimientoHabilitado,denegar])
 const refrescar=useCallback(async(automatico:boolean)=>{
  if(!(habilitado||seguimientoHabilitado)||accesoDenegado.current||guardandoRef.current||enCurso.current||historiaRef.current||detalleRef.current||detalleAbiertoRef.current||borradoresRef.current.size)return
  if(automatico&&((typeof document!=='undefined'&&document.visibilityState!=='visible')||(ultimoIntento.current!==null&&Date.now()-ultimoIntento.current<INTERVALO_PEDIDOS_WHOP_MS)))return
  ultimoIntento.current=Date.now()
  setFeedback({});setBloqueados({});setElegidos({});setEnlaces({});setRevisados({})
  await Promise.all([consultarWhop(),cargarGuardados()])
 },[habilitado,seguimientoHabilitado,consultarWhop,cargarGuardados])
 const abortarLecturas=useCallback(()=>{versionAcceso.current++;consultaRef.current?.abort();consultaRef.current=null;enCurso.current=false;historiaRef.current?.abort();historiaRef.current=null;detalleRef.current?.abort();detalleRef.current=null;ultimoIntento.current=null},[])
 useEffect(()=>{
  void refrescar(true)
  if(typeof document==='undefined'||!habilitado&&!seguimientoHabilitado)return
  const comprobar=()=>{void refrescar(true)},intervalo=window.setInterval(comprobar,INTERVALO_PEDIDOS_WHOP_MS)
  document.addEventListener('visibilitychange',comprobar)
  return()=>{window.clearInterval(intervalo);document.removeEventListener('visibilitychange',comprobar);abortarLecturas()}
 },[refrescar,habilitado,seguimientoHabilitado,abortarLecturas])
 async function actualizar(){
  if(guardandoRef.current||enCurso.current||historiaRef.current||detalleRef.current||detalleAbiertoRef.current||accesoDenegado.current)return
  if(borradoresRef.current.size){
   if(typeof window==='undefined'||!window.confirm('Tenés cambios de seguimiento sin guardar. ¿Descartarlos para actualizar los pedidos?'))return
   borradoresRef.current.clear();setCantidadBorradores(0)
  }
  await refrescar(false)
 }
 function actualizarResumen(s:SeguimientoAdminPedido){
  const limpio={...s,envio:envioResumenUI(s.envio)}
  setPedidos(prev=>prev?.map(p=>p.paymentId===s.id?{...p,seguimiento:limpio}:p)??null)
  setGuardados(prev=>prev?.map(p=>p.id===s.id?{...p,...limpio}:p)??null)
 }
 async function abrirDetalle(s:SeguimientoAdminPedido,conservar=false){
  if(detalleRef.current||guardandoRef.current||enCurso.current||historiaRef.current)return
  if(!conservar){cerrarDetalle();detalleAbiertoRef.current=true;setDetalleId(s.id)}
  const c=new AbortController(),version=versionAcceso.current;detalleRef.current=c;setDetalleCargando(true);setDetalleError('')
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento?id='+encodeURIComponent(s.id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([c.signal,AbortSignal.timeout(25000)])}),d=await r.json()
   if(c.signal.aborted||version!==versionAcceso.current)return
   if(r.status===401||r.status===403){denegar();return}
   const detalle=r.ok?leerPedidoAdminDetalleUI(d,s.id):null;if(!detalle)throw Error()
   actualizarResumen(detalle);if(!conservar||!datosEnvio||!permiteEditarDatos(detalle))setDatosEnvio(detalle.envio.datos??datosEnvioVacios())
   if(!conservar)setCubierto(detalle.envio.cubiertoPorFlor);setReferenciaEnvio(detalle.envio.referenciaWhop);setDetalleRevision(detalle.revision);setDetalleBloqueado(false)
  }catch{if(!c.signal.aborted){setDetalleError('No pudimos comprobar los datos de envío. Volvé a intentar.');setDetalleBloqueado(true)}}
  finally{if(detalleRef.current===c){detalleRef.current=null;setDetalleCargando(false)}}
 }
 async function guardarDatos(s:SeguimientoAdminPedido){
  const datos=datosEnvio&&normalizarDatosEnvioUI(datosEnvio),conArchivo=!!archivoEnvio&&!cubierto,coberturaNueva=cubierto!==s.envio.cubiertoPorFlor?cubierto:undefined
  if(!seguimientoHabilitado||!permiteEditarDatos(s)||detalleId!==s.id||detalleRevision!==s.revision||detalleBloqueado||!datos||!!archivoError||conArchivo&&(!permiteAdjuntarAdmin(s)||!comprobanteEnvioValidoUI(archivoEnvio))||guardandoRef.current||enCurso.current||historiaRef.current||detalleRef.current)return
  const deseado=conArchivo?'envio_pago_informado':s.estado==='envio_pago_informado'&&!s.comprobanteDisponible&&!cubierto?'envio_pago_pendiente':s.estado,enlace=deseado==='envio_pago_pendiente'?s.enlacePagoEnvio:null,payload={id:s.id,revision:s.revision,estado:deseado,enlacePagoEnvio:enlace,datosEnvio:datos,...(coberturaNueva===undefined?{}:{envioCubierto:coberturaNueva})}
  let body:BodyInit,headers:HeadersInit|undefined;if(archivoEnvio&&conArchivo){const f=new FormData();f.set('payload',JSON.stringify(payload));f.set('comprobante',archivoEnvio);body=f}else{body=JSON.stringify(payload);headers={'Content-Type':'application/json'}}
  guardandoRef.current=true;setGuardando(s.id);setDetalleError('')
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento',{method:'POST',credentials:'same-origin',cache:'no-store',headers,body,signal:AbortSignal.timeout(40000)}),d=await r.json()
   if(r.status===401||r.status===403){denegar();return}
   const guardado=r.ok?confirmarSeguimientoAdminUI(d.seguimiento,s,deseado,enlace,false,true,conArchivo,coberturaNueva):null;if(!guardado)throw Error()
   actualizarResumen(guardado);setElegidos(prev=>({...prev,[s.id]:guardado.estado}));setEnlaces(prev=>({...prev,[s.id]:guardado.enlacePagoEnvio??''}));setRevisados(prev=>({...prev,[s.id]:false}));setFeedback(prev=>({...prev,[s.id]:{error:false,mensaje:'Datos de envío guardados. Ya están disponibles para la revisión del despacho.'}}));marcarBorrador(s.id,false);cerrarDetalle()
  }catch{setDetalleBloqueado(true);setDetalleError('No pudimos confirmar los datos guardados. Conservamos el borrador y el comprobante. Volvé a comprobar antes de repetir.')}
  finally{guardandoRef.current=false;setGuardando(null)}
 }
 function elegir(s:SeguimientoAdminPedido,v:EstadoSeguimientoPedido){if(enCurso.current||historiaRef.current||guardandoRef.current||detalleRef.current||accesoDenegado.current)return;const id=s.id;registrarBorrador(s,v,enlaces[id]??s.enlacePagoEnvio??'',false);setRevisados(prev=>({...prev,[id]:false}));setElegidos(prev=>({...prev,[id]:v}));setFeedback(prev=>{const next={...prev};delete next[id];return next})}
 function elegirEnlace(s:SeguimientoAdminPedido,v:string){if(enCurso.current||historiaRef.current||guardandoRef.current||detalleRef.current||accesoDenegado.current)return;const id=s.id;registrarBorrador(s,elegidos[id]??s.estado,v,revisados[id]===true);setEnlaces(prev=>({...prev,[id]:v}));setFeedback(prev=>{const next={...prev};delete next[id];return next})}
 async function guardar(s:SeguimientoAdminPedido){
  const deseado=elegidos[s.id]??s.estado,raw=(enlaces[s.id]??s.enlacePagoEnvio??'').trim()
  const enlace=deseado==='envio_pago_pendiente'&&raw?enlacePagoEnvioUI(raw):null
  const exigeRevision=requiereRevisionComprobanteUI(s,deseado),confirmarRevision=exigeRevision&&s.comprobanteDisponible&&revisados[s.id]===true
  if(!seguimientoHabilitado||!s.editable||esEnvioVendedora(s)&&esEstadoPagoEnvio(deseado)||(deseado==='envio_pago_pendiente'&&!!raw&&!enlace)||(s.estado===deseado&&s.enlacePagoEnvio===enlace)||requiereDatosDespachoUI(s,deseado)||requiereEntregaPreviaUI(s,deseado)||exigeRevision&&!confirmarRevision||detalleId===s.id||detalleRef.current||bloqueados[s.id]||guardandoRef.current||enCurso.current||historiaRef.current)return
  guardandoRef.current=true;setGuardando(s.id)
  try{
   const r=await fetch('/api/admin/pedidos/seguimiento',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:s.id,revision:s.revision,estado:deseado,enlacePagoEnvio:enlace,...(confirmarRevision?{comprobanteRevisado:true}:{})}),signal:AbortSignal.timeout(40000)})
   const d=await r.json()
   if(r.status===401||r.status===403){denegar();return}
   if(r.status===409){setFeedback(p=>({...p,[s.id]:{error:true,mensaje:'El pedido cambió. Actualizá los pedidos antes de volver a guardar.'}}));setBloqueados(p=>({...p,[s.id]:true}));marcarBorrador(s.id,true);return}
   const actualizado=r.ok?confirmarSeguimientoAdminUI(d.seguimiento,s,deseado,enlace,confirmarRevision):null
   if(!actualizado)throw Error()
   actualizarResumen(actualizado)
   setElegidos(prev=>({...prev,[s.id]:actualizado.estado}));setEnlaces(prev=>({...prev,[s.id]:actualizado.enlacePagoEnvio??''}))
   setRevisados(prev=>({...prev,[s.id]:false}));setFeedback(p=>({...p,[s.id]:{error:false,mensaje:'Seguimiento guardado. Ya se refleja en el seguimiento.'}}));marcarBorrador(s.id,false)
  }catch{
   setFeedback(p=>({...p,[s.id]:{error:true,mensaje:'No pudimos confirmar que se guardó. Actualizá los pedidos antes de reintentar.'}}));setBloqueados(p=>({...p,[s.id]:true}));marcarBorrador(s.id,true)
  }finally{guardandoRef.current=false;setGuardando(null)}
 }
 const recienteIDs=new Set(pedidos?.map(p=>p.paymentId)??[])
 const resto=(guardados??[]).filter(p=>!recienteIDs.has(p.id))
 const coincide=(s:SeguimientoAdminPedido|null)=>(filtro==='todos'||(filtro==='sin_comprobar'?!s:s?.estado===filtro))&&coincideModalidadEntrega(s,filtroModalidad)
 const seguimientoReciente=(p:PedidoReciente)=>{
  const historico=(guardados??[]).find(g=>g.id===p.paymentId)
  const s=historico&&(!p.seguimiento||historico.revision>p.seguimiento.revision)?{...historico,editable:false}:p.seguimiento
  return s&&consultaVencida?{...s,editable:false}:s
 }
 const recientesFiltrados=(pedidos??[]).filter(p=>coincide(seguimientoReciente(p))),guardadosFiltrados=resto.filter(coincide)
 const ocupado=cargando||cargandoGuardados||detalleCargando||guardando!==null
 const control=(original:SeguimientoAdminPedido|null)=>{const s=original&&historiaVencida&&!recienteIDs.has(original.id)?{...original,editable:false}:original;return <>{formularioClienteHabilitado&&s?.editable&&s.envio.modalidad==='clienta'&&s.envio.estado==='incompleto'&&['recibido','envio_pago_pendiente'].includes(s.estado)&&<FormularioClienteFlor key={s.id+':'+s.revision} paymentId={s.id} onAdopted={()=>void actualizar()}/>}<DatosEnvioAdmin s={s} abierto={!!(s&&detalleId===s.id)} datos={s&&detalleId===s.id?datosEnvio:null} referencia={s&&detalleId===s.id?referenciaEnvio:null} cargando={!!(s&&detalleId===s.id&&detalleCargando)} error={s&&detalleId===s.id?detalleError:''} bloqueado={!!(s&&detalleId===s.id&&(detalleBloqueado||detalleRevision!==s.revision))} archivo={s&&detalleId===s.id?archivoEnvio:null} errorArchivo={s&&detalleId===s.id?archivoError:''} cubierto={!!(s&&detalleId===s.id&&cubierto)} onCubierto={v=>{setCubierto(v);if(v){setArchivoEnvio(null);setArchivoError('')}}} ocupado={ocupado} onAbrir={()=>{if(s)void abrirDetalle(s)}} onRecomprobar={()=>{if(s)void abrirDetalle(s,true)}} onCerrar={cerrarDetalle} onDatos={setDatosEnvio} onArchivo={f=>{setArchivoEnvio(comprobanteEnvioValidoUI(f)?f:null);setArchivoError(f&&!comprobanteEnvioValidoUI(f)?'Usá PDF, JPG, PNG o WebP de hasta 3 MB.':'')}} onGuardar={()=>{if(s)void guardarDatos(s)}}/><SeguimientoControl s={s} elegido={s?elegidos[s.id]:undefined} enlaceElegido={s?enlaces[s.id]:undefined} onElegir={v=>{if(s)elegir(s,v)}} onEnlace={v=>{if(s)elegirEnlace(s,v)}} onGuardar={()=>{if(s)void guardar(s)}} revisionConfirmada={!!(s&&revisados[s.id])} onRevisar={value=>{if(s&&!enCurso.current&&!historiaRef.current&&!guardandoRef.current&&!detalleRef.current&&!accesoDenegado.current){registrarBorrador(s,elegidos[s.id]??s.estado,enlaces[s.id]??s.enlacePagoEnvio??'',value);setRevisados(prev=>({...prev,[s.id]:value}))}}} busy={ocupado||!!(s&&detalleId===s.id)} saving={!!s&&guardando===s.id} bloqueado={!!(s&&bloqueados[s.id])} feedback={s?feedback[s.id]:undefined}/></>}
 const pedidosComision:PedidoParaComision[]=comisionesInternas&&pedidos&&!consultaVencida&&!sinAcceso?pedidos.flatMap(p=>{
  const seguimiento=seguimientoReciente(p),gross=importePedidoComisionInterna(p,p.paymentId)
  return seguimiento&&seguimiento.afiliada===null&&gross!==null?[{paymentId:p.paymentId,grossMinor:gross,paidAt:p.paidAt,titulo:p.lines.map(l=>l.title).join(' · ').slice(0,120)}]:[]
 }):[]
 return <section aria-labelledby="pedidos-whop-titulo" className="mt-8 min-w-0">
  <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 id="pedidos-whop-titulo" className="font-serif text-2xl font-semibold">Pedidos de Whop</h2><p className="mt-2 text-xs leading-5 text-[#746A64]">{seguimientoHabilitado?'Registrá el estado de entrega. Los seguimientos guardados se conservan después de siete días.':'Consulta acotada a pagos de los últimos siete días. Solo lectura. No realiza cobros ni despachos.'}</p></div>{(habilitado||seguimientoHabilitado)&&<button type="button" disabled={ocupado||!!detalleId||sinAcceso} onClick={()=>void actualizar()} className={`${boton} bg-[#294A38] !text-white`}>{cargando||cargandoGuardados?'Consultando…':pedidos===null&&habilitado?'Consultar ventas':'Actualizar pedidos'}</button>}</div>
  {habilitado&&!sinAcceso&&<p className="mt-2 text-xs leading-5 text-[#655B56]">{detalleId||cantidadBorradores>0?'Actualización automática en pausa mientras editás. Guardá o cancelá los cambios.':'Las ventas se consultan al entrar y se actualizan cada 90 segundos mientras esta pestaña está visible.'}{ultimaConsulta!==null&&<> · Última consulta: <strong>{new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',hour:'2-digit',minute:'2-digit'}).format(ultimaConsulta)} h.</strong></>}</p>}
  {consultaVencida&&pedidos!==null&&<p role="alert" className="mt-3 rounded-xl bg-[#FFFAF2] p-3 text-xs font-semibold text-[#774917]">La lista anterior quedó desactualizada. Volvé a consultar antes de editar o despachar.</p>}
  {!habilitado&&<p role="status" className="mt-4 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm leading-6 text-[#655B56]">La consulta de ventas recientes todavía no está disponible. Verificá los pedidos en Whop.</p>}
  {seguimientoHabilitado&&<p className="mt-3 text-xs leading-5 text-[#655B56]">Los cambios de estado de entrega son manuales y no modifican Whop, sus cobros, stock o comisiones. No son seguimiento automático del transporte.</p>}
  {estado&&<p role="status" className="mt-3 break-words text-sm leading-5 text-[#655B56]">{estado}</p>}
  {unknown>0&&<p role="alert" className="mt-2 rounded-xl bg-[#F4CAD8]/50 p-3 text-sm">{unknown} pagos necesitan clasificación manual antes de mostrarse como pedidos físicos.</p>}
  {cargandoGuardados&&<p role="status" className="mt-4 text-sm text-[#655B56]">Comprobando los seguimientos guardados…</p>}
  {errorGuardados&&<p role="alert" className="mt-4 rounded-xl border border-[#EC9BB6] bg-[#FFFDFA] p-3 text-sm text-[#7C1D2A]">{errorGuardados}</p>}
  {seguimientoHabilitado&&((pedidos?.length??0)>0||(guardados?.length??0)>0)&&<div className="mt-5 grid max-w-xl gap-3 sm:grid-cols-2"><label className="block min-w-0 text-xs font-semibold text-[#294A38]">Filtrar por estado<select value={filtro} onChange={e=>setFiltro(e.target.value as typeof filtro)} className="mt-1 min-h-11 w-full rounded-xl border border-[#E7DDD5] bg-white px-3 text-base text-[#211C19]"><option value="todos">Todos los pedidos</option>{Object.entries(ESTADOS_SEGUIMIENTO_PEDIDO).map(([k,v])=><option key={k} value={k}>{v}</option>)}<option value="sin_comprobar">Sin comprobar</option></select></label><label className="block min-w-0 text-xs font-semibold text-[#294A38]">Modalidad de entrega<select value={filtroModalidad} onChange={e=>{const v=e.target.value;if(v==='todos'||v==='vendedora'||v==='clienta'||v==='sin_definir')setFiltroModalidad(v)}} className="mt-1 min-h-11 w-full rounded-xl border border-[#E7DDD5] bg-white px-3 text-base text-[#211C19]"><option value="todos">Todas las modalidades</option><option value="vendedora">Envío a la vendedora</option><option value="clienta">Envío a la clienta</option><option value="sin_definir">Sin definir</option></select></label></div>}
  {comisionesInternas&&seguimientoHabilitado&&<ComisionesInternasAdmin pedidos={pedidosComision} disponibles={habilitado&&pedidos!==null&&!cargando&&!consultaVencida&&!sinAcceso}/>}
  {habilitado&&pedidos!==null&&<div className="mt-6 min-w-0"><h3 className="text-base font-semibold">Pedidos recientes <span className="ml-1 text-xs font-normal text-[#746A64]">Últimos 7 días</span></h3>{pedidos.length===0?<p className="mt-3 rounded-xl bg-[#F4EFEA] p-3 text-sm text-[#655B56]">No hay pedidos físicos comprobados en esta consulta.</p>:recientesFiltrados.length===0?<p className="mt-3 text-sm text-[#655B56]">No hay pedidos recientes con estos filtros.</p>:<div className="mt-3 space-y-3">{recientesFiltrados.map(p=>{const s=seguimientoReciente(p);return <article key={p.paymentId} className="min-w-0 rounded-[22px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
   <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.paidAt)}</p><h4 className="mt-1 break-words text-base font-semibold">{p.destination?.name??'Destinatario sin comprobar'}</h4><p className="mt-1 break-all text-xs text-[#746A64]">{p.paymentId}</p></div><p className="font-impact text-lg font-semibold text-[#294A38]">{dinero(p.charged)}</p></div>
   <dl className="mt-3 grid min-w-0 gap-2 rounded-xl bg-[#F4EFEA] p-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-[#746A64]">Pago en Whop</dt><dd className="mt-1 font-medium">{pagoTexto(p.paymentStatus)}</dd></div><div><dt className="text-xs text-[#746A64]">Estado de entrega</dt><dd className="mt-1 font-medium">{s?<EstadoPedidoModal s={s}/>:'Estado sin comprobar'}</dd></div><div className="sm:col-span-2"><dt className="text-xs text-[#746A64]">Modalidad de entrega</dt><dd className="mt-1"><ModalidadPedido s={s}/></dd></div></dl>
   <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2"><div className="min-w-0 rounded-xl border border-[#E7DDD5] p-3"><p className="text-xs font-semibold text-[#294A38]">Productos</p><ul className="mt-2 space-y-1 text-sm leading-6">{p.lines.map((l,i)=><li className="[overflow-wrap:anywhere]" key={l.id??i}>{l.quantity===null?'Cantidad por confirmar · ':l.quantity+' × '}{l.title} <span className="text-xs text-[#746A64]">· {l.sku??'SKU pendiente'}</span></li>)}</ul></div><div className="min-w-0 rounded-xl border border-[#E7DDD5] p-3"><p className="text-xs font-semibold text-[#294A38]">{esEnvioVendedora(s)?'Datos de compra en Whop':'Destino del pedido'}</p>{esEnvioVendedora(s)&&<p className="mt-1 text-xs leading-5 text-[#655B56]">Coordiná el destino con la vendedora; no se deduce de la dirección de la clienta.</p>}<p className="mt-2 break-words text-sm leading-6">{p.destination?[p.destination.line1,p.destination.line2,p.destination.city,p.destination.state,p.destination.postalCode,p.destination.country].filter(Boolean).join(', '):'Dirección de envío no disponible'}</p><p className="mt-2 text-xs text-[#746A64]">Teléfono de la compradora</p><p className="mt-1 break-words text-sm">{p.phone??'Sin informar en Whop'}</p></div></div>
   {p.blocks.some(b=>!esEnvioVendedora(s)||!['destination_missing','destination_unsupported','contact_missing'].includes(b))&&<p role="alert" className="mt-3 rounded-xl bg-[#F4CAD8]/50 p-3 text-sm">Necesita revisión antes de preparar el envío.</p>}
   {seguimientoHabilitado?<><div className="mt-3"><AfiliadaPedido seguimiento={s}/></div>{control(s)}</>:<p className="mt-3 text-xs text-[#746A64]">Verificá embalaje, cotización, condiciones de envío y afiliación en el pedido.</p>}
  </article>})}</div>}</div>}
  {seguimientoHabilitado&&guardados!==null&&<section aria-label="Seguimientos guardados" className="mt-6 min-w-0"><h3 className="text-base font-semibold">Seguimientos guardados</h3><p className="mt-1 text-xs leading-5 text-[#746A64]">Pedidos con un estado registrado que no aparecen en la consulta de ventas de arriba. Verificá el pago antes de despachar.</p>{guardados.length===0?<p className="mt-3 rounded-xl bg-[#F4EFEA] p-3 text-sm text-[#655B56]">Todavía no hay seguimientos guardados.</p>:guardadosFiltrados.length===0?<p className="mt-3 text-sm text-[#655B56]">{resto.length===0?'Todos los seguimientos están en los pedidos recientes.':'No hay seguimientos con estos filtros.'}</p>:<div className="mt-3 space-y-3">{guardadosFiltrados.map(p=><article key={p.id} className="min-w-0 rounded-[22px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#746A64]">Compra · {fechaSeguimientoUI(p.fecha)}</p><h4 className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{p.producto.titulo??'Producto sin detalle disponible'}</h4><p className="mt-1 break-all text-xs text-[#746A64]">{p.id}</p></div><EstadoPedidoModal s={p}/></div><div className="mt-3"><ModalidadPedido s={p}/></div><div className="mt-3"><AfiliadaPedido seguimiento={p}/></div>{control(p)}</article>)}</div>}</section>}
 </section>
}
