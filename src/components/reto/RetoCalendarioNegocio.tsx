'use client'
import {useEffect,useState} from 'react'
import {diasCalendarioReto,fechaArgentinaReto,moverMesReto,leerHitosNegocioRetoUI,type HitoCalendarioReto} from '@/lib/reto-negocio-dashboard-ui'
import s from './RetoNegocioDashboard.module.css'

export type AgendaNegocioReto={hitos:HitoCalendarioReto[];error:boolean;desde:number}
const diasSemana=['L','M','X','J','V','S','D']
const nombreMes=(mes:string)=>new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(mes+'-01T12:00:00Z'))
const fechaCorta=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(fecha+'T12:00:00Z'))
const horaEvento=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Argentina/Cordoba'}).format(new Date(fecha))
function seguro(h:HitoCalendarioReto){if(!h.enlace)return null;try{const url=new URL(h.enlace);return url.protocol==='https:'&&!url.username&&!url.password?h.enlace:null}catch{return null}}
export default function RetoCalendarioNegocio({agenda}:{agenda?:AgendaNegocioReto}){
 const desde=agenda?.desde??null,[ahora,setAhora]=useState(desde??0),[mes,setMes]=useState(()=>desde===null?'':fechaArgentinaReto(desde).slice(0,7)),[seleccion,setSeleccion]=useState<string|null>(null)
 const [actual,setActual]=useState<{base:AgendaNegocioReto;hitos:HitoCalendarioReto[];error:boolean}|null>(null)
 const vigente=actual?.base===agenda?actual:agenda
 useEffect(()=>{
  if(!agenda)return
  const c=new AbortController();let busy=false
  const tiempo=()=>setAhora(Date.now())
  async function cargar(){
   if(document.hidden||busy||c.signal.aborted)return;busy=true;tiempo()
   const request=new AbortController(),cancelar=()=>request.abort();c.signal.addEventListener('abort',cancelar,{once:true})
   const timeout=setTimeout(()=>{request.abort();if(!c.signal.aborted)setActual({base:agenda!,hitos:[],error:true})},12000)
   try{const r=await fetch('/api/agenda?alcance=reto_diciembre',{cache:'no-store',credentials:'same-origin',signal:request.signal}),d=r.ok?leerHitosNegocioRetoUI(await r.json()):null;if(!d)throw Error();if(!c.signal.aborted&&!request.signal.aborted)setActual({base:agenda!,hitos:d,error:false})}
   catch{if(!c.signal.aborted)setActual({base:agenda!,hitos:[],error:true})}
   finally{clearTimeout(timeout);c.signal.removeEventListener('abort',cancelar);busy=false}
  }
  const timer=window.setInterval(()=>void cargar(),60_000),visible=()=>{if(!document.hidden)void cargar()};document.addEventListener('visibilitychange',visible)
  return()=>{c.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visible)}
 },[agenda])
 if(!desde||!vigente)return <section className={s.agendaCard} aria-label="Calendario del Reto"><div className={s.cardHeading}><div><p className={s.overline}>Tu agenda</p><h3>Calendario</h3></div></div><p className={s.emptyText}>Tu calendario aparecerá cuando esté habilitado.</p></section>
 const hoy=fechaArgentinaReto(ahora),mesActual=mes||hoy.slice(0,7),diaActivo=seleccion??hoy,days=diasCalendarioReto(mesActual)??[],hitos=vigente.error?[]:vigente.hitos.filter(h=>Number.isFinite(Date.parse(h.fecha)))
 const diasEventos=new Set(hitos.map(h=>fechaArgentinaReto(Date.parse(h.fecha))))
 const seleccionados=hitos.filter(h=>fechaArgentinaReto(Date.parse(h.fecha))===diaActivo).sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha))
 const proximos=hitos.filter(h=>Date.parse(h.fecha)>=ahora).sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha))
 const mostrar=seleccion!==null?seleccionados:seleccionados.length?seleccionados:proximos.slice(0,3)
 const etiqueta=seleccion!==null||seleccionados.length?(diaActivo===hoy?'Hoy':fechaCorta(diaActivo)):'Próximos encuentros'
 function hoyClick(){setMes(hoy.slice(0,7));setSeleccion(null)}
 function cambiarMes(n:number){setMes(moverMesReto(mesActual,n));setSeleccion(null)}
 return <section className={s.agendaCard} aria-label="Calendario del Reto">
  <div className={s.cardHeading}><div><p className={s.overline}>Tu agenda</p><h3>Calendario</h3></div><button type="button" className={s.smallButton} onClick={hoyClick}>Hoy</button></div>
  {vigente.error?<p role="alert" className={s.emptyText}>No pudimos comprobar los encuentros. Se volverá a intentar.</p>:<>
   <div className={s.calendarMonth}><button type="button" aria-label="Mes anterior" onClick={()=>cambiarMes(-1)}>‹</button><strong>{nombreMes(mesActual)}</strong><button type="button" aria-label="Mes siguiente" onClick={()=>cambiarMes(1)}>›</button></div>
   <div className={s.calendarGrid}>{diasSemana.map((d,i)=><span className={s.weekday} key={i}>{d}</span>)}{days.map((d,i)=>d.dia===0?<span key={'vacio-'+i} aria-hidden="true"/>:<button type="button" key={d.fecha} aria-pressed={diaActivo===d.fecha} aria-current={d.fecha===hoy?'date':undefined} aria-label={fechaCorta(d.fecha)+(diasEventos.has(d.fecha)?', con encuentro':'')} className={`${s.calendarDay} ${diaActivo===d.fecha?s.calendarSelected:''} ${d.fecha===hoy?s.calendarToday:''}`} onClick={()=>setSeleccion(d.fecha)}>{d.dia}{diasEventos.has(d.fecha)&&<span aria-hidden="true" className={s.eventDot}/>}</button>)}</div>
   <div className={s.calendarLegend}><span><i aria-hidden="true"/>Encuentro</span><span>Hora Argentina</span></div>
   <div className={s.calendarEvents}><h4>{etiqueta}</h4>{mostrar.length?<ul>{mostrar.map(h=>{const d=fechaArgentinaReto(Date.parse(h.fecha)),link=seguro(h);return <li key={h.id}><span className={s.eventDate}>{d===hoy?'HOY':fechaCorta(d)} · {horaEvento(h.fecha)} hs</span><strong>{h.titulo}</strong>{link&&<a href={link} target="_blank" rel="noopener noreferrer">{h.accion} ↗</a>}</li>})}</ul>:<p className={s.emptyText}>{seleccion!==null?'No hay encuentros ese día.':'Todavía no hay próximos encuentros publicados para el Reto.'}</p>}</div>
  </>}
 </section>
}
