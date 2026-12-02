'use client'
import {useRef,useState} from 'react'
import {parseSingleReference,type SingleCodeRecord} from '@/lib/whop-single-affiliate'
export default function SingleCodeOwner({initial,enabled,eligible,pilotAvailable=false}:{initial:SingleCodeRecord|null;products?:Array<{id:string;name:string}>;enabled:boolean;eligible:boolean;pilotAvailable?:boolean}){
 const [r,setR]=useState(initial),[reference,setReference]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[message,setMessage]=useState(''),lock=useRef(false)
 const valid=!!parseSingleReference(reference)
 async function save(action:'submit'|'withdraw'){
  if(lock.current||blocked||action==='submit'&&(!enabled||!eligible||!valid||!consent)||action==='withdraw'&&!r)return
  lock.current=true;setBusy(true);setMessage('')
  try{const input=action==='submit'?{action,expected:r?.revision??null,consentVersion:2,reference}:{action,expected:r!.revision}
   const response=await fetch('/api/whop-single-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',signal:AbortSignal.timeout(12000)}),d=await response.json(),next=d.record as SingleCodeRecord
   if(!response.ok||!next||next.revision!==(r?.revision??0)+1||next.state!==(action==='submit'?'pendiente':'retirada'))throw Error()
   setR(next);setReference('');setConsent(false);setMessage(action==='submit'?'Conexión enviada a Flor.':'Conexión retirada.')
  }catch{setBlocked(true);setMessage('No pudimos comprobar el cambio. Actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><div className="border-t border-[#E7DDD5] pt-5"><h2 className="font-serif text-2xl">Conectá tu cuenta Whop una vez</h2><p className="mt-2 text-sm leading-6">Pegá un solo enlace de afiliación de MujerBlack, o tu código tal como figura en Whop. Flor comprobará la titularidad y la afiliación. La revisión es necesaria antes de habilitar enlaces automáticos de compra.</p>
 {r&&r.state!=='retirada'&&<p role="status" className="mt-3 text-sm">{r.state==='revisada'?'Afiliación comprobada por Flor y Whop · el resultado de cada comisión se confirma en Whop.':r.state==='pendiente'?'Pendiente de revisión.':'Conexión rechazada.'}</p>}
 {enabled&&eligible&&(!r||r.state==='rechazada'||r.state==='retirada')&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void save('submit')}}><fieldset disabled={busy||blocked} className="space-y-3"><label className="block text-sm">Tu enlace o código de Whop<input type="text" maxLength={300} autoComplete="off" value={reference} onChange={e=>setReference(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8CFC8] p-3" required/></label><label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Declaro que pertenece a mi cuenta Whop. Autorizo a Flor a comprobar mi afiliación de MujerBlack y, una vez validada, a Socias a generar y publicar enlaces de compra de los productos autorizados con mi código. Puedo retirar esta autorización.</label></fieldset><button type="submit" disabled={busy||blocked||!valid||!consent} className="min-h-11 rounded-full bg-[#294A38] px-5 text-sm text-white disabled:opacity-50">Conectar con Whop</button></form>}
 {pilotAvailable&&(r?.state==='revisada'||r?.state==='pendiente')&&<a href="/afiliadas/catalogo-personal/whop-piloto" className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 text-sm">Abrir mis dos referencias de prueba</a>}
 {r&&r.state!=='retirada'&&<button type="button" disabled={busy||blocked} onClick={()=>void save('withdraw')} className="mt-3 min-h-11 text-sm underline">Retirar conexión</button>}{message&&<p role={blocked?'alert':'status'} className="mt-3 text-sm">{message}</p>}{blocked&&<button type="button" className="min-h-11 underline" onClick={()=>window.location.reload()}>Actualizar</button>}</div></section>
}
