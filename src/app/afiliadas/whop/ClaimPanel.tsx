'use client'
import Link from 'next/link'
import {useRef,useState} from 'react'
import {parseClaimLink,type AffiliateClaim} from '@/lib/whop-affiliate-claim'
type Props={initial:AffiliateClaim|null;enabled:boolean;elegible:boolean}
const button='min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50'
const messages={pendiente:'Pendiente de revisión',revisada:'Revisada por Flor; falta confirmar la propiedad y los permisos con Whop.',rechazada:'No aceptada. Revisá tus datos y presentá una nueva solicitud.',retirada:'Solicitud retirada.'}
export default function ClaimPanel({initial,enabled,elegible}:Props){
 const [claim,setClaim]=useState(initial),[url,setUrl]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[message,setMessage]=useState('')
 const lock=useRef(false)
 async function send(kind:'submit'|'withdraw'){
  if(lock.current||uncertain||kind==='submit'&&(!enabled||!elegible||!consent||!parseClaimLink(url))||kind==='withdraw'&&!claim)return
  lock.current=true;setBusy(true);setMessage('')
  try{
   const expected=claim?.revision??null,input=kind==='submit'?{kind,url,consentVersion:1,expected}:{kind,expected}
   const r=await fetch('/api/whop-affiliate-claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',signal:AbortSignal.timeout(12000)})
   const data=await r.json(),saved=data.claim as AffiliateClaim
   if(!r.ok||!saved||saved.state!==(kind==='submit'?'pendiente':'retirada')||saved.revision!==(expected??0)+1)throw Error()
   if(kind==='submit'){const e=parseClaimLink(url);if(!e||saved.code!==e.code||saved.productSlug!==e.productSlug)throw Error()}else if(saved.code!==null||saved.productSlug!==null)throw Error()
   setClaim(saved);setUrl('');setConsent(false);setMessage(kind==='submit'?'Solicitud enviada de forma privada. No se publicaron enlaces.':'La solicitud fue retirada.')
  }catch{setUncertain(true);setMessage('No pudimos confirmar el guardado. Recargá y comprobá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
 }
 return <main className="mx-auto max-w-3xl px-5 py-8 text-[#211C19] sm:px-8"><Link href="/afiliadas/catalogo-personal" className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← Mi catálogo</Link><h1 className="mt-4 font-serif text-4xl">Mi afiliación en Whop</h1><p className="mt-4 max-w-2xl text-sm leading-6 text-[#655B56]">Primero solicitá tu afiliación en Whop desde tu propia cuenta. Si ya te aprobaron en el portal de MujerBlack, copiá el enlace de afiliada que Whop te entrega para uno de sus productos. Flor podrá revisar tu solicitud. La aprobación del portal no garantiza que un enlace esté vinculado a tu cuenta ni que genere comisiones.</p>
 <a href="https://whop.com/mujerblack/" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm text-[#294A38] underline">Abrir MujerBlack en Whop ↗</a>
 {claim&&<section className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><p className="text-xs uppercase tracking-wide text-[#294A38]">Tu solicitud</p><p className="mt-2 text-sm">{messages[claim.state]}</p>{claim.state!=='retirada'&&<><p className="mt-2 break-all text-sm">Código informado: {claim.code}</p><button type="button" disabled={busy||uncertain} className="mt-3 min-h-11 text-sm text-[#294A38] underline" onClick={()=>void send('withdraw')}>Retirar mi solicitud</button></>}</section>}
 {enabled&&elegible?<form className="mt-6 space-y-4" onSubmit={e=>{e.preventDefault();void send('submit')}}><label className="block text-sm font-medium">Enlace que te entregó Whop<input type="url" value={url} onChange={e=>setUrl(e.target.value)} maxLength={300} autoComplete="off" placeholder="https://whop.com/mujerblack/...?... " disabled={busy||uncertain} className="mt-2 w-full min-w-0 rounded-xl border border-[#D8CFC8] bg-white px-4 py-3"/></label><label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Autorizo a Socias Digitales a conservar el código informado y compartirlo únicamente con el equipo de Flor para revisar mi afiliación. No autorizo la publicación ni el cobro. Puedo retirar la solicitud para eliminar el código informado.</label><button className={button} disabled={busy||uncertain||!consent||!parseClaimLink(url)}>{busy?'Guardando…':'Enviar a Flor'}</button></form>:<p role="status" className="mt-6 text-sm text-[#655B56]">{enabled?'Tu acceso todavía no permite enviar solicitudes.':'Esta función todavía está en preparación.'}</p>}
 {message&&<p role={uncertain?'alert':'status'} className="mt-4 text-sm">{message}</p>}{uncertain&&<button type="button" className="min-h-11 underline" onClick={()=>window.location.reload()}>Recargar y comprobar</button>}</main>
}
