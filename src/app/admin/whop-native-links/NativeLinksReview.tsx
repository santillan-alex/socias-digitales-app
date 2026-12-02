'use client'
import {useRef,useState} from 'react'
import {nativeLinkCode,NATIVE_LINK_MAX,type NativeLink} from '@/lib/whop-personal-native-links'
type Row=NativeLink&{ownerId:string;alias:string|null}
export default function NativeLinksReview({initial,limited}:{initial:Row[];limited:boolean}){
 const [links,setLinks]=useState(initial),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[message,setMessage]=useState(''),[confirmed,setConfirmed]=useState<Record<string,boolean>>({}),lock=useRef(false)
 const groups=new Map<string,Row[]>()
 for(const l of links){const key=l.ownerId+'|'+l.showcaseRevision+'|'+nativeLinkCode(l.url);groups.set(key,[...(groups.get(key)??[]),l])}
 async function review(group:Row[],key:string,decision:'aprobada'|'rechazada'){
  if(lock.current||blocked||!group.length||decision==='aprobada'&&(!confirmed[key]||group.some(l=>!l.alias)))return
  lock.current=true;setBusy(true);setMessage('');let count=0
  setConfirmed(old=>({...old,[key]:false}))
  try{
   for(const l of group){
    const response=await fetch('/api/admin/whop-native-links',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({ownerId:l.ownerId,productId:l.productId,expected:l.revision,decision,confirmed:true}),signal:AbortSignal.timeout(12000)}),d=await response.json()
    if(!response.ok||!d.link||d.link.productId!==l.productId||d.link.revision!==l.revision+1||d.link.state!==decision||d.link.url!==l.url||d.link.showcaseRevision!==l.showcaseRevision)throw Error()
    count++;setLinks(old=>old.filter(x=>x.ownerId!==l.ownerId||x.productId!==l.productId));setMessage(count+' de '+group.length+' confirmados.')
   }
   setMessage(count+' revisiones guardadas. No confirman ventas ni comisiones.')
  }catch{setBlocked(true);setMessage(count+' de '+group.length+' revisiones confirmadas. El siguiente cambio es incierto; actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-6">{limited&&<p role="status" className="text-sm">Primeras {NATIVE_LINK_MAX} solicitudes. Puede haber más enlaces pendientes.</p>}{!links.length&&<p role="status" className="text-sm">No hay enlaces pendientes.</p>}<div className="divide-y divide-[#E7DDD5]">{[...groups.entries()].map(([key,group])=><article key={key} className="py-4"><p className="text-sm font-medium">{group[0].alias??'Catálogo sin autorización vigente'} · {group.length} enlaces · {nativeLinkCode(group[0].url)}</p><ul className="mt-3 space-y-2">{group.map(l=><li key={l.productId}><p className="break-all text-sm">{l.url}</p><p className="text-xs">Producto: {l.productId}</p></li>)}</ul><label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed[key]===true} disabled={busy||blocked} onChange={e=>setConfirmed(old=>({...old,[key]:e.target.checked}))}/>Corroboré en el portal de MujerBlack que esta titular está afiliada con este código activo y que cada enlace original pertenece a su cuenta y al producto indicado.</label><div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={busy||blocked||group.some(l=>!l.alias)||!confirmed[key]} onClick={()=>void review(group,key,'aprobada')} className="min-h-11 rounded-full bg-[#294A38] px-5 text-sm text-white disabled:opacity-50">Aprobar grupo</button><button type="button" disabled={busy||blocked} onClick={()=>void review(group,key,'rechazada')} className="min-h-11 rounded-full border border-[#E7DDD5] px-5 text-sm">Rechazar grupo</button></div></article>)}</div>{message&&<p role={blocked?'alert':'status'} className="mt-3 text-sm">{message}</p>}{blocked&&<button type="button" onClick={()=>window.location.reload()} className="min-h-11 underline">Actualizar</button>}</section>
}
