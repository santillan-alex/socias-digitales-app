'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {mirrorId,mirrorRevision,WHOP_MIRROR_MAX} from '@/lib/whop-public-catalog'
const path='/api/admin/afiliadas/productos/whop/mirror'
type Estado={revision:number|null;ids:string[]}
const parse=(x:unknown):Estado|null=>{
 if(!x||typeof x!=='object')return null
 const d=x as Record<string,unknown>;if(d.revision!==null&&!mirrorRevision(d.revision)||!Array.isArray(d.ids)||d.ids.length>WHOP_MIRROR_MAX||!d.ids.every(mirrorId)||new Set(d.ids).size!==d.ids.length)return null
 return {revision:d.revision as number|null,ids:d.ids}
}
export default function WhopPublicarEspejo({seleccion,onPublicados}:{seleccion:string[];onPublicados?:(ids:string[])=>void}){
 const [actual,setActual]=useState<Estado|null>(null),[confirmacion,setConfirmacion]=useState<string[]|null>(null),[busy,setBusy]=useState(false),[aviso,setAviso]=useState(''),[error,setError]=useState(''),lock=useRef(false)
 const confirmado=confirmacion===seleccion
 const leer=useCallback(()=>fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000)}).then(async r=>{const d=parse(await r.json());if(!r.ok||!d)throw Error();setActual(d);onPublicados?.(d.ids);setError('')}).catch(()=>{setActual(null);setError('No pudimos comprobar la selección publicada.')}),[onPublicados])
 useEffect(()=>{void leer()},[leer])
 async function publicar(){
  if(lock.current||!actual||!confirmado||!seleccion.length||seleccion.length>WHOP_MIRROR_MAX)return
  lock.current=true;setBusy(true);setError('');setAviso('')
  try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(43000),body:JSON.stringify({revision:actual.revision,ids:seleccion,confirmado:true})}),d=parse(await r.json());if(!r.ok||!d||d.revision!==(actual.revision??0)+1||d.ids.length!==seleccion.length||d.ids.some(id=>!seleccion.includes(id)))throw Error()
   setActual(d);onPublicados?.(d.ids);setConfirmacion(null);setAviso(d.ids.length+' productos visibles en el catálogo de consulta.')
  }catch{setError('No pudimos confirmar la publicación. Comprobá la selección actual antes de reintentar.');setActual(null)}
  finally{lock.current=false;setBusy(false)}
 }
 return <section aria-label="Publicación del catálogo general" className="mt-5 border-t border-[#E7DDD5] pt-5">
 <h3 className="font-serif text-xl">Actualizar el catálogo de MujerBlack</h3>
 <p className="mt-2 text-sm leading-6 text-[#655B56]">Se vuelve a consultar Whop antes de guardar. La selección conserva tu catálogo publicado y suma o retira los artículos que elegiste. No cambia fichas manuales, precios, stock ni comisiones en Whop.</p>
 {seleccion.length>WHOP_MIRROR_MAX&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">El catálogo admite hasta {WHOP_MIRROR_MAX} productos. Revisá la selección antes de publicar.</p>}{actual&&<p className="mt-3 text-sm">Publicados actualmente: {actual.ids.length} · Seleccionados: {seleccion.length}</p>}
 {actual&&!busy&&<label className="mt-3 flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmado} onChange={e=>setConfirmacion(e.target.checked?seleccion:null)} disabled={!seleccion.length||seleccion.length>WHOP_MIRROR_MAX} className="mt-1 h-5 w-5 shrink-0"/>Confirmo los productos físicos que quiero mantener o sumar al catálogo de las socias.</label>}
 <div className="mt-3 flex flex-wrap gap-3"><button type="button" onClick={publicar} disabled={busy||!actual||!confirmado||!seleccion.length||seleccion.length>WHOP_MIRROR_MAX} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm text-white disabled:opacity-50">{busy?'Comprobando y publicando…':'Publicar selección'}</button>{!actual&&!busy&&<button type="button" onClick={leer} className="min-h-11 text-sm underline">Comprobar estado</button>}</div>
 {aviso&&<p role="status" className="mt-3 text-sm font-medium text-[#294A38]">{aviso}</p>}
 {error&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">{error}</p>}
 </section>
}
