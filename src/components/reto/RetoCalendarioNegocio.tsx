'use client'
import {useEffect,useId,useRef,useState} from 'react'
import {fechaArgentinaReto,leerHitosNegocioRetoUI,type HitoCalendarioReto} from '@/lib/reto-negocio-dashboard-ui'
import {confirmarAgendaPersonalUI,fechaRetoEditable,leerAgendaPersonalUI,moverDiaAgendaPersonal,moverMesAgendaPersonal,normalizarCamposAgendaPersonal,nuevoIdAgendaPersonal,ordenAgendaPersonal,rangoAgendaPersonal,tiposAgendaPersonal,type AccionAgendaPersonal,type CamposAgendaPersonal,type ItemAgendaPersonal,type TipoAgendaPersonal,type VistaAgendaPersonal} from '@/lib/reto-agenda-personal-ui'
import s from './RetoAgendaPersonal.module.css'
export type AgendaNegocioReto={hitos:HitoCalendarioReto[];error:boolean;desde:number;habilitada?:boolean}
const API='/api/reto-diciembre/agenda'
const diasSemana=['L','M','X','J','V','S','D']
const fechaCorta=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(fecha+'T12:00:00Z'))
const fechaLarga=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(fecha+'T12:00:00Z'))
const tituloMes=(dia:string)=>new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(dia+'T12:00:00Z'))
const horaEvento=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Argentina/Cordoba'}).format(new Date(fecha))
const claseSegura=(h:HitoCalendarioReto)=>{if(!h.enlace)return null;try{const u=new URL(h.enlace);return u.protocol==='https:'&&!u.username&&!u.password?h.enlace:null}catch{return null}}
type Editor={id:string|null;revision:number|null;campos:CamposAgendaPersonal}
type Intento={accion:AccionAgendaPersonal;previo:ItemAgendaPersonal|null}
const nuevoEditor=(fecha:string,tipo:TipoAgendaPersonal='tarea'):Editor=>({id:null,revision:null,campos:{tipo,fecha,titulo:'',detalle:null,hora:null}})
function Icon({tipo}:{tipo:'calendar'|'plus'|'check'|'note'|'event'|'arrow'|'refresh'|'close'}){
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{tipo==='calendar'?<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18"/></>:tipo==='plus'?<path d="M12 5v14M5 12h14"/>:tipo==='check'?<path d="m5 12 4 4L19 6"/>:tipo==='note'?<><path d="M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5"/></>:tipo==='event'?<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>:tipo==='refresh'?<><path d="M19 8a8 8 0 1 0 1 7M19 3v5h-5"/></>:tipo==='close'?<path d="m6 6 12 12M18 6 6 18"/>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
}
function modalNombre(tipo:TipoAgendaPersonal){return tipo==='tarea'?'Nueva tarea':tipo==='nota'?'Nueva nota':'Nuevo evento'}
function useClasesOficiales(agenda:AgendaNegocioReto|undefined){
 const [actual,setActual]=useState<{base:AgendaNegocioReto;hitos:HitoCalendarioReto[];error:boolean}|null>(null)
 const habilitada=!!agenda&&agenda.habilitada!==false
 const vigente=actual?.base===agenda?actual:agenda
 useEffect(()=>{
  if(!agenda||agenda.habilitada===false)return
  const c=new AbortController();let busy=false
  async function cargar(){
   if(document.hidden||busy||c.signal.aborted)return;busy=true
   const request=new AbortController(),cancelar=()=>request.abort();c.signal.addEventListener('abort',cancelar,{once:true})
   const timer=setTimeout(()=>{request.abort();if(!c.signal.aborted)setActual({base:agenda!,hitos:[],error:true})},12000)
   try{const r=await fetch('/api/agenda?alcance=reto_diciembre',{cache:'no-store',credentials:'same-origin',signal:request.signal}),d=r.ok?leerHitosNegocioRetoUI(await r.json()):null;if(!d)throw Error();if(!c.signal.aborted&&!request.signal.aborted)setActual({base:agenda!,hitos:d,error:false})}
   catch{if(!c.signal.aborted)setActual({base:agenda!,hitos:[],error:true})}
   finally{clearTimeout(timer);c.signal.removeEventListener('abort',cancelar);busy=false}
  }
  const interval=window.setInterval(()=>void cargar(),60_000),visible=()=>{if(!document.hidden)void cargar()};document.addEventListener('visibilitychange',visible)
  return()=>{c.abort();window.clearInterval(interval);document.removeEventListener('visibilitychange',visible)}
 },[agenda])
 return {hitos:habilitada&&!vigente?.error?vigente?.hitos??[]:[],error:!!vigente?.error,habilitada}
}
function EditorAgenda({editor,ocupado,bloqueado,onChange,onGuardar,onCerrar}:{editor:Editor;ocupado:boolean;bloqueado:boolean;onChange:(v:Editor)=>void;onGuardar:()=>void;onCerrar:()=>void}){
 const uid=useId(),campos=editor.campos,valid=!!normalizarCamposAgendaPersonal(campos),disabled=ocupado||bloqueado,form=useRef<HTMLFormElement|null>(null)
 useEffect(()=>{form.current?.scrollIntoView({block:'nearest',behavior:'auto'})},[])
 const cambiar=(p:Partial<CamposAgendaPersonal>)=>onChange({...editor,campos:{...campos,...p}})
 return <form ref={form} aria-label={editor.id?'Editar elemento personal':'Agregar elemento personal'} onSubmit={e=>{e.preventDefault();if(valid&&!disabled)onGuardar()}} className={s.editor}>
  <div className={s.editorHeading}><div><p className={s.eyebrow}>Mi organización</p><h4>{editor.id?'Editar '+tiposAgendaPersonal[campos.tipo].toLowerCase():modalNombre(campos.tipo)}</h4></div><button type="button" aria-label="Cerrar editor" disabled={ocupado||bloqueado} onClick={onCerrar} className={s.iconButton}><Icon tipo="close"/></button></div>
  {!editor.id&&<fieldset disabled={disabled} className={s.kindPicker}><legend>Tipo</legend>{(['tarea','evento','nota'] as const).map(tipo=><label key={tipo} className={campos.tipo===tipo?s.kindSelected:''}><input type="radio" name={uid+'-tipo'} checked={campos.tipo===tipo} onChange={()=>cambiar({tipo})}/><span>{tiposAgendaPersonal[tipo]}</span></label>)}</fieldset>}
  <label className={s.field}>Título *<input value={campos.titulo} maxLength={120} required disabled={disabled} onChange={e=>cambiar({titulo:e.currentTarget.value})} placeholder={campos.tipo==='tarea'?'Ej. Compartir mi catálogo':campos.tipo==='nota'?'Escribí una idea':'Ej. Reunión con una clienta'}/></label>
  <div className={s.fieldRow}><label className={s.field}>Fecha *<input type="date" value={campos.fecha} min="2026-12-01" max="2026-12-31" required disabled={disabled} onChange={e=>cambiar({fecha:e.currentTarget.value})}/></label><label className={s.field}>Hora (opcional)<input type="time" value={campos.hora??''} disabled={disabled} onChange={e=>cambiar({hora:e.currentTarget.value||null})}/></label></div>
  <label className={s.field}>Detalle (opcional)<textarea value={campos.detalle??''} maxLength={1000} rows={3} disabled={disabled} onChange={e=>cambiar({detalle:e.currentTarget.value||null})} placeholder="Agregá un recordatorio"/></label>
  <div className={s.formActions}><button type="submit" className={s.primaryButton} disabled={disabled||!valid}>{ocupado?'Guardando…':'Guardar'}</button><button type="button" className={s.softButton} disabled={disabled} onClick={onCerrar}>Cancelar</button></div>
 </form>
}
function ItemPersonal({item,busy,confirmando,onEditar,onCompletar,onEliminar,onCancelar}:{item:ItemAgendaPersonal;busy:boolean;confirmando:boolean;onEditar:()=>void;onCompletar:()=>void;onEliminar:()=>void;onCancelar:()=>void}){
 return <li className={`${s.itemPersonal} ${item.completada?s.itemDone:''}`}>
  <div className={s.itemTop}>
   {item.tipo==='tarea'?<button type="button" aria-label={item.completada?'Volver a marcar '+item.titulo+' como pendiente':'Marcar '+item.titulo+' como hecha'} aria-pressed={item.completada} disabled={busy} className={`${s.taskCheck} ${item.completada?s.taskChecked:''}`} onClick={onCompletar}>{item.completada&&<Icon tipo="check"/>}</button>:<span className={s.itemIcon}><Icon tipo={item.tipo==='nota'?'note':'event'}/></span>}
   <div className={s.itemCopy}><p className={s.itemKind}>{tiposAgendaPersonal[item.tipo]} · {fechaCorta(item.fecha)}{item.hora?' · '+item.hora+' hs':''}</p><strong>{item.titulo}</strong>{item.detalle&&<p className={s.itemDetail}>{item.detalle}</p>}</div>
  </div>
  <div className={s.itemActions}>{fechaRetoEditable(item.fecha)&&<button type="button" disabled={busy} onClick={onEditar}>Editar</button>}<button type="button" disabled={busy} onClick={onEliminar}>{confirmando?'Sí, eliminar':'Eliminar'}</button>{confirmando&&<button type="button" disabled={busy} onClick={onCancelar}>Cancelar</button>}</div>
  {confirmando&&<p className={s.deleteNotice} role="alert">¿Eliminar este elemento de tu agenda?</p>}
 </li>
}
export default function RetoCalendarioNegocio({agenda}:{agenda?:AgendaNegocioReto}){
 const [ahora,setAhora]=useState(()=>agenda?.desde??Date.now()),hoy=fechaArgentinaReto(ahora)
 const [ancla,setAncla]=useState(hoy),[dia,setDia]=useState(hoy),[vista,setVista]=useState<VistaAgendaPersonal>('mes'),[foco,setFoco]=useState<'dia'|'pendientes'>('dia')
 const rango=rangoAgendaPersonal(ancla,vista),clave=rango.desde+':'+rango.hasta
 const [lectura,setLectura]=useState<{clave:string;items:ItemAgendaPersonal[]}|null>(null),[cargando,setCargando]=useState(true),[error,setError]=useState(''),[recarga,setRecarga]=useState(0)
 const [editor,setEditor]=useState<Editor|null>(null),[ocupado,setOcupado]=useState(false),[bloqueado,setBloqueado]=useState(false),[aviso,setAviso]=useState(''),[errorAccion,setErrorAccion]=useState(''),[borrar,setBorrar]=useState<string|null>(null)
 const operacion=useRef<AbortController|null>(null),incierto=useRef<Intento|null>(null),alta=useRef<{id:string;huella:string}|null>(null)
 const clases=useClasesOficiales(agenda)
 const items=lectura?.clave===clave?lectura.items:[],lista=lectura?.clave===clave&&!error&&!cargando,editable=fechaRetoEditable(dia)
 useEffect(()=>{const timer=window.setInterval(()=>setAhora(Date.now()),60_000);return()=>window.clearInterval(timer)},[])
 useEffect(()=>{
  const c=new AbortController();let desmontado=false
  const timer=setTimeout(()=>{c.abort();if(!desmontado){setLectura(null);setCargando(false);setError('La consulta demoró más de lo esperado. Volvé a intentar.')}},18000)
  void fetch(API+'?desde='+encodeURIComponent(rango.desde)+'&hasta='+encodeURIComponent(rango.hasta),{cache:'no-store',credentials:'same-origin',signal:c.signal}).then(async r=>{
   if(c.signal.aborted||desmontado)return
   const parsed=r.ok?leerAgendaPersonalUI(await r.json(),{desde:rango.desde,hasta:rango.hasta}):null
   if(!parsed)throw Object.assign(Error(),{status:r.status})
   if(c.signal.aborted||desmontado)return
   setLectura({clave,items:parsed});setCargando(false);setError('')
   const intento=incierto.current
   if(intento){
    const a=intento.accion,id=a.accion==='crear'?a.requestId:a.id,actual=parsed.find(i=>i.id===id)
    const resultado=a.accion==='eliminar'&&!actual?'eliminado':actual?confirmarAgendaPersonalUI({estado:'lista',item:actual},a,intento.previo):null
    if(resultado){setEditor(null);setBorrar(null);alta.current=null;setAviso('Actualización comprobada.')}
    else if(actual&&(a.accion==='crear'||actual.revision!==intento.previo?.revision)||a.accion!=='crear'&&!actual){setEditor(null);setBorrar(null);alta.current=null;setAviso('El elemento cambió. Revisá el estado actualizado antes de editarlo.')}
    setBloqueado(false);setErrorAccion('');incierto.current=null
   }
  }).catch(e=>{if(c.signal.aborted||desmontado)return;setLectura(null);setCargando(false);setError(e?.status===401||e?.status===403?'No pudimos comprobar tu acceso a la agenda.':'No pudimos cargar tu agenda personal. Volvé a intentar.');if(e?.status===401||e?.status===403){setEditor(null);setBorrar(null);alta.current=null;incierto.current=null;setBloqueado(false)}}).finally(()=>clearTimeout(timer))
  return()=>{desmontado=true;clearTimeout(timer);c.abort()}
 },[clave,rango.desde,rango.hasta,recarga])
 useEffect(()=>()=>{const c=operacion.current;operacion.current=null;c?.abort()},[])
 function recargar(){if(ocupado||editor&&!bloqueado)return;setCargando(true);setError('');setRecarga(n=>n+1)}
 function elegirFecha(fecha:string){
  if(ocupado||bloqueado||editor)return
  setFoco('dia');setDia(fecha);setEditor(null);setBorrar(null);alta.current=null;setAviso('');setErrorAccion('')
  if(!rango.dias.includes(fecha)||vista==='mes'&&fecha.slice(0,7)!==ancla.slice(0,7)){setAncla(fecha);setCargando(true)}
 }
 function mover(n:number){
  if(ocupado||bloqueado||editor)return
  const next=vista==='mes'?moverMesAgendaPersonal(ancla,n):moverDiaAgendaPersonal(ancla,n*7)
  setAncla(next);setDia(next);setFoco('dia');setEditor(null);setBorrar(null);alta.current=null;setCargando(true);setError('')
 }
 function cambiarVista(v:VistaAgendaPersonal){if(ocupado||bloqueado||editor||v===vista)return;setVista(v);setAncla(dia);setFoco('dia');setCargando(true);setEditor(null);setBorrar(null);alta.current=null}
 function irHoy(){if(ocupado||bloqueado||editor)return;elegirFecha(hoy)}
 function irPendientes(){
  if(ocupado||bloqueado||editor)return
  const fecha=fechaRetoEditable(dia)?dia:fechaRetoEditable(hoy)?hoy:'2026-12-01'
  const next=rangoAgendaPersonal(fecha,'mes')
  if(next.desde+':'+next.hasta!==clave)setCargando(true)
  setAncla(fecha);setDia(fecha);setVista('mes');setFoco('pendientes');setEditor(null);setBorrar(null);alta.current=null
 }
 function abrirNuevo(tipo:TipoAgendaPersonal='tarea'){if(!editable||!lista||ocupado||bloqueado||editor)return;setFoco('dia');setEditor(nuevoEditor(dia,tipo));setBorrar(null);alta.current=null;setAviso('');setErrorAccion('')}
 function editar(item:ItemAgendaPersonal){if(ocupado||bloqueado||editor||!lista||!fechaRetoEditable(item.fecha))return;setEditor({id:item.id,revision:item.revision,campos:{tipo:item.tipo,fecha:item.fecha,titulo:item.titulo,detalle:item.detalle,hora:item.hora}});setBorrar(null);alta.current=null;setAviso('')}
 async function actuar(accion:AccionAgendaPersonal,previo:ItemAgendaPersonal|null=null){
  if(operacion.current||ocupado||bloqueado||!lista)return
  const c=new AbortController();operacion.current=c;setOcupado(true);setErrorAccion('');setAviso('')
  const timer=setTimeout(()=>c.abort(),20000)
  try{
   const r=await fetch(API,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(accion),signal:c.signal})
   if(r.status===401||r.status===403){setLectura(null);setEditor(null);setBorrar(null);alta.current=null;setError('No pudimos comprobar tu acceso.');return}
   const confirmado=r.ok?confirmarAgendaPersonalUI(await r.json(),accion,previo):null
   if(!confirmado||c.signal.aborted)throw Error()
   setLectura(old=>old?.clave===clave?{...old,items:[...old.items.filter(i=>i.id!==(accion.accion==='crear'?accion.requestId:accion.id)),...(confirmado==='eliminado'||confirmado.fecha<rango.desde||confirmado.fecha>rango.hasta?[]:[confirmado])].sort(ordenAgendaPersonal)}:old)
   setEditor(null);setBorrar(null);alta.current=null;setAviso(accion.accion==='eliminar'?'Elemento eliminado.':accion.accion==='completar'?(accion.completada?'¡Tarea completada!':'Tarea pendiente.'):accion.accion==='crear'?'Agregado a tu agenda.':'Cambios guardados.')
   if(confirmado!=='eliminado'&&(accion.accion==='crear'||accion.accion==='editar')&&confirmado.fecha!==dia){setDia(confirmado.fecha);setFoco('dia');if(!rango.dias.includes(confirmado.fecha)||vista==='mes'&&confirmado.fecha.slice(0,7)!==ancla.slice(0,7)){setAncla(confirmado.fecha);setCargando(true)}}
  }catch{if(operacion.current===c){incierto.current={accion,previo};setBloqueado(true);setErrorAccion('No pudimos confirmar el cambio. Actualizá para comprobar el estado antes de reintentar.');const fecha=accion.accion==='crear'||accion.accion==='editar'?accion.fecha:previo?.fecha;if(fecha&&!rango.dias.includes(fecha)){setAncla(fecha);setDia(fecha);setFoco('dia');setCargando(true)}}}
  finally{clearTimeout(timer);if(operacion.current===c){operacion.current=null;setOcupado(false)}}
 }
 function guardar(){
  if(!editor||ocupado||bloqueado)return
  const campos=normalizarCamposAgendaPersonal(editor.campos);if(!campos)return
  if(editor.id){
   const previo=items.find(i=>i.id===editor.id&&i.revision===editor.revision);if(!previo)return
   const {fecha,titulo,detalle,hora}=campos;void actuar({accion:'editar',id:previo.id,revision:previo.revision,fecha,titulo,detalle,hora},previo)
  }else{
   const huella=JSON.stringify(campos)
   try{if(!alta.current||alta.current.huella!==huella)alta.current={id:nuevoIdAgendaPersonal(),huella}}catch{setErrorAccion('No pudimos preparar el elemento. Volvé a intentar.');return}
   void actuar({accion:'crear',requestId:alta.current.id,...campos})
  }
 }
 const hitos=clases.hitos.filter(h=>Number.isFinite(Date.parse(h.fecha))),clasesPorDia=new Set(hitos.map(h=>fechaArgentinaReto(Date.parse(h.fecha))))
 const itemsPorDia=new Map<string,ItemAgendaPersonal[]>()
 for(const item of items){const prev=itemsPorDia.get(item.fecha)??[];prev.push(item);itemsPorDia.set(item.fecha,prev)}
 const pendientes=items.filter(i=>i.tipo==='tarea'&&!i.completada),itemsMostrar=foco==='pendientes'?pendientes:itemsPorDia.get(dia)??[]
 const clasesDelDia=hitos.filter(h=>fechaArgentinaReto(Date.parse(h.fecha))===dia).sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha))
 const proximos=hitos.filter(h=>Date.parse(h.fecha)>=ahora).sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha)).slice(0,3),clasesMostrar=clasesDelDia.length?clasesDelDia:dia===hoy?proximos:[]
 const controlsBlocked=ocupado||bloqueado,navBlocked=controlsBlocked||!!editor
 return <section id="reto-agenda-personal" className={s.agenda} aria-labelledby="reto-agenda-titulo">
  <header className={s.header}><div><p className={s.eyebrow}>Tu organización diaria</p><h3 id="reto-agenda-titulo">Mi agenda</h3><p>Clases de Flor y tus propios recordatorios, en un solo lugar.</p></div><div className={s.headerTools}><button type="button" onClick={recargar} disabled={ocupado||cargando||!!editor&&!bloqueado} aria-label="Actualizar agenda personal" className={s.iconButton}><Icon tipo="refresh"/></button><button type="button" disabled={navBlocked} onClick={irHoy} className={s.softButton}>Hoy</button><button type="button" disabled={navBlocked} onClick={irPendientes} aria-pressed={foco==='pendientes'} className={s.pendingButton}>Pendientes{lista&&pendientes.length>0&&<span>{pendientes.length}</span>}</button></div></header>
  <div className={s.layout}>
   <div className={s.calendar}>
    <div className={s.calendarToolbar}><div className={s.segment} aria-label="Vista del calendario"><button type="button" disabled={navBlocked} aria-pressed={vista==='mes'} onClick={()=>cambiarVista('mes')}>Mes</button><button type="button" disabled={navBlocked} aria-pressed={vista==='semana'} onClick={()=>cambiarVista('semana')}>Semana</button></div><div className={s.monthNav}><button type="button" disabled={navBlocked} aria-label={vista==='mes'?'Mes anterior':'Semana anterior'} onClick={()=>mover(-1)}>‹</button><strong>{vista==='mes'?tituloMes(ancla):fechaCorta(rango.desde)+' – '+fechaCorta(rango.hasta)}</strong><button type="button" disabled={navBlocked} aria-label={vista==='mes'?'Mes siguiente':'Semana siguiente'} onClick={()=>mover(1)}>›</button></div></div>
    <div className={`${s.calendarGrid} ${vista==='semana'?s.calendarWeek:''}`}>{diasSemana.map((d,i)=><span className={s.weekday} key={'weekday-'+i}>{d}</span>)}{rango.dias.map(fecha=>{const own=itemsPorDia.get(fecha)??[],classEvent=clasesPorDia.has(fecha),tarea=own.some(i=>i.tipo==='tarea'&&!i.completada),personal=own.some(i=>i.tipo!=='tarea'),out=vista==='mes'&&fecha.slice(0,7)!==ancla.slice(0,7);return <button type="button" key={fecha} disabled={navBlocked} aria-current={fecha===hoy?'date':undefined} aria-pressed={foco==='dia'&&dia===fecha} aria-label={fechaCorta(fecha)+(classEvent?', con encuentro':'')+(tarea?', tarea pendiente':'')+(personal?', recordatorio personal':'')} className={`${s.day} ${out?s.outside:''} ${fecha===hoy?s.today:''} ${foco==='dia'&&dia===fecha?s.selected:''}`} onClick={()=>elegirFecha(fecha)}><span>{Number(fecha.slice(-2))}</span><span className={s.dots} aria-hidden="true">{classEvent&&<i className={s.classDot}/>} {personal&&<i className={s.personalDot}/>} {tarea&&<i className={s.taskDot}/>}</span></button>})}</div>
    <div className={s.legend}><span><i className={s.classDot}/>Clases</span><span><i className={s.personalDot}/>Notas y eventos</span><span><i className={s.taskDot}/>Tareas pendientes</span><span>Hora Argentina</span></div>
   </div>
   <div className={s.dayPanel}>
    <div className={s.dayHeader}><div><p className={s.eyebrow}>{foco==='pendientes'?'Tu checklist':dia===hoy?'Hoy':'Tu día'}</p><h4>{foco==='pendientes'?'Tareas pendientes':dia===hoy?'Hoy':fechaLarga(dia)}</h4>{dia===hoy&&foco==='dia'&&<span>{fechaLarga(dia)}</span>}</div>{foco==='dia'&&editable&&<button type="button" disabled={navBlocked||!lista||cargando} className={s.primaryButton} onClick={()=>abrirNuevo()}><Icon tipo="plus"/>Agregar</button>}</div>
    {foco==='dia'&&<section className={s.classes} aria-label="Clases y encuentros oficiales"><h5><span className={s.classDot}/> {clasesDelDia.length?'Clases de Flor':dia===hoy&&clasesMostrar.length?'Próximos encuentros':'Clases de Flor'}</h5>{clases.error||!clases.habilitada?<p className={s.muted}>Clases de Flor por ahora no disponibles.</p>:clasesMostrar.length?<ul>{clasesMostrar.map(h=>{const link=claseSegura(h),fecha=fechaArgentinaReto(Date.parse(h.fecha));return <li key={h.id}><span className={s.classDate}>{fecha===hoy?'HOY':fechaCorta(fecha)} · {horaEvento(h.fecha)} hs</span><strong>{h.titulo}</strong>{link&&<a href={link} target="_blank" rel="noopener noreferrer">{h.accion} ↗</a>}</li>})}</ul>:<p className={s.muted}>{dia===hoy?'Todavía no hay próximos encuentros publicados para el Reto.':'No hay encuentros publicados para este día.'}</p>}</section>}
    <section id="reto-tareas-personales" className={s.personal} aria-label="Tus elementos personales"><div className={s.personalHead}><h5>{foco==='pendientes'?'Checklist de diciembre':'Mi lista personal'}</h5>{foco==='dia'&&lista&&<span>{itemsMostrar.length} {itemsMostrar.length===1?'elemento':'elementos'}</span>}</div>
     {cargando?<p role="status" className={s.muted}>Comprobando tu agenda personal…</p>:error?<div role="alert" className={s.error}><p>{error}</p><button type="button" onClick={recargar} className={s.softButton}>Reintentar</button></div>:lista&&itemsMostrar.length?<ul className={s.itemList}>{itemsMostrar.map(item=><ItemPersonal key={item.id} item={item} busy={navBlocked} confirmando={borrar===item.id} onEditar={()=>editar(item)} onCompletar={()=>void actuar({accion:'completar',id:item.id,revision:item.revision,completada:!item.completada},item)} onEliminar={()=>{if(controlsBlocked)return;if(borrar===item.id)void actuar({accion:'eliminar',id:item.id,revision:item.revision},item);else{setBorrar(item.id);setEditor(null)}}} onCancelar={()=>setBorrar(null)}/>)}</ul>:lista?<div className={s.empty}><span><Icon tipo={foco==='pendientes'?'check':'calendar'}/></span><p>{foco==='pendientes'?'No tenés tareas pendientes en diciembre.':'Todavía no agregaste nada para este día.'}</p>{foco==='dia'&&editable&&<button type="button" disabled={navBlocked} onClick={()=>abrirNuevo()} className={s.textButton}>Agregar una tarea o recordatorio →</button>}</div>:null}
     {foco==='dia'&&!editable&&<p className={s.closed}>La agenda personal permite agregar y editar fechas del Reto Diciembre. Podés consultar otros días.</p>}
    </section>
   </div>
  </div>
  {errorAccion&&<div role="alert" className={s.error}><p>{errorAccion}</p>{bloqueado&&<button className={s.softButton} disabled={ocupado||cargando} type="button" onClick={recargar}>Actualizar y comprobar</button>}</div>}
  {aviso&&<p role="status" className={s.success}>{aviso}</p>}
  {editor&&<EditorAgenda editor={editor} ocupado={ocupado} bloqueado={bloqueado||cargando} onChange={setEditor} onGuardar={guardar} onCerrar={()=>{if(!ocupado&&!bloqueado){setEditor(null);alta.current=null}}}/>}
 </section>
}
