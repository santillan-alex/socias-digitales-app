'use client'
import {useRef,useState} from 'react'
import {parseSingleReferenceInput,type SingleCodeRecord} from '@/lib/whop-single-affiliate'

export function catalogoPersonalPath(raw:unknown):string|null{
 if(typeof raw!=='string'||!raw.startsWith('/catalogo/'))return null
 const alias=raw.slice('/catalogo/'.length)
 return alias.length>=3&&alias.length<=32&&/^[a-z]+(?:-[a-z]+)*$/.test(alias)?raw:null
}

// Only the server's fixed diagnostic vocabulary can select a message here.
// Never render provider bodies, error text, or an arbitrary diagnostic string.
function mensajeDiagnosticoWhop(raw:unknown):string|null{
 switch(raw){
  case 'whop_identity_required':return 'Conectá tu cuenta Whop para terminar.'
  case 'whop_identity_mismatch':return 'El enlace pertenece a otra cuenta Whop. Revisá la cuenta conectada y tu enlace.'
  case 'whop_account_in_use':return 'Esta cuenta Whop ya está vinculada a otro perfil. Contactá al equipo.'
  case 'whop_no_exact_match':return 'Whop todavía no muestra una afiliación activa para tu cuenta. Revisá tu afiliación en MujerBlack y volvé a comprobar.'
  case 'whop_catalog_approval_required':return 'Tu cuenta ya está vinculada. Falta la aprobación de Flor para ofrecer todo el catálogo de MujerBlack.'
  case 'whop_incomplete':return 'Whop no devolvió todos los datos necesarios para comprobar tu afiliación. Volvé a comprobar más tarde.'
  case 'whop_invalid_binding':return 'Los datos de afiliación de Whop no coinciden con el producto de tu enlace. Revisá el enlace o elegí otro producto de MujerBlack.'
  case 'showcase_stale':return 'Tu autorización de catálogo cambió. Actualizá el estado para comprobarla sin retirar tu conexión.'
  case 'whop_affiliation_unverified':return 'No pudimos volver a confirmar tu afiliación activa en Whop. Revisá su estado y volvé a comprobar.'
  case 'reference_stale':return 'Tu enlace no coincide con el catálogo vigente. Tu cuenta sigue vinculada: consultá al equipo antes de cambiar tu conexión.'
  case 'reto_activation_unconfirmed':return 'La comprobación avanzó, pero todavía no se pudo confirmar la activación de tu Reto. Volvé a comprobar tu vinculación.'
  case 'reto_not_eligible':return 'Tu inscripción o la visibilidad de tu catálogo todavía no permiten completar la vinculación. Revisá tu acceso al Reto.'
  case 'whop_disabled':case 'whop_identity':return 'La consulta de afiliaciones de MujerBlack no está disponible en este momento. Volvé a comprobar más tarde o contactá al equipo.'
  case 'whop_transport':case 'whop_verification_unavailable':return 'No pudimos completar la consulta de Whop. Volvé a comprobar más tarde.'
  case 'whop_invalid_response':return 'Whop devolvió información que no pudimos confirmar. Volvé a comprobar más tarde o contactá al equipo.'
  case 'stale':case 'readback':return 'Tu vinculación cambió mientras la comprobábamos. Actualizá para ver el estado actual.'
  case 'not_found':return 'Todavía no encontramos un enlace guardado. Actualizá para comprobar tu vinculación.'
  case 'whop_http_401':case 'whop_http_403':return 'Whop no permitió consultar tu afiliación. Volvé a comprobar más tarde; si persiste, contactá al equipo.'
  case 'whop_http_404':return 'Whop no encontró el producto o la afiliación. Revisá que tu enlace sea de un producto vigente de MujerBlack.'
  case 'whop_http_429':return 'Whop está limitando las consultas en este momento. Esperá unos minutos antes de volver a comprobar.'
 }
 if(typeof raw==='string'&&/^whop_http_5\d{2}$/.test(raw))return 'Whop no está respondiendo correctamente en este momento. Volvé a comprobar más tarde.'
 if(typeof raw==='string'&&/^whop_http_[34]\d{2}$/.test(raw))return 'Whop no aceptó la consulta de afiliación. Volvé a comprobar más tarde o contactá al equipo.'
 return null
}

function mensajeSolicitud(raw:unknown):string{
 switch(raw){
  case 'identity_unconfirmed':return 'Todavía no pudimos comprobar tu identidad de Whop. Actualizá el estado antes de continuar; si persiste, contactá al equipo.'
  case 'denied':return 'No pudimos comprobar tu acceso al Reto o tu autorización. Actualizá el estado y revisá tu acceso.'
  case 'blocked':return 'El estado de tu vinculación cambió. Actualizá para comprobar si quedó registrada tu solicitud.'
  case 'invalid_request':return 'No pudimos procesar la solicitud. Actualizá el estado antes de continuar.'
  case 'unavailable':return 'No pudimos confirmar tu solicitud en este momento. Actualizá el estado antes de enviarla nuevamente.'
  default:return 'No pudimos confirmar tu solicitud. Actualizá el estado antes de enviarla nuevamente.'
 }
}

type Props={initial:SingleCodeRecord|null;products?:Array<{id:string;name:string}>;enabled:boolean;eligible:boolean;pilotAvailable?:boolean;catalogoUrl?:string;automatic?:boolean;whopAvailable?:boolean;whopConnected?:boolean;initialVerified?:boolean;merchantAvailable?:boolean;merchantRequested?:boolean;showcaseRevision?:number}
export default function SingleCodeOwner({initial,enabled,eligible,pilotAvailable=false,catalogoUrl,automatic=false,whopAvailable=false,whopConnected=false,initialVerified=false,merchantAvailable=false,merchantRequested=false,showcaseRevision}:Props){
 const [r,setR]=useState(initial),[reference,setReference]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[message,setMessage]=useState('')
 const [copying,setCopying]=useState(false),[copy,setCopy]=useState<{text:string;error:boolean}|null>(null)
 const [verified,setVerified]=useState(initialVerified)
 const [requested,setRequested]=useState(merchantRequested),[requestConsent,setRequestConsent]=useState(false),[firstRequestAllowed,setFirstRequestAllowed]=useState(false)
 const lock=useRef(false),copyLock=useRef(false),copySequence=useRef(0),requestAttempts=useRef(new Set<number|null>())
 const parsed=parseSingleReferenceInput(reference),valid=!!parsed&&parsed.reference.startsWith('https://whop.com/mujerblack/')
 const staleShowcase=automatic&&r&&r.state!=='retirada'&&typeof showcaseRevision==='number'&&r.showcaseRevision!==showcaseRevision
 const reviewed=r?.state==='revisada'&&(!automatic||verified)&&!staleShowcase,pending=r?.state==='pendiente'||automatic&&r?.state==='revisada'&&!verified,step=reviewed?2:pending?1:0,path=catalogoPersonalPath(catalogoUrl)
 const active=enabled&&eligible
 const revalidable=!!(active&&whopConnected&&staleShowcase&&r?.state==='revisada'&&r.reference&&r.binding&&r.binding.proofKind===undefined&&r.binding.proofProductId===undefined&&r.binding.code===r.reference.code&&path&&typeof showcaseRevision==='number'&&Number.isSafeInteger(showcaseRevision)&&showcaseRevision>r.showcaseRevision)
 // Saved pending connections are checked first. A first request can appear
 // only after a negative provider read and an available, absent exact marker.
 const merchantIntake=automatic&&active&&whopConnected&&merchantAvailable&&!requested&&!reviewed&&!staleShowcase&&(!r||r.state==='rechazada'||r.state==='retirada'||r.state==='pendiente'&&firstRequestAllowed)

 async function save(action:'submit'|'withdraw'){
  if(lock.current||blocked||action==='submit'&&(!active||!valid||!consent)||action==='withdraw'&&!r)return
  lock.current=true;copySequence.current++;setCopy(null);setBusy(true);setMessage('')
  try{
   const input=action==='submit'?{action,expected:r?.revision??null,consentVersion:2,reference:parsed!.reference}:{action,expected:r!.revision}
   const response=await fetch('/api/whop-single-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',signal:AbortSignal.timeout(automatic?60000:12000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const diagnostic=automatic&&action==='submit'?mensajeDiagnosticoWhop(d.diagnostic):null
   if(!response.ok&&diagnostic){setBlocked(true);setMessage(diagnostic);return}
   const revision=r?.revision??0,autoApproved=automatic&&d.diagnostic==='connection_verified'&&action==='submit'&&next?.state==='revisada'&&next.revision===revision+2&&next.reference?.reference===parsed?.reference&&next.binding?.code===parsed?.code
   if(!response.ok||!next||automatic&&action==='submit'&&typeof showcaseRevision==='number'&&next.showcaseRevision!==showcaseRevision||!autoApproved&&(next.revision!==revision+1||next.state!==(action==='submit'?'pendiente':'retirada')))throw Error()
   setR(next);setVerified(autoApproved);setReference('');setConsent(false);if(action==='withdraw'){setRequested(false);setRequestConsent(false);setFirstRequestAllowed(false)}setMessage(action==='withdraw'?'Conexión retirada.':autoApproved?'¡Tu catálogo ya está listo para compartir!':automatic?(diagnostic??'Tu enlace quedó guardado. Comprobá tu afiliación en Whop para continuar.'):'Enlace enviado. Flor revisará tu conexión.')
  }catch{setBlocked(true);setMessage('No pudimos comprobar el cambio. Actualizá antes de reintentar.')}
  finally{lock.current=false;setBusy(false)}
 }

 async function solicitarAfiliacion(){
  const expected=r?.revision??null
  if(lock.current||blocked||requestAttempts.current.has(expected)||!merchantIntake||!requestConsent)return
  requestAttempts.current.add(expected);lock.current=true;setBusy(true);setMessage('')
  try{
   const response=await fetch('/api/whop-reto-merchant-approval/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expected,consentVersion:1}),cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await response.json(),next=d.record as SingleCodeRecord
   if(!response.ok){setBlocked(true);setMessage(mensajeSolicitud(d.estado));return}
   const revision=r?.revision??0,diagnostic=mensajeDiagnosticoWhop(d.diagnostic)
   const ref=next?.reference&&parseSingleReferenceInput(next.reference.reference)
   if(d.merchantRequested!==true||!next||typeof showcaseRevision==='number'&&next.showcaseRevision!==showcaseRevision||!ref||ref.code!==next.reference?.code||!next.ownerId||r&&next.ownerId!==r.ownerId||r?.state==='pendiente'&&(r.reference?.code!==ref.code||r.reference?.reference!==ref.reference))throw Error()
   const confirmed=next.state==='revisada'&&d.diagnostic==='connection_verified'&&next.binding?.code===ref.code&&next.revision>=revision+1&&next.revision<=revision+2
   if(!confirmed&&(next.state!=='pendiente'||next.revision!==revision+(r?.state==='pendiente'?0:1)))throw Error()
   setR(next);setVerified(confirmed);setRequested(true);setRequestConsent(false);setFirstRequestAllowed(false);setMessage(confirmed?'¡Tu catálogo ya está listo para compartir!':diagnostic??'')
  }catch{setBlocked(true);setMessage(mensajeSolicitud(null))}
  finally{lock.current=false;setBusy(false)}
 }

 async function comprobar(){
  if(lock.current||blocked||!automatic||!active||!pending||!whopConnected||merchantIntake||staleShowcase)return
  lock.current=true;setBusy(true);setMessage('')
  try{const response=await fetch('/api/whop-single-code/reverify',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const diagnostic=mensajeDiagnosticoWhop(d.diagnostic)
   if(!response.ok&&diagnostic){setBlocked(true);setMessage(diagnostic);return}
   if(!response.ok||!next||typeof showcaseRevision==='number'&&next.showcaseRevision!==showcaseRevision||next.ownerId!==r?.ownerId||!r.reference||!next.reference||next.reference.reference!==r.reference.reference||next.reference.code!==r.reference.code||next.state!=='pendiente'&&next.state!=='revisada'||next.revision!==r.revision+(r.state==='pendiente'&&next.state==='revisada'?1:0)||next.state==='revisada'&&(!next.binding||next.binding.code!==r.reference.code)||r.state==='revisada'&&(next.state!=='revisada'||!r.binding||next.binding?.userId!==r.binding.userId||next.binding?.affiliateId!==r.binding.affiliateId||next.binding?.sellerId!==r.binding.sellerId))throw Error()
   const confirmed=next.state==='revisada'&&d.diagnostic==='connection_verified'
   setR(next);setVerified(confirmed);setFirstRequestAllowed(!requested&&merchantAvailable&&next.state==='pendiente'&&(d.diagnostic==='whop_no_exact_match'||d.diagnostic==='whop_catalog_approval_required'));setMessage(confirmed?'¡Tu catálogo ya está listo para compartir!':diagnostic??'Tu vinculación todavía no se pudo confirmar. Revisá tu cuenta y tu afiliación en Whop.')
  }catch{setBlocked(true);setMessage('No pudimos comprobar la vinculación. Actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
 }

 async function revalidarCatalogo(){
  if(lock.current||blocked||!revalidable||!r?.reference||!r.binding||typeof showcaseRevision!=='number')return
  const previous=r,binding=r.binding,reference=r.reference
  lock.current=true;copySequence.current++;setCopy(null);setBusy(true);setMessage('')
  try{
   const response=await fetch('/api/whop-single-code/revalidate-consent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expected:previous.revision,showcaseRevision,confirmed:true}),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(60000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const ref=next?.reference,b=next?.binding
   const diagnostic=mensajeDiagnosticoWhop(d.diagnostic)
   if(!response.ok&&diagnostic){setBlocked(true);setMessage(diagnostic);return}
   if(!response.ok||d.diagnostic!=='connection_verified'||next?.state!=='revisada'||next.ownerId!==previous.ownerId||next.revision!==previous.revision+1||next.showcaseRevision!==showcaseRevision||ref?.reference!==reference.reference||ref.code!==reference.code||!b||b.code!==binding.code||b.userId!==binding.userId||b.sellerId!==binding.sellerId||b.affiliateId!==binding.affiliateId||b.proofKind!==binding.proofKind||b.proofProductId!==binding.proofProductId)throw Error()
   setR(next);setVerified(true);setFirstRequestAllowed(false);setMessage('¡Tu catálogo quedó revalidado con tu mismo enlace y código!')
  }catch{setBlocked(true);setMessage('No pudimos confirmar la revalidación. Tu conexión anterior se conserva. Actualizá el estado antes de continuar.')}
  finally{lock.current=false;setBusy(false)}
 }
 async function copiar(){
  if(copyLock.current||!active||!reviewed||!path||busy||blocked)return
  copyLock.current=true;const sequence=++copySequence.current;setCopying(true);setCopy(null)
  try{
   await navigator.clipboard.writeText(new URL(path,window.location.origin).href)
   if(sequence===copySequence.current)setCopy({text:'Enlace copiado.',error:false})
  }catch{
   if(sequence===copySequence.current)setCopy({text:'No pudimos copiarlo. Mantené presionado «Ver mi catálogo» para copiar el enlace.',error:true})
  }finally{copyLock.current=false;setCopying(false)}
 }

 const manualLinkForm=<form className="mt-5 space-y-4" onSubmit={e=>{e.preventDefault();void save('submit')}}>
    <fieldset disabled={busy||blocked} className="space-y-3">
     <label htmlFor="enlace-whop-personal" className="block text-sm font-medium">Tu enlace de Whop<input id="enlace-whop-personal" type="text" inputMode="url" maxLength={320} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Pegá el enlace de un producto" value={reference} onChange={e=>setReference(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-[#D8CFC8] bg-[#FAF7F3] p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]" required/></label>
     {reference&&<p role="status" className="break-all text-sm leading-6 text-[#655B56]">{valid?'Código detectado: '+parsed!.code:'Pegá el enlace completo de MujerBlack con tu código de afiliación.'}</p>}
     <label className="flex min-h-11 items-start gap-3 py-2 text-sm leading-6"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span className="min-w-0 flex-1 break-words">Declaro que el enlace pertenece a mi cuenta Whop. Autorizo a Flor a comprobar mi afiliación y a Socias a publicar los enlaces de los productos autorizados con mi código. Puedo retirar esta autorización.</span></label>
    </fieldset>
    <button type="submit" disabled={busy||blocked||!valid||!consent} className="min-h-11 w-full min-w-0 max-w-full whitespace-normal break-words rounded-full bg-[#294A38] px-5 py-3 text-center text-sm font-semibold leading-snug text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] sm:w-auto">{busy?'Comprobando…':automatic?'Activar mi catálogo':'Enviar a Flor'}</button>
    <p className="text-sm leading-6 text-[#655B56]">¿Todavía no tenés tu enlace? <a href="https://whop.com/affiliates/buyers/marketplace/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-[#294A38] underline">Buscar MujerBlack en Whop</a>.</p>
   </form>
 const primary='min-h-11 w-full min-w-0 max-w-full whitespace-normal break-words rounded-full bg-[#294A38] px-5 py-3 text-center text-sm font-semibold leading-snug text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] sm:w-auto'
 const secondary='inline-flex min-h-11 min-w-0 max-w-full items-center whitespace-normal break-words text-sm leading-snug font-medium text-[#294A38] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2'
 const reload=()=>window.location.reload()
 const withdrawal=r&&r.state!=='retirada'&&<button type="button" disabled={busy||blocked} onClick={()=>void save('withdraw')} className={secondary+' disabled:opacity-50'}>Retirar conexión</button>
 const catalog=active&&reviewed&&path&&<div className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-4">
    <p className="text-sm font-semibold text-[#294A38]">Tu catálogo personal</p>
    {automatic&&<p className="mt-2 break-all text-sm leading-6 text-[#655B56]">{'https://app.sociasdigitales.com'+path}</p>}
    <div className="mt-3 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
     {automatic&&<button type="button" disabled={copying||busy||blocked} onClick={()=>void copiar()} className={primary}>{copying?'Copiando…':copy&&!copy.error?'Copiado':'Copiar enlace'}</button>}
     <a href={path} target="_blank" rel="noopener noreferrer" className={automatic?secondary+" justify-center sm:justify-start":'inline-flex min-h-11 min-w-0 max-w-full items-center justify-center whitespace-normal break-words rounded-full bg-[#294A38] px-5 py-3 text-center text-sm font-semibold leading-snug text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'}>Ver mi catálogo</a>
     {!automatic&&<button type="button" disabled={copying||busy||blocked} onClick={()=>void copiar()} className="min-h-11 min-w-0 max-w-full whitespace-normal break-words rounded-full border border-[#D8CFC8] px-5 py-3 text-center text-sm font-semibold leading-snug text-[#294A38] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{copying?'Copiando…':copy&&!copy.error?'Copiado':'Copiar enlace'}</button>}
    </div>
    <div className="mt-3"><a href="https://www.andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className={secondary}>Cotizar envío en Andreani</a></div>
    {copy&&<p role={copy.error?'alert':'status'} className="mt-3 text-sm leading-6 text-[#294A38]">{copy.text}</p>}
   </div>
 const pilot=pilotAvailable&&(reviewed||pending)&&<a href="/afiliadas/catalogo-personal/whop-piloto" className={secondary}>Ver referencias de prueba</a>
 if(automatic){
  const stage=blocked?'error':!active?'inactive':!whopConnected?'connect':staleShowcase?'stale':reviewed?(path?'ready':'catalog-unavailable'):merchantIntake?'request':pending?'check':requested?'registered':'unavailable'
  const fallback=active&&whopConnected&&!pending&&!reviewed&&(!r||r.state==='rechazada'||r.state==='retirada')
  const assistance=(fallback||withdrawal||pilot)&&!blocked&&stage!=='stale'
  const stageTitle=stage==='ready'?(r?.binding?.proofKind==='product_affiliate'?'3. Tu catálogo personal':'3. ¡Tu catálogo está listo!'):stage==='connect'?'2. Conectá tu cuenta Whop':stage==='request'?'Último paso: solicitá tu afiliación':stage==='check'||stage==='registered'?'Último paso: comprobá tu afiliación':stage==='error'?'2. Revisemos la vinculación':stage==='catalog-unavailable'?'3. Comprobá tu catálogo':stage==='stale'?'2. Revalidá tu catálogo':stage==='inactive'?'Gestioná tu conexión':'2. Vinculá tu cuenta Whop'
  return <section aria-labelledby="conexion-whop-titulo" className="mx-auto min-w-0 max-w-3xl px-5 pb-5 sm:px-8">
   <div className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-2 min-[380px]:items-center"><h2 id="conexion-whop-titulo" className="min-w-0 basis-full break-words min-[380px]:basis-auto min-[380px]:flex-1 font-impact text-xl font-semibold tracking-tight">{stageTitle}</h2>{active&&<span className="shrink-0 rounded-full bg-[#F4CAD8] px-3 py-1.5 text-xs font-semibold text-[#294A38]">{stage==='ready'||stage==='catalog-unavailable'?'3 de 3':'2 de 3'}</span>}</div>
    {stage==='connect'&&<><p className="mt-3 text-sm leading-6 text-[#655B56]">{r&&r.state!=='retirada'||requested?'Volvé a conectar la misma cuenta personal de Whop que ya usaste. No crees otra cuenta ni retires tu conexión.':'Ingresá a Whop con tu cuenta personal o creá una. Al volver acá, autorizá y solicitá tu afiliación a MujerBlack.'}</p><form action="/api/whop/connect" method="post" className="mt-4">{whopAvailable?<button type="submit" disabled={busy} className={primary}>Conectar Whop</button>:<><p role="status" className="text-sm text-[#655B56]">La conexión con Whop no está disponible en este momento. Volvé a cargar más tarde.</p><button type="button" onClick={reload} className={primary+' mt-3'}>Actualizar estado</button></>}</form></>}
    {stage==='request'&&<>
     <p role="status" className="mt-3 rounded-xl bg-[#E7EBE3] px-4 py-3 text-sm font-semibold text-[#294A38]">✓ Cuenta Whop conectada</p>
     <p className="mt-2 text-sm leading-6 text-[#655B56]">{firstRequestAllowed?'Tu conexión está guardada, pero Whop aún no confirma una afiliación activa y no hay solicitud vigente registrada. Si necesitás el alta, autorizá la primera solicitud con esta misma cuenta.':'Para que Flor reciba tu solicitud, marcá la autorización y tocá «Enviar solicitud a Flor». Si falta el alta, Flor la confirma una sola vez. No necesitás copiar los enlaces de los productos.'}</p>
     <label className="mt-4 flex min-h-11 items-start gap-3 rounded-xl border border-[#E7DDD5] p-3 text-sm leading-6 focus-within:border-[#294A38]"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]" checked={requestConsent} disabled={busy} onChange={e=>setRequestConsent(e.target.checked)}/><span className="min-w-0 flex-1 break-words">Autorizo a Flor a solicitar mi afiliación a MujerBlack con esta cuenta Whop, bajo las condiciones vigentes del negocio, y a Socias a publicar los enlaces autorizados con mi código. Puedo retirar esta autorización.</span></label>
     <button type="button" disabled={busy||!requestConsent} onClick={()=>void solicitarAfiliacion()} className={primary+' mt-4'}>{busy?'Comprobando…':'Enviar solicitud a Flor'}</button>
    </>}
    {stage==='check'&&<><p role="status" className="mt-3 text-sm font-semibold leading-6 text-[#294A38]">{requested?'Tu solicitud de afiliación está registrada para Flor.':'Tu conexión está guardada.'}</p><p className="mt-2 text-sm leading-6 text-[#655B56]">{requested?'No hace falta enviarla otra vez. Si Flor aún no confirmó el alta en Whop, esperá que lo haga y luego comprobá la vinculación.':'Tu cuenta y tu conexión siguen guardadas. Comprobá la afiliación antes de continuar; no crees otra cuenta.'}</p><button type="button" disabled={busy} onClick={()=>void comprobar()} className={primary+' mt-4'}>{busy?'Comprobando…':'Comprobar vinculación'}</button></>}
    {stage==='ready'&&<><p role="status" className="mt-3 text-sm font-semibold leading-6 text-[#294A38]">Vinculación verificada.</p><p className="mt-2 text-sm leading-6 text-[#655B56]">{r?.binding?.proofKind==='product_affiliate'?'Compartí tu catálogo con tu código. Los productos disponibles dependen de tu afiliación en Whop; algunos pueden requerir la aprobación general de Flor.':'Compartí un solo enlace con los productos autorizados y tu código.'}</p>{catalog}</>}
    {stage==='catalog-unavailable'&&<><p role="status" className="mt-3 text-sm font-semibold leading-6 text-[#294A38]">Vinculación verificada.</p><p className="mt-2 text-sm leading-6 text-[#655B56]">Todavía no encontramos el enlace de tu catálogo. Actualizá para comprobar su estado.</p><button type="button" onClick={reload} className={primary+' mt-4'}>Actualizar estado</button></>}
    {stage==='stale'&&<><p role="status" className="mt-3 rounded-xl bg-[#E7EBE3] px-4 py-3 text-sm font-semibold text-[#294A38]">✓ Tu cuenta Whop sigue conectada</p>{revalidable?<><p className="mt-3 text-sm leading-6 text-[#655B56]">La autorización de publicación cambió desde tu última vinculación. Conservá tu mismo catálogo y código de afiliación.</p><p className="mt-2 text-sm leading-6 text-[#655B56]">Al revalidar, autorizás a Socias a publicar los productos vigentes con tu código, previa comprobación de tu afiliación en Whop.</p><button type="button" disabled={busy} onClick={()=>void revalidarCatalogo()} className={primary+' mt-4'}>{busy?'Revalidando…':'Revalidar mi catálogo'}</button></>:<><p className="mt-3 text-sm leading-6 text-[#655B56]">Necesitamos comprobar la autorización anterior y el alcance de tu cuenta antes de recuperar tu catálogo. Tu cuenta y código se conservan. Actualizá el estado; si persiste, contactá al equipo de ayuda.</p><button type="button" disabled={busy} onClick={reload} className={primary+' mt-4'}>Actualizar estado</button></>}</>}
    {stage==='registered'&&<><p role="status" className="mt-3 text-sm font-semibold text-[#294A38]">Tu solicitud de afiliación está registrada para Flor.</p><p className="mt-2 text-sm leading-6 text-[#655B56]">No hace falta enviarla otra vez. Actualizá para comprobar el estado de tu conexión.</p><button type="button" onClick={reload} className={primary+' mt-4'}>Actualizar estado</button></>}
    {stage==='inactive'&&<p role="status" className="mt-3 text-sm leading-6 text-[#655B56]">Tu conexión está guardada. Tu acceso actual no habilita nuevas compras desde el catálogo; podés retirarla desde las opciones.</p>}
    {stage==='unavailable'&&<><p className="mt-3 text-sm leading-6 text-[#655B56]">Tu cuenta de Whop está conectada, pero todavía no pudimos comprobar el estado de tu afiliación. Conectar tu cuenta no envía la solicitud a Flor. Actualizá el estado o contactá al equipo.</p><button type="button" onClick={reload} className={primary+' mt-4'}>Actualizar estado</button></>}
    {stage==='error'&&<div role="alert" className="mt-4 rounded-xl bg-[#F4EFEA] p-4 text-sm leading-6 text-[#294A38]"><p>{message||'No pudimos comprobar la vinculación. Actualizá el estado antes de continuar.'}</p>{(pending||requested||staleShowcase)&&<p className="mt-2">Tu conexión se conserva. No envíes otra solicitud ni crees otra cuenta.</p>}<button type="button" className={primary+' mt-4'} onClick={reload}>Actualizar estado</button></div>}
    {stage!=='error'&&message&&!(stage==='catalog-unavailable'&&message==='¡Tu catálogo ya está listo para compartir!')&&<p role="status" className="mt-3 text-sm leading-6 text-[#294A38]">{message}</p>}
    {assistance&&<details className="mt-5 border-t border-[#E7DDD5]"><summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-[#655B56]">¿Necesitás ayuda? Opciones de vinculación</summary>
     {fallback&&<details className="rounded-xl border border-[#E7DDD5] px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-[#655B56]">Vinculación anterior con un enlace (opcional)</summary>{manualLinkForm}</details>}
     {withdrawal&&<div className="mt-2">{withdrawal}</div>}
     {pilot&&<div className="mt-2">{pilot}</div>}
    </details>}
   </div>
  </section>
 }
 return <section aria-labelledby="conexion-whop-titulo" className="mx-auto min-w-0 max-w-3xl px-5 pb-8 sm:px-8">
  <div className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
   <h2 id="conexion-whop-titulo" className="font-serif text-2xl">Un enlace para tu catálogo.</h2>
   <p className="mt-2 text-sm leading-6 text-[#655B56]">Pegá un enlace de afiliación de MujerBlack. Usaremos tu código en los productos autorizados de tu catálogo.</p>
   <ol aria-label="Vinculación de tu catálogo" className="mt-4 grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
    {['Tu enlace','Revisión de Flor','Tu catálogo'].map((label,index)=><li key={label} aria-current={step===index?'step':undefined} className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-xs leading-5 break-words min-[380px]:block min-[380px]:px-2 sm:px-3 ${index<=step?'border-[#EC9BB6] bg-[#F4CAD8] text-[#294A38]':'border-[#E7DDD5] bg-[#FAF7F3] text-[#655B56]'}`}><span className="block shrink-0 font-semibold">{index+1}</span><span className="min-w-0 break-words">{label}</span></li>)}
   </ol>
   {!active&&r&&r.state!=='retirada'&&<p role="status" className="mt-4 text-sm leading-6 text-[#655B56]">Tu conexión está guardada. Tu acceso actual no habilita nuevas compras desde el catálogo; podés retirar la conexión.</p>}
   {active&&r&&r.state!=='retirada'&&<div role="status" className={`mt-4 rounded-xl border p-4 text-sm leading-6 ${reviewed?'border-[#294A38] bg-[#FAF7F3] text-[#294A38]':'border-[#EC9BB6] bg-[#F4CAD8] text-[#294A38]'}`}>
    <p className="font-semibold">{reviewed?'Conexión aprobada por Flor.':pending?'Flor está revisando tu enlace.':'Revisá tu enlace de Whop.'}</p>
    <p>{reviewed?'Tu código queda asociado a los productos autorizados.':pending?'Cuando se complete la revisión, podrás compartir tu catálogo con tu código.':'Podés enviar otro enlace de tu cuenta para una nueva revisión.'}</p>
   </div>}
   {active&&(!r||r.state==='rechazada'||r.state==='retirada')&&manualLinkForm}
   {catalog}{pilot&&<div className="mt-3">{pilot}</div>}{withdrawal&&<div className="mt-3">{withdrawal}</div>}
   {message&&<p role={blocked?'alert':'status'} className="mt-3 text-sm leading-6 text-[#294A38]">{message}</p>}
   {blocked&&<button type="button" className="mt-2 min-h-11 text-sm font-medium text-[#294A38] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]" onClick={reload}>Actualizar</button>}
  </div>
 </section>
}
