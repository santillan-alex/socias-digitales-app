'use client'

import {useEffect,useRef,useState} from 'react'
import {isModuleAccessMatrix,MODULE_ACCESS_AUDIENCES,MODULE_ACCESS_LABELS,type ModuleAccessAudience,type ModuleAccessMatrix,type ModuleAccessRow} from '@/lib/admin-module-access'

const endpoint='/api/admin/modulos-accesos'
const btn='inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
const primary=btn+' bg-[#294A38] text-white'
const secondary=btn+' border border-[#E7DDD5] bg-[#FFFDFA] text-[#294A38]'
type Draft={moduleId:string;audience:ModuleAccessAudience;enabled:boolean;before:boolean}
type Status='cargando'|'lista'|'error'
const statusLabel:Record<ModuleAccessRow['estado'],string>={configurable:'Configurable',solo_lectura:'Regla actual · Solo lectura',pendiente:'Pendiente de integración'}
function valor(matriz:ModuleAccessMatrix,seleccion:Draft){
 return matriz.modules.find(m=>m.id===seleccion.moduleId)?.audiences[seleccion.audience]
}
async function pedir(init:RequestInit,signal?:AbortSignal){
 const controller=new AbortController(),abortar=()=>controller.abort()
 if(signal?.aborted)abortar()
 signal?.addEventListener('abort',abortar,{once:true})
 const limite=setTimeout(abortar,20_000)
 try{
  const res=await fetch(endpoint,{...init,cache:'no-store',signal:controller.signal})
  const body:unknown=res.status===409?null:await res.json()
  return {res,body}
 }finally{clearTimeout(limite);signal?.removeEventListener('abort',abortar)}
}
async function leer(signal?:AbortSignal):Promise<ModuleAccessMatrix>{
 const {res,body}=await pedir({},signal)
 if(!res.ok||!isModuleAccessMatrix(body))throw new Error('read_failed')
 return body
}
export default function GestionModulos(){
 const [matriz,setMatriz]=useState<ModuleAccessMatrix|null>(null)
 const [estado,setEstado]=useState<Status>('cargando')
 const [borrador,setBorrador]=useState<Draft|null>(null)
 const [guardando,setGuardando]=useState(false)
 const [aviso,setAviso]=useState('')
 const [error,setError]=useState('')
 const lock=useRef(false)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>{
  const controller=new AbortController();request.current=controller
  void leer(controller.signal).then(data=>{
   if(!controller.signal.aborted){setMatriz(data);setEstado('lista')}
  }).catch(()=>{
   if(!controller.signal.aborted){setEstado('error');setError('No pudimos comprobar los permisos. Volvé a cargar antes de hacer cambios.')}
  })
  return()=>{controller.abort();request.current?.abort()}
 },[])
 async function actualizar(){
  if(lock.current)return;lock.current=true
  const controller=new AbortController();request.current?.abort();request.current=controller
  setEstado('cargando');setError('');setAviso('')
  try{
   const data=await leer(controller.signal)
   if(controller.signal.aborted)return
   setMatriz(data);setEstado('lista')
   if(borrador){
    const fila=data.modules.find(m=>m.id===borrador.moduleId)
    if(!fila?.editableAudiences.includes(borrador.audience)){
     setBorrador(null);setAviso('Este permiso ya no se puede editar. Se muestra el estado actual.')
    }else if(valor(data,borrador)===borrador.enabled){
     setBorrador(null);setAviso('La lectura actual coincide con el valor seleccionado.')
    }else if(valor(data,borrador)!==borrador.before){
     setBorrador(null);setAviso('El permiso cambió. Revisá el estado actual antes de editar.')
    }
   }
  }catch{
   if(!controller.signal.aborted){setEstado('error');setError('No pudimos comprobar los permisos. Conservamos el cambio sin confirmar.')}
  }finally{lock.current=false}
 }
 function cambiar(modulo:ModuleAccessRow,audience:ModuleAccessAudience,enabled:boolean){
  const before=modulo.audiences[audience]
  if(lock.current||guardando||estado!=='lista'||!modulo.editableAudiences.includes(audience)||typeof before!=='boolean')return
  if(borrador&&(borrador.moduleId!==modulo.id||borrador.audience!==audience))return
  setError('');setAviso('')
  setBorrador(enabled===before?null:{moduleId:modulo.id,audience,enabled,before})
 }
 function descartar(){
  if(lock.current||estado!=='lista')return
  setBorrador(null);setAviso('');setError('')
 }
 async function guardar(){
  if(lock.current||estado!=='lista'||!matriz||!borrador)return
  const seleccionado=borrador,version=matriz.version
  const row=matriz.modules.find(m=>m.id===seleccionado.moduleId)
  if(!row?.editableAudiences.includes(seleccionado.audience)||valor(matriz,seleccionado)!==seleccionado.before)return
  lock.current=true;setGuardando(true);setError('');setAviso('')
  const controller=new AbortController();request.current?.abort();request.current=controller
  try{
   const {res,body:data}=await pedir({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,moduleId:seleccionado.moduleId,audience:seleccionado.audience,enabled:seleccionado.enabled})},controller.signal)
   if(res.status===409){
    setEstado('error');setError('Los permisos cambiaron. Actualizá para comprobar el valor antes de reintentar.');return
   }
   if(!res.ok||!isModuleAccessMatrix(data)||data.version<=version||valor(data,seleccionado)!==seleccionado.enabled)throw new Error('write_unverified')
   const actual=await leer(controller.signal)
   if(controller.signal.aborted)return
   if(actual.version<data.version||valor(actual,seleccionado)!==seleccionado.enabled)throw new Error('readback_unverified')
   setMatriz(actual);setBorrador(null);setEstado('lista');setAviso('Cambio guardado y confirmado.')
  }catch{
   if(!controller.signal.aborted){setEstado('error');setError('No pudimos confirmar el guardado. Actualizá para verificar el estado antes de reintentar.')}
  }finally{lock.current=false;setGuardando(false)}
 }
 return <main className="mx-auto min-w-0 max-w-6xl px-5 py-7 text-[#211C19] sm:px-8 sm:py-9">
  <div className="flex flex-wrap items-end justify-between gap-4">
   <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#294A38]">Alumnas y accesos</p><h1 className="mt-2 font-serif text-4xl">Gestión de módulos</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#655B56]">Elegí qué espacios se habilitan para cada acceso. Las alumnas pueden tener más de un acceso; esta configuración no cambia su plan, sus permisos individuales ni su estado de cuenta.</p></div>
   <button type="button" className={secondary} disabled={guardando||estado==='cargando'} onClick={()=>void actualizar()}>{estado==='cargando'?'Comprobando…':'Actualizar'}</button>
  </div>
  {estado==='cargando'&&!matriz&&<p role="status" className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm">Comprobando la configuración de los módulos…</p>}
  {error&&<section role="alert" className="mt-5 rounded-2xl border border-[#EC9BB6] bg-[#F4CAD8] p-4 text-sm leading-6 text-[#211C19]"><p>{error}</p><button type="button" className={secondary+' mt-3'} disabled={guardando||estado==='cargando'} onClick={()=>void actualizar()}>Reintentar lectura</button></section>}
  {aviso&&<p role="status" className="mt-5 rounded-xl bg-[#FAF7F3] p-4 text-sm font-medium text-[#294A38]">{aviso}</p>}
  {matriz&&<section aria-label="Permisos por módulo" className="mt-6">
   <div className="mb-4 rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-4 text-sm leading-6 text-[#655B56]"><strong className="text-[#294A38]">Habilitar a:</strong> las casillas editables se guardan de a un acceso. Las casillas fijas muestran la regla actual y no cambian permisos. Las funciones pendientes no pueden habilitarse desde acá. Si un acceso depende de permisos individuales o todavía no está comprobado, lo señalamos sin asumir que está deshabilitado.{estado!=='lista'&&<span className="mt-2 block font-semibold">Mostramos la última lectura, todavía sin confirmar.</span>}</div>
   <ul className="space-y-3">
   {matriz.modules.map(modulo=><li key={modulo.id} className="min-w-0 rounded-[22px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="min-w-0 break-words text-lg font-semibold">{modulo.label}</h2><span className={`rounded-full border px-3 py-1 text-xs font-medium ${modulo.estado==='configurable'?'border-[#294A38] text-[#294A38]':'border-[#E7DDD5] text-[#655B56]'}`}>{statusLabel[modulo.estado]}</span></div>
    {modulo.id==='calendar'&&<p className="mt-3 text-sm leading-6 text-[#655B56]">Calendario muestra únicamente eventos publicados y asignados al tipo de socia por Flor. Marcar una casilla no agrega eventos ni entrega acceso a otras clases.</p>}
    <fieldset className="mt-4 min-w-0"><legend className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Habilitar a:</legend>
    <div className="mt-2 grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
    {MODULE_ACCESS_AUDIENCES.map(audience=>{
      const actual=modulo.audiences[audience],editable=modulo.estado==='configurable'&&modulo.editableAudiences.includes(audience)&&typeof actual==='boolean'
      const seleccionado=borrador?.moduleId===modulo.id&&borrador?.audience===audience
      const disabled=!editable||guardando||estado!=='lista'||Boolean(borrador&&!seleccionado)
      const checked=seleccionado?borrador.enabled:actual===true
      return <div key={audience} className={`min-w-0 rounded-xl border px-3 py-2 ${seleccionado?'border-[#294A38] bg-[#FAF7F3]':'border-[#E7DDD5]'}`}>
       {actual===null?<p className="min-h-11 text-sm font-medium leading-5 text-[#655B56]">{MODULE_ACCESS_LABELS[audience]}<span className="mt-1 block text-xs font-normal">Según permiso individual o sin comprobar</span></p>:<label className="flex min-h-11 min-w-0 items-center gap-2 text-sm font-medium leading-5">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]" checked={checked} disabled={disabled} aria-label={`${modulo.label}: ${MODULE_ACCESS_LABELS[audience]}`} onChange={e=>cambiar(modulo,audience,e.target.checked)}/>
        <span className="min-w-0 break-words">{MODULE_ACCESS_LABELS[audience]}<span className="mt-1 block text-xs font-normal text-[#655B56]">{seleccionado?'Sin guardar':editable?(actual?'Habilitado':'Sin habilitar'):actual?'Habilitado · Fijo':'No habilitado · Fijo'}</span></span>
       </label>}
      </div>
    })}
    </div>
    </fieldset>
    {borrador?.moduleId===modulo.id&&<div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#E7DDD5] pt-4"><p className="min-w-0 grow text-sm leading-6">Cambio sin guardar: <strong>{MODULE_ACCESS_LABELS[borrador.audience]}</strong>. Guardalo o descartalo antes de cambiar otro acceso.</p><button type="button" onClick={()=>void guardar()} disabled={guardando||estado!=='lista'} className={primary}>{guardando?'Verificando…':'Guardar cambio'}</button><button type="button" onClick={descartar} disabled={guardando||estado!=='lista'} className={secondary}>Descartar</button></div>}
   </li>)}
   </ul>
  </section>}
 </main>
}
