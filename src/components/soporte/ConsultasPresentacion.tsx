import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ESTADOS_CONSULTA,fechaConsulta,mensajeConsultaValido,adjuntoConsultaValido,enlaceAdjuntoConsultaUI,type EstadoConsulta,type ConversacionConsulta} from '@/lib/reto-soporte-ui'

export const botonClaro='inline-flex min-h-11 items-center justify-center rounded-full border border-[#DED4CB] bg-[#FFFDFA] px-4 py-2.5 text-center text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
export const botonVerde='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#1E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
const tonos:Record<EstadoConsulta,string>={pendiente:'bg-[#F4CAD8] text-[#7C2945]',respondida:'bg-[#E4ECE3] text-[#294A38]',resuelta:'bg-[#EFE9E1] text-[#655B56]'}
export function EstadoConsulta({estado}:{estado:EstadoConsulta}){
 return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold leading-none ${tonos[estado]}`}><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current"/>{ESTADOS_CONSULTA[estado]}</span>
}
export function ConversacionMensajes({conversacion,admin,ocupado,alCargarAnteriores}:{conversacion:ConversacionConsulta;admin:boolean;ocupado:boolean;alCargarAnteriores:()=>void}){
 return <div className="min-w-0 space-y-4">
  {conversacion.hayMasAntiguos&&<div className="text-center"><button type="button" disabled={ocupado} onClick={alCargarAnteriores} className={botonClaro}>Ver mensajes anteriores</button></div>}
  <ol aria-label="Mensajes de la conversación" className="min-w-0 space-y-3">
   {conversacion.mensajes.map(m=>{const propio=admin?m.autor==='equipo':m.autor==='alumna',ruta=m.adjunto?enlaceAdjuntoConsultaUI(admin,conversacion.id,m.seq):null;return <li key={m.seq} className={`flex min-w-0 ${propio?'justify-end':'justify-start'}`}><div className={`min-w-0 max-w-[min(88%,680px)] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[80%] ${propio?'rounded-br-sm bg-[#F4CAD8] text-[#34242B]':'rounded-bl-sm border border-[#E7DDD5] bg-[#FFFDFA] text-[#211C19]'}`}>
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px] font-medium leading-4"><span>{propio?(admin?'Equipo Socias':'Vos'):(admin?'Alumna':'Equipo Socias')}</span><time dateTime={m.creadoAt} className="text-[#655B56]">{fechaConsulta(m.creadoAt)}</time></div>{m.texto&&<p className="mt-2 whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{m.texto}</p>}
    {ruta&&<ImagenConsulta key={ruta} ruta={ruta}/>}
   </div></li>})}
  </ol>
 </div>
}
export function AvisoConsulta({error,children}:{error?:boolean;children:ReactNode}){
 return <p role={error?'alert':'status'} className={`rounded-xl px-3 py-2.5 text-sm leading-5 [overflow-wrap:anywhere] ${error?'border border-[#EDC0CC] bg-[#FDF2F5] text-[#7C1D2A]':'bg-[#E9EFE7] text-[#294A38]'}`}>{children}</p>
}
function IconoFoto(){return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4 shrink-0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-4 3 2.5 4-4 5 4.5"/></svg>}
function ImagenConsulta({ruta}:{ruta:string}){
 const [fallo,setFallo]=useState(false)
 // Native img intentionally avoids provider URLs and Next's shared optimizer.
 return <div className="mt-3 min-w-0 overflow-hidden rounded-xl border border-[#E7DDD5] bg-[#FFFDFA]">
  {!fallo&&<a href={ruta} target="_blank" rel="noopener noreferrer" aria-label="Abrir imagen de la conversación" className="block focus-visible:outline-2 focus-visible:outline-[#294A38]">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={ruta} referrerPolicy="no-referrer" alt="Imagen adjunta a la consulta" loading="lazy" decoding="async" onError={()=>setFallo(true)} className="block max-h-80 w-auto max-w-full object-contain"/>
  </a>}
  <a href={ruta} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="flex min-h-11 items-center gap-2 px-3 py-2 text-xs font-semibold text-[#294A38] underline focus-visible:outline-2 focus-visible:outline-[#294A38]">{fallo?'No se pudo mostrar la imagen · abrir captura ↗':'Abrir imagen ↗'}</a>
 </div>
}
/** Browser object URLs are ephemeral and revoked on replacement or unmount. */
function PrevisualizarAdjunto({archivo}:{archivo:File}){
 const image=useRef<HTMLImageElement|null>(null)
 useEffect(()=>{
  const el=image.current;if(!el||typeof URL.createObjectURL!=='function')return
  let url:string;try{url=URL.createObjectURL(archivo)}catch{return}
  el.src=url;el.hidden=false
  return()=>{el.hidden=true;el.removeAttribute('src');URL.revokeObjectURL(url)}
 },[archivo])
 return <div className="flex min-w-0 items-center gap-3">
  <div className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#E7DDD5] bg-white text-[#294A38]"><IconoFoto/>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img ref={image} hidden alt="Vista previa de la imagen seleccionada" className="absolute inset-0 h-full w-full bg-white object-contain"/>
  </div>
  <div className="min-w-0"><p className="text-xs font-semibold text-[#294A38]">Imagen seleccionada</p><p className="mt-1 truncate text-xs text-[#655B56]" title={archivo.name}>{archivo.name}</p></div>
 </div>
}
export function EditorConsulta({id,texto,alCambiar,alEnviar,ocupado,disabled=false,accion,placeholder,archivo=null,alAdjuntar,errorAdjunto='',alErrorAdjunto}:{id:string;texto:string;alCambiar:(v:string)=>void;alEnviar:()=>void;ocupado:boolean;disabled?:boolean;accion:string;placeholder:string;archivo?:File|null;alAdjuntar?:(f:File|null)=>void;errorAdjunto?:string;alErrorAdjunto?:(v:string)=>void}){
 const valido=mensajeConsultaValido(texto,archivo)&&!errorAdjunto
 const seleccionar=useRef<HTMLInputElement|null>(null)
 function cambiarArchivo(f:File|null){
  if(!alAdjuntar||ocupado||disabled)return
  if(f&&!adjuntoConsultaValido(f)){alAdjuntar(null);alErrorAdjunto?.('Elegí una imagen JPG, PNG o WebP de hasta 3 MB.');return}
  alAdjuntar(f);alErrorAdjunto?.('')
 }
 return <form className="min-w-0 border-t border-[#E7DDD5] pt-4" onSubmit={e=>{e.preventDefault();if(!ocupado&&!disabled&&valido)alEnviar()}}>
  <label htmlFor={id} className="block text-sm font-semibold text-[#211C19]">Tu mensaje</label><textarea id={id} value={texto} onChange={e=>alCambiar(e.target.value)} disabled={ocupado||disabled} maxLength={2000} rows={4} required={!archivo} placeholder={placeholder} className="mt-2 block w-full min-w-0 resize-y rounded-2xl border border-[#DED4CB] bg-[#FFFDFA] p-3 text-base leading-6 text-[#211C19] outline-none focus:border-[#294A38] focus:ring-2 focus:ring-[#294A38]/15 disabled:opacity-60" />
  {alAdjuntar&&<div className="mt-3 min-w-0 space-y-2">
   <input id={id+'-adjunto'} ref={seleccionar} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Elegir imagen o captura" disabled={ocupado||disabled} onChange={e=>{const f=e.currentTarget.files?.[0]??null;if(f)cambiarArchivo(f);e.currentTarget.value=''}}/>
   <button type="button" disabled={ocupado||disabled} className={botonClaro+' gap-2'} onClick={()=>seleccionar.current?.click()}><IconoFoto/>{archivo?'Cambiar imagen':'Adjuntar imagen'}</button>
   <p className="text-xs leading-5 text-[#746A64]">JPG, PNG o WebP · hasta 3 MB.</p>
   {archivo&&<div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-3"><div className="min-w-0 flex-1"><PrevisualizarAdjunto archivo={archivo}/></div><button type="button" disabled={ocupado||disabled} onClick={()=>cambiarArchivo(null)} className="min-h-11 shrink-0 rounded-full px-3 text-xs font-semibold text-[#7C1D2A] underline focus-visible:outline-2 focus-visible:outline-[#7C1D2A] disabled:opacity-50">Quitar imagen</button></div>}
   {errorAdjunto&&<p role="alert" className="rounded-xl bg-[#FDF2F5] px-3 py-2 text-xs font-semibold text-[#7C1D2A]">{errorAdjunto} <button type="button" disabled={ocupado||disabled} onClick={()=>alErrorAdjunto?.('')} className="min-h-11 underline">Descartar</button></p>}
  </div>}
  <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><span className="text-xs tabular-nums text-[#746A64]">{texto.length}/2000</span><button type="submit" disabled={ocupado||disabled||!valido} className={`${botonVerde} w-full sm:w-auto`}>{ocupado?'Enviando…':accion}</button></div>
 </form>
}
