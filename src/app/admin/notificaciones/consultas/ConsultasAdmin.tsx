'use client'

import {useCallback,useEffect,useRef,useState} from 'react'
import {avisarBandejaConsultasActualizada} from '@/lib/admin-consultas-avisos'
import {consultaGuardadaUI,fechaConsulta,leerBandejaConsultasUI,leerConsultaAdminUI,sumarMensajesAnteriores,normalizarMensajeConsulta,nuevoRequestIdConsulta,mensajeConsultaValido,type BandejaConsultas,type ConversacionConsultaAdmin} from '@/lib/reto-soporte-ui'
import {AvisoConsulta,botonClaro,ConversacionMensajes,EditorConsulta,EstadoConsulta} from '@/components/soporte/ConsultasPresentacion'
import {accesoPerdido,ErrorConsulta,mensajeErrorConsulta,solicitudConsulta} from '@/components/soporte/consulta-http'
const endpoint='/api/admin/notificaciones/consultas'
type Trabajo='bandeja'|'conversacion'|'anterior'|'mensaje'|'resolver'
export default function ConsultasAdmin(){
 const [bandeja,setBandeja]=useState<BandejaConsultas|null>(null),[pagina,setPagina]=useState(1),[seleccion,setSeleccion]=useState<string|null>(null),[conversacion,setConversacion]=useState<ConversacionConsultaAdmin|null>(null)
 const [trabajo,setTrabajo]=useState<Trabajo|null>('bandeja'),[error,setError]=useState(''),[aviso,setAviso]=useState(''),[actualizacionNecesaria,setActualizacionNecesaria]=useState(false)
 const [borradores,setBorradores]=useState<Record<string,string>>({}),[adjuntos,setAdjuntos]=useState<Record<string,File|null>>({}),[erroresAdjuntos,setErroresAdjuntos]=useState<Record<string,string>>({})
 const active=useRef<AbortController|null>(null),intentos=useRef(new Map<string,{texto:string;archivo:File|null;requestId:string}>())
 const limpiarAcceso=useCallback(()=>{setBandeja(null);setConversacion(null);setSeleccion(null);setBorradores({});setAdjuntos({});setErroresAdjuntos({});intentos.current.clear()},[])
 const cargarBandeja=useCallback(async(c:AbortController,n:number)=>{
  const d=leerBandejaConsultasUI(await solicitudConsulta(endpoint+(n===1?'':'?pagina='+String(n)),c.signal),n)
  if(!d)throw Error()
  if(!c.signal.aborted&&active.current===c){setBandeja(d);setPagina(n);avisarBandejaConsultasActualizada()}
  return d
 },[])
 const cargarDetalle=useCallback(async(c:AbortController,id:string,n:number,actualizarLista:boolean)=>{
  const d=leerConsultaAdminUI(await solicitudConsulta(endpoint+'?id='+encodeURIComponent(id),c.signal),id)
  if(!d)throw Error()
  if(c.signal.aborted||active.current!==c)return
  setConversacion(d);setSeleccion(id);setActualizacionNecesaria(false)
  const ultimo=d.mensajes.at(-1)?.seq
  if(d.sinLeer>0&&ultimo===d.ultimoSeq){
   try{
    const ok=consultaGuardadaUI(await solicitudConsulta(endpoint,c.signal,{accion:'leer',id,hasta:ultimo}))
    if(ok&&!c.signal.aborted&&active.current===c){
     setConversacion(prev=>prev?.id===id&&prev.ultimoSeq===ultimo?{...prev,sinLeer:0}:prev);avisarBandejaConsultasActualizada()
     if(actualizarLista)await cargarBandeja(c,n)
    }
   }catch(e){if(accesoPerdido(e)&&active.current===c&&!c.signal.aborted){limpiarAcceso();setError(mensajeErrorConsulta(e))}}
  }
 },[cargarBandeja,limpiarAcceso])
 const ejecutar=useCallback(async(tipo:Trabajo,fn:(c:AbortController)=>Promise<void>)=>{
  if(active.current)return
  const c=new AbortController();active.current=c;setTrabajo(tipo);setError('');setAviso('')
  try{await fn(c)}catch(e){
   if(c.signal.aborted||active.current!==c)return
   if(accesoPerdido(e))limpiarAcceso()
   else if(tipo==='mensaje'||tipo==='resolver'){
    setActualizacionNecesaria(true)
   }
   setError(mensajeErrorConsulta(e))
  }finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setTrabajo(null)}}
 },[limpiarAcceso])
 const iniciar=useCallback(()=>ejecutar('bandeja',async c=>{await cargarBandeja(c,1)}),[cargarBandeja,ejecutar])
 useEffect(()=>{void iniciar();return()=>{active.current?.abort();active.current=null}},[iniciar])
 function actualizar(){
  void ejecutar('bandeja',async c=>{
   const lista=await cargarBandeja(c,pagina)
   if(c.signal.aborted||active.current!==c)return
   if(seleccion){
    // Keep the chosen conversation even if it has just moved to another page.
    await cargarDetalle(c,seleccion,pagina,true)
   }else if(!lista.conversaciones.length)setConversacion(null)
  })
 }
 function abrir(id:string){
  if(active.current)return
  setSeleccion(id);setConversacion(null);setActualizacionNecesaria(false)
  void ejecutar('conversacion',c=>cargarDetalle(c,id,pagina,true))
 }
 function volverBandeja(){if(!active.current){setSeleccion(null);setConversacion(null);setActualizacionNecesaria(false);setError('');setAviso('')}}
 function cambiarPagina(n:number){
  if(active.current||n<1||n>10000)return
  setSeleccion(null);setConversacion(null);setActualizacionNecesaria(false)
  void ejecutar('bandeja',async c=>{await cargarBandeja(c,n)})
 }
 function anteriores(){
  if(!conversacion?.hayMasAntiguos||!conversacion.mensajes.length||active.current)return
  const actual=conversacion
  void ejecutar('anterior',async c=>{
   const antes=actual.mensajes[0].seq
   const d=leerConsultaAdminUI(await solicitudConsulta(endpoint+'?id='+encodeURIComponent(actual.id)+'&antes='+encodeURIComponent(String(antes)),c.signal),actual.id,antes)
   if(!d)throw Error()
   const merged=sumarMensajesAnteriores(actual,d);if(!merged)throw new ErrorConsulta(409)
   if(!c.signal.aborted&&active.current===c)setConversacion(merged)
  })
 }
 const texto=seleccion?borradores[seleccion]??'':'',archivo=seleccion?adjuntos[seleccion]??null:null,errorAdjunto=seleccion?erroresAdjuntos[seleccion]??'':''
 function cambiarTexto(v:string){if(seleccion)setBorradores(prev=>({...prev,[seleccion]:v}))}
 function cambiarArchivo(v:File|null){if(seleccion){if(v!==archivo)intentos.current.delete(seleccion);setAdjuntos(prev=>({...prev,[seleccion]:v}))}}
 function cambiarErrorAdjunto(v:string){if(seleccion)setErroresAdjuntos(prev=>({...prev,[seleccion]:v}))}
 function responder(){
  if(!conversacion||actualizacionNecesaria||!mensajeConsultaValido(texto,archivo)||errorAdjunto||active.current)return
  const actual=conversacion,envio=normalizarMensajeConsulta(texto,archivo),previo=intentos.current.get(actual.id)
  if(envio===null)return
  let requestId:string
  try{requestId=previo?.texto===envio&&previo.archivo===archivo?previo.requestId:nuevoRequestIdConsulta()}catch{setError('No pudimos preparar la respuesta. Probá actualizar la página.');return}
  intentos.current.set(actual.id,{texto:envio,archivo,requestId})
  void ejecutar('mensaje',async c=>{
   const ok=consultaGuardadaUI(await solicitudConsulta(endpoint,c.signal,{accion:'mensaje',id:actual.id,revision:actual.revision,requestId,texto:envio},archivo))
   if(!ok)throw Error()
   if(c.signal.aborted||active.current!==c)return
   intentos.current.delete(actual.id);setBorradores(prev=>({...prev,[actual.id]:''}));setAdjuntos(prev=>({...prev,[actual.id]:null}));setErroresAdjuntos(prev=>({...prev,[actual.id]:''}));setAviso('Respuesta enviada dentro de la plataforma.')
   try{await cargarDetalle(c,actual.id,pagina,false);await cargarBandeja(c,pagina)}catch(e){
    if(!c.signal.aborted&&active.current===c){if(accesoPerdido(e))limpiarAcceso();setActualizacionNecesaria(true);setError('La respuesta se guardó. Actualizá para comprobar la bandeja.')}
   }
  })
 }
 function resolver(){
  if(!conversacion||conversacion.estado==='resuelta'||actualizacionNecesaria||active.current)return
  const actual=conversacion
  void ejecutar('resolver',async c=>{
   const ok=consultaGuardadaUI(await solicitudConsulta(endpoint,c.signal,{accion:'resolver',id:actual.id,revision:actual.revision}))
   if(!ok)throw Error()
   if(c.signal.aborted||active.current!==c)return
   setAviso('Consulta marcada como resuelta.')
   try{await cargarDetalle(c,actual.id,pagina,false);await cargarBandeja(c,pagina)}catch(e){
    if(!c.signal.aborted&&active.current===c){if(accesoPerdido(e))limpiarAcceso();setActualizacionNecesaria(true);setError('La consulta se actualizó. Recargá para comprobar la bandeja.')}
   }
  })
 }
 const ocupado=trabajo!==null,pendientes=bandeja?.pendientes??'—',sinLeer=bandeja?.sinLeer??'—'
 return <section className="mt-7 min-w-0 space-y-5">
  <div className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3">
   {([{titulo:'Consultas',valor:bandeja?.total??'—',tono:'bg-[#FFFDFA]'},{titulo:'Pendientes',valor:pendientes,tono:'bg-[#F4CAD8]'},{titulo:'Sin leer',valor:sinLeer,tono:'bg-[#E5EDE1]'}]).map(v=><article key={v.titulo} className={`min-w-0 rounded-2xl border border-[#E7DDD5]/70 p-3 sm:p-4 ${v.tono}`}><p className="text-[10px] font-semibold uppercase tracking-wide text-[#655B56] [overflow-wrap:anywhere]">{v.titulo}</p><strong className="mt-2 block font-impact text-2xl font-semibold tabular-nums leading-tight text-[#294A38] sm:text-3xl">{v.valor}</strong></article>)}
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold text-[#211C19]">Bandeja</h2><button type="button" disabled={ocupado} onClick={actualizar} className={botonClaro}>{trabajo==='bandeja'?'Actualizando…':'Actualizar bandeja'}</button></div>
  {error&&<AvisoConsulta error>{error}</AvisoConsulta>}{aviso&&<AvisoConsulta>{aviso}</AvisoConsulta>}
  <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(240px,.75fr)_minmax(0,1.7fr)]">
   <aside aria-label="Consultas de alumnas" className={`min-w-0 overflow-hidden rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] ${seleccion?'hidden lg:block':''}`}>
    {!bandeja&&trabajo==='bandeja'&&<p role="status" className="p-4 text-sm text-[#655B56]">Cargando consultas…</p>}
    {bandeja&&<>
     {bandeja.conversaciones.length===0?<p role="status" className="p-5 text-sm text-[#655B56]">Todavía no hay consultas en esta página.</p>:<ul className="divide-y divide-[#E7DDD5]">
      {bandeja.conversaciones.map(c=><li key={c.id}><button type="button" disabled={ocupado} aria-pressed={seleccion===c.id} onClick={()=>abrir(c.id)} className={`block w-full min-w-0 px-4 py-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#294A38] ${seleccion===c.id?'bg-[#F4CAD8]/45':'hover:bg-[#F4EFEA]'}`}>
       <div className="flex min-w-0 items-start justify-between gap-2"><span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{c.nombre}</span>{c.sinLeer>0&&<span className="rounded-full bg-[#294A38] px-2 py-1 text-[10px] font-semibold text-white" aria-label={c.sinLeer+' mensajes sin leer'}>{c.sinLeer}</span>}</div>
       <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><EstadoConsulta estado={c.estado}/><time dateTime={c.actualizadoAt} className="text-[11px] text-[#655B56]">{fechaConsulta(c.actualizadoAt)}</time></div>
      </button></li>)}
     </ul>}
     <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7DDD5] p-3"><button type="button" disabled={ocupado||pagina<=1} onClick={()=>cambiarPagina(pagina-1)} className={botonClaro}>Anterior</button><span className="text-xs text-[#655B56]">Página {pagina}</span><button type="button" disabled={ocupado||pagina*50>=bandeja.total} onClick={()=>cambiarPagina(pagina+1)} className={botonClaro}>Siguiente</button></div>
    </>}
   </aside>
   <section aria-label="Detalle de consulta" className={`min-w-0 overflow-hidden rounded-[24px] border border-[#E7DDD5] bg-[#FAF7F3] ${!seleccion?'hidden lg:block':''}`}>
    {seleccion&&<div className="border-b border-[#E7DDD5] bg-[#FFFDFA] px-4 py-3 lg:hidden"><button type="button" disabled={ocupado} onClick={volverBandeja} className={botonClaro}>← Volver a bandeja</button></div>}
    {!seleccion?<div className="p-6 sm:p-8"><h3 className="font-serif text-2xl">Elegí una consulta</h3><p className="mt-2 text-sm leading-6 text-[#655B56]">Las respuestas quedan guardadas en la conversación privada de cada alumna.</p></div>:!conversacion?<p role="status" className="p-5 text-sm text-[#655B56]">{trabajo==='conversacion'?'Cargando conversación…':'Seleccioná otra consulta o actualizá la bandeja.'}</p>:<>
     <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.17em] text-[#294A38]">Consulta privada</p><h3 className="mt-1 text-xl font-semibold [overflow-wrap:anywhere]">{conversacion.nombre}</h3></div><EstadoConsulta estado={conversacion.estado}/></header>
     <div className="min-w-0 space-y-4 p-4 sm:p-5">
      <ConversacionMensajes conversacion={conversacion} admin ocupado={ocupado} alCargarAnteriores={anteriores}/>
      {actualizacionNecesaria&&<AvisoConsulta error>Actualizá antes de enviar otra respuesta.</AvisoConsulta>}
      {conversacion.estado==='resuelta'?<p className="rounded-xl bg-[#E9EFE7] p-3 text-sm text-[#294A38]">Consulta resuelta. Si la alumna vuelve a escribir, aparecerá pendiente nuevamente.</p>:<EditorConsulta id="respuesta-consulta-privada" texto={texto} alCambiar={cambiarTexto} archivo={archivo} alAdjuntar={cambiarArchivo} errorAdjunto={errorAdjunto} alErrorAdjunto={cambiarErrorAdjunto} alEnviar={responder} ocupado={trabajo==='mensaje'} disabled={ocupado&&trabajo!=='mensaje'||actualizacionNecesaria} accion="Enviar respuesta" placeholder="Respondé a la alumna…"/>}
      {conversacion.estado!=='resuelta'&&<div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7DDD5] pt-3"><p className="max-w-sm text-xs leading-5 text-[#655B56]">Cuando termines de atenderla, podés marcar la consulta como resuelta.</p><button type="button" disabled={ocupado||actualizacionNecesaria} onClick={resolver} className={botonClaro}>{trabajo==='resolver'?'Guardando…':'Marcar resuelta'}</button></div>}
     </div>
    </>}
   </section>
  </div>
 </section>
}
