'use client'
import {useRef,useState} from 'react'
import {validarVideo} from '@/lib/class-management'
async function api(body:Record<string,unknown>){
 const res=await fetch('/api/admin/reto-diciembre/video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json();if(!res.ok)throw new Error(data.error||'No se confirmó la carga.');return data
}
export default function RetoUpload({claseId,tieneVideo,onUploaded}:{claseId:string;tieneVideo:boolean;onUploaded:()=>void}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(0),[notice,setNotice]=useState('')
 const ref=useRef<{token:string;partSize:number;sent:number}|null>(null),lock=useRef(false)
 async function upload(){
  if(!file||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('')
  try{
   if(!ref.current){const data=await api({action:'iniciar',claseId,nombre:file.name,bytes:file.size});ref.current={token:data.token,partSize:data.partSize,sent:0}}
   const current=ref.current,total=Math.ceil(file.size/current.partSize)
   for(let n=current.sent+1;n<=total;n++){
    const data=await api({action:'parte',token:current.token,numero:n})
    const response=await fetch(data.url,{method:'PUT',body:file.slice((n-1)*current.partSize,n*current.partSize)})
    if(!response.ok)throw new Error('Una parte no se cargó. Reintentá con el mismo archivo.')
    current.sent=n;setProgress(Math.round(n/total*100))
   }
   await api({action:'finalizar',token:current.token});ref.current=null;setFile(null);setNotice('Video privado guardado. Quedó como borrador: publicalo cuando esté listo.');onUploaded()
  }catch(cause){setError(cause instanceof Error?cause.message:'No pudimos confirmar la carga.')}finally{lock.current=false;setBusy(false)}
 }
 async function cancelar(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('')
  try{if(ref.current)await api({action:'cancelar',token:ref.current.token});ref.current=null;setFile(null);setProgress(0)}
  catch(cause){setError(cause instanceof Error?cause.message:'No se confirmó la cancelación.')}finally{lock.current=false;setBusy(false)}
 }
 return <div className="mt-4 border-t border-[#E7DDD5] pt-4"><p className="text-sm text-[#655B56]">{tieneVideo?'Tiene un video privado. Al reemplazarlo, vuelve a borrador.':'Cargá un video MP4 privado (máximo 8 GB).'}</p>
 <label className="mt-3 block text-sm">Archivo MP4<input type="file" accept="video/mp4,.mp4" disabled={busy||Boolean(ref.current)} className="mt-2 block w-full min-w-0 text-base file:min-h-11" onChange={e=>{const f=e.target.files?.[0];setNotice('');setProgress(0);if(f&&validarVideo(f.name,f.size)){setFile(f);setError('')}else{setFile(null);setError('Elegí un MP4 válido.')}}}/></label>
 {busy&&<p role="status" className="mt-2 text-sm">Cargando… {progress}%</p>}{error&&<p role="alert" className="mt-2 text-sm text-[#7C1D2A]">{error}</p>}{notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
 <div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={!file||busy} onClick={upload} className="min-h-11 rounded-full bg-[#294A38] px-4 text-sm font-semibold text-white disabled:opacity-60">{ref.current?'Reintentar carga':'Cargar video'}</button>{file&&<button type="button" disabled={busy} onClick={cancelar} className="min-h-11 text-sm underline">Cancelar</button>}</div></div>
}
