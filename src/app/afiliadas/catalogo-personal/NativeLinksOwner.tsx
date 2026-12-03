'use client'
import {useRef,useState} from 'react'
import {parseNativeLinkBatch,nativeBatchCoverage,NATIVE_LINK_MAX,NATIVE_PASTE_MAX,type NativeLink} from '@/lib/whop-personal-native-links'
export default function NativeLinksOwner({initial,products,enabled,eligible,showcaseRevision}:{initial:NativeLink[];products:Array<{id:string;name:string;productUrl?:string}>;enabled:boolean;eligible:boolean;showcaseRevision:number|null}){
 const [links,setLinks]=useState(initial),[url,setUrl]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[message,setMessage]=useState(''),lock=useRef(false)
 const batch=parseNativeLinkBatch(url,products),coverage=nativeBatchCoverage(products,links,batch,showcaseRevision)
 async function persist(input:object,id:string,actual:NativeLink|undefined,expectedUrl:string|null,state:'pendiente'|'retirada'){
  const r=await fetch('/api/whop-native-links',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(input),signal:AbortSignal.timeout(12000)}),data=await r.json(),saved=data.link as NativeLink
  if(!r.ok||!saved||saved.productId!==id||saved.revision!==(actual?.revision??0)+1||saved.state!==state||saved.url!==expectedUrl)throw Error()
  setLinks(old=>[...old.filter(x=>x.productId!==id),saved])
 }
 async function submit(){
  if(lock.current||blocked||!enabled||!eligible||!consent||!batch||coverage.mixed)return
  const byId=new Map(links.map(x=>[x.productId,x]))
  if(batch.some(x=>{const old=byId.get(x.productId);return old&&old.state!=='retirada'&&old.url!==x.url})){setMessage('Hay enlaces distintos ya guardados. Retirá esos enlaces antes de reemplazarlos.');return}
  lock.current=true;setBusy(true);setMessage('');let confirmed=0
  try{
   for(const e of batch){
    const actual=byId.get(e.productId)
    if(!(actual?.url===e.url&&actual.showcaseRevision===showcaseRevision&&(actual.state==='pendiente'||actual.state==='aprobada'))){
     await persist({action:'submit',...e,expected:actual?.revision??null,consentVersion:1},e.productId,actual,e.url,'pendiente')
    }
    confirmed++;setMessage(confirmed+' de '+batch.length+' enlaces confirmados.')
   }
   setUrl('');setConsent(false);setMessage(confirmed+' enlaces guardados o ya existentes. Los nuevos quedan pendientes de revisión de Flor.')
  }catch{setBlocked(true);setMessage(confirmed+' de '+batch.length+' enlaces confirmados. El siguiente puede haber cambiado; actualizá antes de volver a intentarlo.')}finally{lock.current=false;setBusy(false)}
 }
 async function withdraw(id:string){
  const actual=links.find(x=>x.productId===id)
  if(lock.current||blocked||!actual||actual.state==='retirada')return
  lock.current=true;setBusy(true);setMessage('')
  try{await persist({action:'withdraw',productId:id,expected:actual.revision},id,actual,null,'retirada');setMessage('Enlace retirado de tu catálogo.')}
  catch{setBlocked(true);setMessage('No pudimos confirmar el cambio. Actualizá antes de volver a intentarlo.')}finally{lock.current=false;setBusy(false)}
 }
 const state={pendiente:'Pendiente de revisión',aprobada:'Revisión de Flor completada',rechazada:'Revisá el enlace',retirada:'Retirado'} as const
 const name=(id:string)=>products.find(p=>p.id===id)?.name??'Producto'
 return <section className="mx-auto min-w-0 max-w-3xl px-5 pb-8 sm:px-8"><div className="border-t border-[#E7DDD5] pt-5"><h2 className="font-serif text-2xl">{eligible?'Alternativa: enlaces originales de Whop':'Autorizaciones anteriores'}</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">{eligible?'Desde tu cuenta Whop abrí Affiliates → Refer buyers → View assets de MujerBlack y copiá los enlaces sin modificarlos y pegalos juntos. Flor los revisa antes de publicarlos. El cobro se gestiona en Whop; Socias no garantiza comisiones.':'Tu acceso actual no habilita nuevas publicaciones. Podés retirar cualquier enlace anterior desde acá.'}</p>
 {enabled&&eligible&&products.length>0?<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}><label className="block text-sm">Enlaces originales de Whop<textarea value={url} onChange={e=>setUrl(e.target.value)} rows={5} maxLength={NATIVE_PASTE_MAX} disabled={busy||blocked} autoComplete="off" placeholder={"Pegá los enlaces o filas copiadas de Whop (hasta "+NATIVE_LINK_MAX+")"} className="mt-2 w-full rounded-xl border border-[#D8CFC8] bg-white p-3"/></label><div className="rounded-xl border border-[#E7DDD5] p-3 text-sm"><p>{coverage.total} productos con enlace disponible · {coverage.approved} aprobados · {coverage.saved-coverage.approved} pendientes</p>{coverage.mixed&&<p role="alert" className="mt-2">Los enlaces corresponden a distintos códigos. Usá tu único código de Whop o retirá los anteriores antes de cambiarlo.</p>}{coverage.missing.length>0&&<details className="mt-2"><summary>Faltan {coverage.missing.length} productos {batch?'después de esta carga':''}</summary><ul className="mt-2 list-disc pl-5">{coverage.missing.map(p=><li key={p.id}>{p.name}</li>)}</ul></details>}</div>{url.trim()&&<p role="status" className="text-sm">{batch?batch.length+' enlaces del mismo código encontrados.':'Revisá que cada enlace corresponda a un producto vigente, sea original de Whop y tenga el mismo código.'}</p>}<label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]" checked={consent} disabled={busy||blocked} onChange={e=>setConsent(e.target.checked)}/><span className="min-w-0 flex-1 break-words">Declaro que copié todos estos enlaces desde mi cuenta Whop. Autorizo a Flor a revisarlos y a Socias a publicar los aprobados en mi catálogo personal. Puedo retirarlos cuando quiera.</span></label><button type="submit" disabled={busy||blocked||!consent||!batch||coverage.mixed} className="min-h-11 w-full min-w-0 max-w-full whitespace-normal break-words rounded-full bg-[#294A38] px-5 py-3 text-center text-sm leading-snug text-white sm:w-auto disabled:opacity-50">Enviar enlaces para revisión</button></form>:<p role="status" className="mt-4 text-sm">{eligible?'Para enviar enlaces necesitás tu muestra personal habilitada y acceso vigente.':'No se pueden enviar nuevos enlaces.'}</p>}
 {links.some(l=>l.state!=='retirada')&&<ul className="mt-5 divide-y divide-[#E7DDD5]">{links.filter(l=>l.state!=='retirada').map(l=><li key={l.productId} className="py-3"><p className="text-sm font-medium">{name(l.productId)} · {state[l.state]}</p><p className="mt-1 break-all text-xs text-[#655B56]">{l.url}</p><button type="button" disabled={busy||blocked} onClick={()=>void withdraw(l.productId)} className="min-h-11 text-sm text-[#294A38] underline">Retirar enlace</button></li>)}</ul>}
 {message&&<p role={blocked?'alert':'status'} className="mt-3 text-sm">{message}</p>}{blocked&&<button type="button" onClick={()=>window.location.reload()} className="min-h-11 underline">Actualizar</button>}</div></section>
}
