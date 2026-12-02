'use client'
import {useRef,useState} from 'react'
import type {AffiliateClaim} from '@/lib/whop-affiliate-claim'
export default function ClaimReview({initial,limited}:{initial:Array<AffiliateClaim&{id:string}>;limited:boolean}){
 const [claims,setClaims]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[uncertain,setUncertain]=useState(false),lock=useRef(false)
 async function review(c:AffiliateClaim&{id:string},decision:'revisada'|'rechazada'){
  if(lock.current||uncertain)return
  lock.current=true;setBusy(true);setMessage('')
  try{const r=await fetch('/api/admin/whop-affiliate-claims/'+encodeURIComponent(c.id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expected:c.revision,decision}),cache:'no-store',signal:AbortSignal.timeout(12000)})
   const d=await r.json(),s=d.claim
   if(!r.ok||!s||s.revision!==c.revision+1||s.state!==decision||s.code!==c.code||s.productSlug!==c.productSlug)throw Error()
   setClaims(old=>old.filter(x=>x.id!==c.id));setMessage('Revisión registrada. No se habilitaron enlaces comerciales.')
  }catch{setUncertain(true);setMessage('No pudimos confirmar la revisión. Recargá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-6">{limited&&<p role="status" className="mb-4 text-sm">Primeras 100 solicitudes pendientes. Recargá después de revisar.</p>}{claims.length===0&&<p role="status" className="text-sm">No hay solicitudes pendientes en esta lista.</p>}<div className="divide-y divide-[#E7DDD5]">{claims.map(c=><article key={c.id} className="py-5"><p className="text-sm font-semibold text-[#294A38]">Código declarado: {c.code}</p><p className="mt-1 break-all text-xs text-[#746A64]">Cuenta Socias: {c.id}</p><p className="mt-1 break-all text-sm">Producto informado: {c.productSlug}</p><div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={busy||uncertain} onClick={()=>void review(c,'revisada')} className="min-h-11 rounded-full bg-[#294A38] px-5 py-2 text-sm text-white disabled:opacity-50">Marcar revisada</button><button type="button" disabled={busy||uncertain} onClick={()=>void review(c,'rechazada')} className="min-h-11 rounded-full border border-[#E7DDD5] px-5 py-2 text-sm disabled:opacity-50">No aceptar</button></div></article>)}</div>{message&&<p role={uncertain?'alert':'status'} className="mt-3 text-sm">{message}</p>}{uncertain&&<button type="button" className="min-h-11 underline" onClick={()=>window.location.reload()}>Recargar y comprobar</button>}</section>
}
