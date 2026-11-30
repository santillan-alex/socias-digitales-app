'use client'
import {useRef,useState} from 'react'
export default function RetoVideo({id}:{id:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const lock=useRef(false)
 async function cargar(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setUrl('')
  try{const response=await fetch('/api/reto-diciembre/'+encodeURIComponent(id)+'/video',{cache:'no-store'});const data=await response.json()
   if(!response.ok||typeof data.url!=='string')throw new Error(data.error||'El video no está disponible.')
   setUrl(data.url)
  }catch(cause){setError(cause instanceof Error?cause.message:'No pudimos cargar el video.')}finally{lock.current=false;setBusy(false)}
 }
 return <div className="mt-4">
 {url?<video controls playsInline preload="metadata" aria-label="Video de la clase" src={url} className="aspect-video w-full rounded-xl bg-black" onError={()=>{setError('No pudimos reproducir el video. Volvé a cargarlo.');setUrl('')}}/>:
 <button type="button" className="min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} onClick={cargar}>{busy?'Cargando…':'Ver clase'}</button>}
 {error&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">{error}</p>}
 </div>
}
