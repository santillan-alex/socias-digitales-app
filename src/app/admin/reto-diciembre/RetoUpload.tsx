'use client'
import {useRef,useState} from 'react'
import {validarVideo} from '@/lib/class-management'

export type VideoRetoConfirmado={ok:true;claseId:string;titulo:string;activo:boolean;tieneVideo:true}
type Destino={claseId:string;titulo:string;reemplazo:boolean}
type Seleccion={file:File;destino:Destino}
type Sesion={token:string;partSize:number;sent:number;finalizando:boolean}
type Etapa='cargando'|'verificando'|'cancelando'|null
async function api(body:Record<string,unknown>){
 const res=await fetch('/api/admin/reto-diciembre/video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'})
 const data:unknown=await res.json()
 if(!res.ok)throw new Error(data&&typeof data==='object'&&'error' in data&&typeof data.error==='string'?data.error:'No se confirmó la carga.')
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('No pudimos confirmar la respuesta del servidor.')
 return data as Record<string,unknown>
}
function videoConfirmado(data:Record<string,unknown>,destino:Destino):data is VideoRetoConfirmado{
 return data.ok===true&&data.claseId===destino.claseId&&data.titulo===destino.titulo&&typeof data.activo==='boolean'&&data.tieneVideo===true
}
export default function RetoUpload({claseId,titulo,activo,tieneVideo,disabled=false,onBloqueo,onUploaded}:{claseId:string;titulo:string;activo:boolean;tieneVideo:boolean;disabled?:boolean;onBloqueo:(bloqueado:boolean)=>void;onUploaded:(video:VideoRetoConfirmado)=>void}){
 const requiereReemplazo=tieneVideo||activo
 const [abierto,setAbierto]=useState(false),[seleccion,setSeleccion]=useState<Seleccion|null>(null),[confirmada,setConfirmada]=useState(false)
 const [etapa,setEtapa]=useState<Etapa>(null),[error,setError]=useState(''),[progress,setProgress]=useState(0),[notice,setNotice]=useState('')
 const [inputRevision,setInputRevision]=useState(0),[sesionUI,setSesionUI]=useState<'partes'|'verificacion'|null>(null)
 const ref=useRef<Sesion|null>(null),lock=useRef(false)
 const busy=etapa!==null,mostrando=abierto||!!seleccion||!requiereReemplazo
 const coincide=!!seleccion&&seleccion.destino.claseId===claseId&&seleccion.destino.titulo===titulo&&seleccion.destino.reemplazo===requiereReemplazo
 const necesitaConfirmar=!!seleccion?.destino.reemplazo&&!sesionUI
 const puedeCargar=!!seleccion&&coincide&&!busy&&!disabled&&(!necesitaConfirmar||confirmada)
 const cerrar=()=>{setAbierto(false);setSeleccion(null);setConfirmada(false);setProgress(0);setInputRevision(n=>n+1)}
 function elegir(f:File|undefined){
  if(lock.current||ref.current||disabled)return
  setNotice('');setError('');setProgress(0);setConfirmada(false)
  if(!f){setSeleccion(null);return}
  if(!validarVideo(f.name,f.size)){setSeleccion(null);setError('Elegí un MP4 válido, de hasta 8 GB.');return}
  setSeleccion({file:f,destino:{claseId,titulo,reemplazo:requiereReemplazo}})
 }
 async function upload(){
  if(!seleccion||!puedeCargar||lock.current)return
  const {file,destino}=seleccion
  lock.current=true;onBloqueo(true);setEtapa('cargando');setError('');setNotice('')
  try{
   if(!ref.current){
    const data=await api({action:'iniciar',claseId:destino.claseId,nombre:file.name,bytes:file.size,tituloConfirmado:destino.titulo,confirmarReemplazo:destino.reemplazo&&confirmada})
    if(typeof data.token!=='string'||!data.token||typeof data.partSize!=='number'||!Number.isSafeInteger(data.partSize)||data.partSize<=0)throw new Error('No pudimos confirmar el inicio. Revisá la ficha antes de reintentar.')
    ref.current={token:data.token,partSize:data.partSize,sent:0,finalizando:false};setSesionUI('partes')
   }
   const current=ref.current,total=Math.ceil(file.size/current.partSize)
   for(let n=current.sent+1;n<=total;n++){
    const data=await api({action:'parte',token:current.token,numero:n})
    if(typeof data.url!=='string'||!data.url)throw new Error('No se confirmó una parte de la carga.')
    const response=await fetch(data.url,{method:'PUT',body:file.slice((n-1)*current.partSize,n*current.partSize)})
    if(!response.ok)throw new Error('Una parte no se cargó. Reintentá con el mismo archivo.')
    current.sent=n;setProgress(Math.min(99,Math.round(n/total*100)))
   }
   current.finalizando=true;setSesionUI('verificacion');setEtapa('verificando')
   const data=await api({action:'finalizar',token:current.token})
   if(!videoConfirmado(data,destino))throw new Error('No pudimos confirmar el resultado exacto de esta clase. Reintentá la verificación antes de cambiarla.')
   ref.current=null;setSesionUI(null);cerrar()
   setNotice(data.activo?`Servidor confirmó el video guardado y publicado en «${data.titulo}».`:`Video guardado en «${data.titulo}». Está en borrador: revisalo y después publicalo.`)
   onUploaded(data)
  }catch(cause){
   setError(cause instanceof Error?cause.message:'No pudimos confirmar la carga.')
  }finally{lock.current=false;setEtapa(null);onBloqueo(Boolean(ref.current))}
 }
 async function cancelar(){
  if(lock.current||ref.current?.finalizando)return
  setError('')
  if(!ref.current){cerrar();setNotice('');onBloqueo(false);return}
  lock.current=true;setEtapa('cancelando');onBloqueo(true)
  try{
   const data=await api({action:'cancelar',token:ref.current.token})
   if(data.ok!==true)throw new Error('No se confirmó la cancelación.')
   ref.current=null;setSesionUI(null);cerrar();setNotice('Carga cancelada. No se cambió el video de esta clase.')
  }catch(cause){setError(cause instanceof Error?cause.message:'No se confirmó la cancelación.')}finally{lock.current=false;setEtapa(null);onBloqueo(Boolean(ref.current))}
 }
 return <div className="mt-4 min-w-0 border-t border-[#E7DDD5] pt-4">
  <p className="text-xs font-semibold uppercase tracking-wide text-[#294A38]">{tieneVideo?'Video privado guardado':activo?'Publicación · video por comprobar':'Falta cargar el video'}</p>
  {!mostrando&&<div className="mt-3"><button type="button" disabled={busy||disabled} onClick={()=>{setAbierto(true);setNotice('');setError('')}} className="min-h-11 rounded-full border border-[#7C1D2A] bg-[#FFFDFA] px-4 text-sm font-semibold text-[#7C1D2A] disabled:opacity-60">Reemplazar este video</button><p className="mt-2 text-xs leading-5 text-[#655B56]">Si es otra clase, creá una ficha nueva arriba.</p></div>}
  {mostrando&&<div className="mt-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-4">
   <p className="text-xs font-semibold uppercase tracking-wide text-[#655B56]">Destino del archivo</p><strong className="mt-1 block break-words text-base text-[#294A38]">{titulo}</strong>
   {requiereReemplazo?<p className="mt-2 text-sm leading-5 text-[#7C1D2A]">{activo?'Este video está publicado.':'Esta clase ya tiene un video.'} Si lo reemplazás, la tarjeta volverá a borrador al finalizar la carga. Para otra clase, creá una ficha nueva.</p>:<p className="mt-2 text-sm text-[#655B56]">Cargá el MP4 privado de esta clase (máximo 8 GB).</p>}
   <label className="mt-3 block text-sm font-medium">Elegir MP4 para «{titulo}»<input key={inputRevision} type="file" accept="video/mp4,.mp4" disabled={busy||Boolean(sesionUI)||disabled} className="mt-2 block w-full min-w-0 text-base file:min-h-11" onChange={e=>elegir(e.target.files?.[0])}/></label>
   {seleccion&&<p className="mt-3 break-all rounded-lg bg-[#F5F0EA] p-3 text-sm"><span className="block text-xs text-[#655B56]">Archivo seleccionado</span><strong>{seleccion.file.name}</strong></p>}
   {seleccion&&!coincide&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">La ficha cambió desde que elegiste el archivo. {sesionUI?'Actualizá la página para comprobar el estado antes de volver a cargar.':'Cancelá y elegí el archivo nuevamente en la tarjeta correcta.'}</p>}
   {seleccion&&seleccion.destino.reemplazo&&!sesionUI&&<label className="mt-3 flex min-h-11 items-start gap-3 rounded-xl border border-[#D8A7B7] bg-[#FBE9EF] p-3 text-sm leading-5 text-[#7C1D2A]"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#7C1D2A]" disabled={busy||disabled||!coincide} checked={confirmada} onChange={e=>setConfirmada(e.target.checked)}/><span>Confirmo que quiero reemplazar el video de <strong className="break-words">«{seleccion.destino.titulo}»</strong> por <strong className="break-all">{seleccion.file.name}</strong>. Entiendo que quedará en borrador.</span></label>}
   {(busy||sesionUI)&&<div className="mt-3"><p role="status" className="text-sm font-semibold text-[#294A38]">{etapa==='verificando'?'Verificando y guardando…':etapa==='cancelando'?'Cancelando…':busy?`Cargando… ${progress}%`:sesionUI==='verificacion'?'Guardado por confirmar · reintentá la verificación.':`Carga interrumpida · ${progress}%`}</p><progress aria-label={`Carga de ${titulo}`} value={progress} max={100} className="mt-2 h-2 w-full accent-[#294A38]"/></div>}
   {error&&<p role="alert" className="mt-3 rounded-lg bg-[#FBE9EF] p-3 text-sm leading-5 text-[#7C1D2A]">{error}</p>}
   <div className="mt-3 flex flex-wrap gap-3">
    <button type="button" disabled={!puedeCargar} onClick={upload} className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${seleccion?.destino.reemplazo?'bg-[#7C1D2A]':'bg-[#294A38]'}`}>{sesionUI==='verificacion'?'Comprobar guardado':sesionUI?'Reintentar carga':requiereReemplazo?'Confirmar reemplazo y cargar':'Cargar video de esta clase'}</button>
    {(abierto||seleccion)&&sesionUI!=='verificacion'&&<button type="button" disabled={busy} onClick={cancelar} className="min-h-11 text-sm font-semibold text-[#655B56] underline">Cancelar</button>}
   </div>
  </div>}
  {notice&&<p role="status" className="mt-3 rounded-lg bg-[#EBF1E8] p-3 text-sm leading-5 font-medium text-[#294A38]">{notice}</p>}
 </div>
}
