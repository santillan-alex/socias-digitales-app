import type {ReactNode} from 'react'
import {ESTADOS_CONSULTA,fechaConsulta,textoConsultaValido,type EstadoConsulta,type ConversacionConsulta} from '@/lib/reto-soporte-ui'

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
   {conversacion.mensajes.map(m=>{const propio=admin?m.autor==='equipo':m.autor==='alumna';return <li key={m.seq} className={`flex min-w-0 ${propio?'justify-end':'justify-start'}`}><div className={`min-w-0 max-w-[min(88%,680px)] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[80%] ${propio?'rounded-br-sm bg-[#F4CAD8] text-[#34242B]':'rounded-bl-sm border border-[#E7DDD5] bg-[#FFFDFA] text-[#211C19]'}`}>
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px] font-medium leading-4"><span>{propio?(admin?'Equipo Socias':'Vos'):(admin?'Alumna':'Equipo Socias')}</span><time dateTime={m.creadoAt} className="text-[#655B56]">{fechaConsulta(m.creadoAt)}</time></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{m.texto}</p>
   </div></li>})}
  </ol>
 </div>
}
export function AvisoConsulta({error,children}:{error?:boolean;children:ReactNode}){
 return <p role={error?'alert':'status'} className={`rounded-xl px-3 py-2.5 text-sm leading-5 [overflow-wrap:anywhere] ${error?'border border-[#EDC0CC] bg-[#FDF2F5] text-[#7C1D2A]':'bg-[#E9EFE7] text-[#294A38]'}`}>{children}</p>
}
export function EditorConsulta({id,texto,alCambiar,alEnviar,ocupado,disabled=false,accion,placeholder}:{id:string;texto:string;alCambiar:(v:string)=>void;alEnviar:()=>void;ocupado:boolean;disabled?:boolean;accion:string;placeholder:string}){
 const valido=textoConsultaValido(texto)
 return <form className="min-w-0 border-t border-[#E7DDD5] pt-4" onSubmit={e=>{e.preventDefault();if(!ocupado&&!disabled&&valido)alEnviar()}}>
  <label htmlFor={id} className="block text-sm font-semibold text-[#211C19]">Tu mensaje</label><textarea id={id} value={texto} onChange={e=>alCambiar(e.target.value)} disabled={ocupado||disabled} maxLength={2000} rows={4} required placeholder={placeholder} className="mt-2 block w-full min-w-0 resize-y rounded-2xl border border-[#DED4CB] bg-[#FFFDFA] p-3 text-base leading-6 text-[#211C19] outline-none focus:border-[#294A38] focus:ring-2 focus:ring-[#294A38]/15 disabled:opacity-60" />
  <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><span className="text-xs tabular-nums text-[#746A64]">{texto.length}/2000</span><button type="submit" disabled={ocupado||disabled||!valido} className={`${botonVerde} w-full sm:w-auto`}>{ocupado?'Enviando…':accion}</button></div>
 </form>
}
