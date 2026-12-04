'use client'

import {useCallback,useEffect,useRef,useState} from 'react'
import {consultaGuardadaUI,leerConsultaPropiaUI,sumarMensajesAnteriores,normalizarMensajeConsulta,nuevoRequestIdConsulta,mensajeConsultaValido,type ConversacionConsulta} from '@/lib/reto-soporte-ui'
import {AvisoConsulta,botonClaro,ConversacionMensajes,EditorConsulta,EstadoConsulta} from '@/components/soporte/ConsultasPresentacion'
import {accesoPerdido,mensajeErrorConsulta,solicitudConsulta} from '@/components/soporte/consulta-http'
const endpoint='/api/reto-diciembre/soporte'

export default function AyudaReto({temaVenta=false}:{temaVenta?:boolean}={}){
 const [conversacion,setConversacion]=useState<ConversacionConsulta|null>(null),[lista,setLista]=useState(false),[texto,setTexto]=useState(''),[archivo,setArchivo]=useState<File|null>(null),[errorAdjunto,setErrorAdjunto]=useState('')
 const [operacion,setOperacion]=useState<'lectura'|'anterior'|'mensaje'|null>('lectura'),[error,setError]=useState(''),[aviso,setAviso]=useState('')
 const active=useRef<AbortController|null>(null),intento=useRef<{texto:string;archivo:File|null;id:string}|null>(null)
 const limpiarAcceso=useCallback(()=>{setConversacion(null);setLista(false);setTexto('');setArchivo(null);setErrorAdjunto('');intento.current=null},[])
 const cargarActual=useCallback(async(c:AbortController)=>{
  const data=leerConsultaPropiaUI(await solicitudConsulta(endpoint,c.signal))
  if(!data)throw Error('invalid')
  if(c.signal.aborted||active.current!==c)return
  setConversacion(data.conversacion);setLista(true)
  const propia=data.conversacion,ultimo=propia?.mensajes.at(-1)?.seq
  if(propia&&propia.sinLeer>0&&ultimo===propia.ultimoSeq){
   try{
    const ok=consultaGuardadaUI(await solicitudConsulta(endpoint,c.signal,{accion:'leer',hasta:ultimo}))
    if(ok&&!c.signal.aborted&&active.current===c)setConversacion(prev=>prev?.id===propia.id&&prev.ultimoSeq===ultimo?{...prev,sinLeer:0}:prev)
   }catch(e){if(accesoPerdido(e)&&active.current===c&&!c.signal.aborted){limpiarAcceso();setError(mensajeErrorConsulta(e))}}
  }
 },[limpiarAcceso])
 const ejecutar=useCallback(async(tipo:'lectura'|'anterior'|'mensaje',fn:(c:AbortController)=>Promise<void>)=>{
  if(active.current)return
  const c=new AbortController();active.current=c;setOperacion(tipo);setError('');setAviso('')
  try{await fn(c)}catch(e){if(!c.signal.aborted&&active.current===c){if(accesoPerdido(e))limpiarAcceso();setError(mensajeErrorConsulta(e))}}
  finally{if(active.current===c){active.current=null;if(!c.signal.aborted)setOperacion(null)}}
 },[limpiarAcceso])
 const actualizar=useCallback(()=>ejecutar('lectura',cargarActual),[ejecutar,cargarActual])
 useEffect(()=>{void actualizar();return()=>{active.current?.abort();active.current=null}},[actualizar])

 function anteriores(){
  if(!conversacion?.hayMasAntiguos||!conversacion.mensajes.length)return
  const actual=conversacion
  void ejecutar('anterior',async c=>{
   const antes=actual.mensajes[0].seq
   const data=leerConsultaPropiaUI(await solicitudConsulta(endpoint+'?antes='+encodeURIComponent(String(antes)),c.signal),antes)
   if(!data?.conversacion)throw Error()
   const merged=sumarMensajesAnteriores(actual,data.conversacion);if(!merged)throw Error()
   if(!c.signal.aborted&&active.current===c)setConversacion(merged)
  })
 }
 function cambiarArchivo(v:File|null){if(v!==archivo)intento.current=null;setArchivo(v)}
 function enviar(){
  if(!lista||!mensajeConsultaValido(texto,archivo)||errorAdjunto||active.current)return
  const envio=normalizarMensajeConsulta(texto,archivo)
  if(envio===null)return
  // Keep the exact same request ID on retry of an uncertain submission so
  // a network timeout cannot cause a duplicate message.
  try{if(intento.current?.texto!==envio||intento.current.archivo!==archivo)intento.current={texto:envio,archivo,id:nuevoRequestIdConsulta()}}catch{setError('No pudimos preparar tu mensaje. Probá actualizar la página.');return}
  const requestId=intento.current?.id;if(!requestId)return
  void ejecutar('mensaje',async c=>{
   const ok=consultaGuardadaUI(await solicitudConsulta(endpoint,c.signal,{accion:'mensaje',requestId,texto:envio},archivo))
   if(!ok)throw Error()
   if(c.signal.aborted||active.current!==c)return
   intento.current=null;setTexto('');setArchivo(null);setErrorAdjunto('');setAviso('Mensaje enviado al equipo.')
   try{await cargarActual(c)}catch(e){if(!c.signal.aborted&&active.current===c){if(accesoPerdido(e))limpiarAcceso();setError('Tu mensaje se guardó. Actualizá para ver la conversación.');setLista(false)}}
  })
 }
 return <section className="overflow-hidden rounded-[26px] border border-[#E7DDD5] bg-[#FAF7F3] shadow-[0_12px_35px_rgba(104,70,54,0.06)]">
  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DDD5] bg-[#FFFDFA] px-4 py-4 sm:px-6">
   <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.17em] text-[#294A38]">Tu conversación</p><h2 className="mt-1 text-xl font-semibold tracking-tight">Equipo Socias</h2></div>
   <div className="flex flex-wrap items-center gap-2">{conversacion&&<EstadoConsulta estado={conversacion.estado}/>}<button type="button" disabled={operacion!==null} className={botonClaro} onClick={()=>void actualizar()}>{operacion==='lectura'?'Actualizando…':'Actualizar'}</button></div>
  </header>
  <div className="min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
   {operacion==='lectura'&&!lista&&<p role="status" className="text-sm text-[#655B56]">Cargando tu conversación…</p>}
   {lista&&!conversacion&&<div className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><p className="font-serif text-2xl text-[#211C19]">¿En qué podemos ayudarte?</p><p className="mt-2 text-sm leading-6 text-[#655B56]">Escribinos tu duda sobre el Reto, las clases, tu cuenta o la afiliación. Tu conversación queda guardada acá.</p></div>}
   {conversacion&&<><ConversacionMensajes conversacion={conversacion} admin={false} ocupado={operacion!==null} alCargarAnteriores={anteriores}/>{conversacion.estado==='resuelta'&&<p className="rounded-xl bg-[#E9EFE7] px-3 py-2 text-sm text-[#294A38]">Esta consulta fue resuelta. Podés escribirnos otra vez si necesitás ayuda.</p>}</>}
   {error&&<AvisoConsulta error>{error}</AvisoConsulta>}{aviso&&<AvisoConsulta>{aviso}</AvisoConsulta>}
   {lista&&<EditorConsulta id="mensaje-ayuda-reto" texto={texto} alCambiar={setTexto} archivo={archivo} alAdjuntar={cambiarArchivo} errorAdjunto={errorAdjunto} alErrorAdjunto={setErrorAdjunto} alEnviar={enviar} ocupado={operacion==='mensaje'} disabled={operacion!==null&&operacion!=='mensaje'} accion="Enviar mensaje" placeholder={temaVenta?'Referencia, fecha e importe de la venta…':'Contanos qué necesitás…'}/>}
   <p className="text-xs leading-5 text-[#655B56]">Esta conversación es privada entre vos y el equipo. No compartas contraseñas ni datos de tarjetas, tampoco en capturas.</p>
  </div>
 </section>
}
