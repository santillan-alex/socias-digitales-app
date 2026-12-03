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
  case 'whop_incomplete':return 'Whop no devolvió todos los datos necesarios para comprobar tu afiliación. Volvé a comprobar más tarde.'
  case 'whop_invalid_binding':return 'Los datos de afiliación de Whop no coinciden con el producto de tu enlace. Revisá el enlace o elegí otro producto de MujerBlack.'
  case 'whop_affiliation_unverified':return 'No pudimos volver a confirmar tu afiliación activa en Whop. Revisá su estado y volvé a comprobar.'
  case 'reference_stale':return 'Tu enlace no coincide con el catálogo vigente. Retirá la conexión y pegá tu enlace personal de otro producto de MujerBlack.'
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

type Props={initial:SingleCodeRecord|null;products?:Array<{id:string;name:string}>;enabled:boolean;eligible:boolean;pilotAvailable?:boolean;catalogoUrl?:string;automatic?:boolean;whopAvailable?:boolean;whopConnected?:boolean;initialVerified?:boolean;merchantAvailable?:boolean;merchantRequested?:boolean}
export default function SingleCodeOwner({initial,enabled,eligible,pilotAvailable=false,catalogoUrl,automatic=false,whopAvailable=false,whopConnected=false,initialVerified=false,merchantAvailable=false,merchantRequested=false}:Props){
 const [r,setR]=useState(initial),[reference,setReference]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[message,setMessage]=useState('')
 const [copying,setCopying]=useState(false),[copy,setCopy]=useState<{text:string;error:boolean}|null>(null)
 const [verified,setVerified]=useState(initialVerified)
 const [requested,setRequested]=useState(merchantRequested),[requestConsent,setRequestConsent]=useState(false)
 const lock=useRef(false),copyLock=useRef(false),copySequence=useRef(0),requestAttempts=useRef(new Set<number|null>())
 const parsed=parseSingleReferenceInput(reference),valid=!!parsed&&parsed.reference.startsWith('https://whop.com/mujerblack/')
 const reviewed=r?.state==='revisada'&&(!automatic||verified),pending=r?.state==='pendiente'||automatic&&r?.state==='revisada'&&!verified,step=reviewed?2:pending?1:0,path=catalogoPersonalPath(catalogoUrl)
 const active=enabled&&eligible
 const merchantIntake=automatic&&active&&whopConnected&&merchantAvailable&&!requested&&!reviewed&&(!r||r.state==='pendiente'||r.state==='rechazada'||r.state==='retirada')

 async function save(action:'submit'|'withdraw'){
  if(lock.current||blocked||action==='submit'&&(!active||!valid||!consent)||action==='withdraw'&&!r)return
  lock.current=true;copySequence.current++;setCopy(null);setBusy(true);setMessage('')
  try{
   const input=action==='submit'?{action,expected:r?.revision??null,consentVersion:2,reference:parsed!.reference}:{action,expected:r!.revision}
   const response=await fetch('/api/whop-single-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',signal:AbortSignal.timeout(automatic?60000:12000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const diagnostic=automatic&&action==='submit'?mensajeDiagnosticoWhop(d.diagnostic):null
   if(!response.ok&&diagnostic){setBlocked(true);setMessage(diagnostic);return}
   const revision=r?.revision??0,autoApproved=automatic&&d.diagnostic==='connection_verified'&&action==='submit'&&next?.state==='revisada'&&next.revision===revision+2&&next.reference?.reference===parsed?.reference&&next.binding?.code===parsed?.code
   if(!response.ok||!next||!autoApproved&&(next.revision!==revision+1||next.state!==(action==='submit'?'pendiente':'retirada')))throw Error()
   setR(next);setVerified(autoApproved);setReference('');setConsent(false);if(action==='withdraw'){setRequested(false);setRequestConsent(false)}setMessage(action==='withdraw'?'Conexión retirada.':autoApproved?'¡Tu catálogo ya está listo para compartir!':automatic?(diagnostic??'Tu enlace quedó guardado. Comprobá tu afiliación en Whop para continuar.'):'Enlace enviado. Flor revisará tu conexión.')
  }catch{setBlocked(true);setMessage('No pudimos comprobar el cambio. Actualizá antes de reintentar.')}
  finally{lock.current=false;setBusy(false)}
 }

 async function solicitarAfiliacion(){
  const expected=r?.revision??null
  if(lock.current||blocked||requestAttempts.current.has(expected)||!merchantIntake||!requestConsent)return
  requestAttempts.current.add(expected);lock.current=true;setBusy(true);setMessage('')
  try{
   const response=await fetch('/api/whop-reto-merchant-approval/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expected,consentVersion:1}),cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const revision=r?.revision??0,diagnostic=mensajeDiagnosticoWhop(d.diagnostic)
   const ref=next?.reference&&parseSingleReferenceInput(next.reference.reference)
   if(!response.ok||d.merchantRequested!==true||!next||!ref||ref.code!==next.reference?.code||!next.ownerId||r&&next.ownerId!==r.ownerId||r?.state==='pendiente'&&(r.reference?.code!==ref.code||r.reference?.reference!==ref.reference))throw Error()
   const confirmed=next.state==='revisada'&&d.diagnostic==='connection_verified'&&next.binding?.code===ref.code&&next.revision>=revision+1&&next.revision<=revision+2
   if(!confirmed&&(next.state!=='pendiente'||next.revision!==revision+(r?.state==='pendiente'?0:1)))throw Error()
   setR(next);setVerified(confirmed);setRequested(true);setRequestConsent(false);setMessage(confirmed?'¡Tu catálogo ya está listo para compartir!':diagnostic??'Solicitud guardada. Flor puede confirmar tu afiliación en Whop una única vez.')
  }catch{setBlocked(true);setMessage('No pudimos confirmar tu solicitud. Actualizá antes de enviarla nuevamente.')}
  finally{lock.current=false;setBusy(false)}
 }

 async function comprobar(){
  if(lock.current||blocked||!automatic||!active||!pending)return
  lock.current=true;setBusy(true);setMessage('')
  try{const response=await fetch('/api/whop-single-code/reverify',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(60000)}),d=await response.json(),next=d.record as SingleCodeRecord
   const diagnostic=mensajeDiagnosticoWhop(d.diagnostic)
   if(!response.ok&&diagnostic){setBlocked(true);setMessage(diagnostic);return}
   if(!response.ok||!next||next.ownerId!==r?.ownerId||next.state!=='pendiente'&&next.state!=='revisada'||next.revision!==r.revision+(r.state==='pendiente'&&next.state==='revisada'?1:0))throw Error()
   const confirmed=next.state==='revisada'&&d.diagnostic==='connection_verified'
   setR(next);setVerified(confirmed);setMessage(confirmed?'¡Tu catálogo ya está listo para compartir!':diagnostic??'Tu vinculación todavía no se pudo confirmar. Revisá tu cuenta y tu afiliación en Whop.')
  }catch{setBlocked(true);setMessage('No pudimos comprobar la vinculación. Actualizá antes de reintentar.')}finally{lock.current=false;setBusy(false)}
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
     <label className="flex min-h-11 items-start gap-3 py-2 text-sm leading-6"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Declaro que el enlace pertenece a mi cuenta Whop. Autorizo a Flor a comprobar mi afiliación y a Socias a publicar los enlaces de los productos autorizados con mi código. Puedo retirar esta autorización.</label>
    </fieldset>
    <button type="submit" disabled={busy||blocked||!valid||!consent} className="min-h-11 w-full rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] sm:w-auto">{busy?'Comprobando…':automatic?'Activar mi catálogo':'Enviar a Flor'}</button>
    <p className="text-sm leading-6 text-[#655B56]">¿Todavía no tenés tu enlace? <a href="https://whop.com/affiliates/buyers/marketplace/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-[#294A38] underline">Buscar MujerBlack en Whop</a>.</p>
   </form>
 return <section aria-labelledby="conexion-whop-titulo" className="mx-auto min-w-0 max-w-3xl px-5 pb-8 sm:px-8">
  <div className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
   <h2 id="conexion-whop-titulo" className="font-serif text-2xl">{automatic?'Tu afiliación, tu catálogo.':'Un enlace para tu catálogo.'}</h2>
   <p className="mt-2 text-sm leading-6 text-[#655B56]">{automatic?'Conectá tu cuenta Whop y activá tu afiliación. No necesitás copiar los enlaces de los productos.':'Pegá un enlace de afiliación de MujerBlack. Usaremos tu código en los productos autorizados de tu catálogo.'}</p>
   <ol aria-label="Vinculación de tu catálogo" className="mt-4 grid grid-cols-3 gap-2">
    {[automatic?'Tu cuenta':'Tu enlace',automatic?'Verificación Whop':'Revisión de Flor','Tu catálogo'].map((label,index)=><li key={label} aria-current={step===index?'step':undefined} className={`min-w-0 rounded-xl border px-3 py-3 text-xs leading-5 ${index<=step?'border-[#EC9BB6] bg-[#F4CAD8] text-[#294A38]':'border-[#E7DDD5] bg-[#FAF7F3] text-[#655B56]'}`}><span className="block font-semibold">{index+1}</span>{label}</li>)}
   </ol>
   {automatic&&active&&<div className="mt-5 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-4"><p className="text-sm font-semibold text-[#294A38]">{whopConnected?'Cuenta Whop conectada':'Conectá tu cuenta Whop'}</p><p className="mt-2 text-sm leading-6 text-[#655B56]">{whopConnected?(merchantAvailable?'Verificaremos tu identidad y afiliación con esta cuenta.':'Verificaremos que tu enlace pertenezca a esta cuenta.'):'Iniciá sesión en Whop y autorizá la conexión para verificar tu cuenta.'}</p>{!whopConnected&&<form action="/api/whop/connect" method="post"><button type="submit" disabled={!whopAvailable||busy||blocked} className="mt-3 min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">Conectar Whop</button>{!whopAvailable&&<p role="status" className="mt-2 text-sm text-[#655B56]">La conexión con Whop no está disponible en este momento.</p>}</form>}</div>}
   {!active&&r&&r.state!=='retirada'&&<p role="status" className="mt-4 text-sm leading-6 text-[#655B56]">Tu conexión está guardada. Tu acceso actual no habilita nuevas compras desde el catálogo; podés retirar la conexión.</p>}
   {active&&r&&r.state!=='retirada'&&<div role="status" className={`mt-4 rounded-xl border p-4 text-sm leading-6 ${reviewed?'border-[#294A38] bg-[#FAF7F3] text-[#294A38]':'border-[#EC9BB6] bg-[#F4CAD8] text-[#294A38]'}`}>
    <p className="font-semibold">{reviewed?(automatic?'Vinculación verificada.':'Conexión aprobada por Flor.'):pending?(automatic?(requested?'Tu solicitud de afiliación está registrada.':'Completá la conexión de tu cuenta.'):'Flor está revisando tu enlace.'):'Revisá tu enlace de Whop.'}</p>
    <p>{reviewed?'Tu código queda asociado a los productos autorizados.':pending?(automatic?(requested?'Si Whop todavía no tiene tu afiliación activa, Flor confirmará el alta una única vez. Después, comprobá tu vinculación para activar el catálogo y el Reto.':'Al confirmar tu cuenta y afiliación, se activa tu catálogo automáticamente.'):'Cuando se complete la revisión, podrás compartir tu catálogo con tu código.'):'Podés enviar otro enlace de tu cuenta para una nueva revisión.'}</p>
   </div>}
   {automatic&&active&&pending&&<button type="button" disabled={busy||blocked||!whopConnected} onClick={()=>void comprobar()} className="mt-3 min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?'Comprobando…':'Comprobar vinculación'}</button>}
   {active&&(!automatic||whopConnected)&&(!r||r.state==='rechazada'||r.state==='retirada')&&(automatic&&merchantAvailable?<details className="mt-5 rounded-xl border border-[#E7DDD5] px-4"><summary className="cursor-pointer py-3 text-sm font-medium text-[#655B56]">Vinculación anterior con un enlace (opcional)</summary>{manualLinkForm}</details>:manualLinkForm)}
   {merchantIntake&&<div className="mt-5 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-4">
    <h3 className="text-sm font-semibold text-[#294A38]">Solicitá tu afiliación a MujerBlack</h3>
    <p className="mt-2 text-sm leading-6 text-[#655B56]">Si ya estás afiliada, verificamos tu cuenta. Si falta el alta, Flor la confirma una única vez.</p>
    <label className="mt-3 flex min-h-11 items-start gap-3 py-2 text-sm leading-6"><input type="checkbox" className="mt-1" checked={requestConsent} disabled={busy||blocked} onChange={e=>setRequestConsent(e.target.checked)}/>Autorizo a Flor a solicitar mi afiliación a MujerBlack con la cuenta Whop que conecté, bajo las condiciones vigentes del negocio, y a Socias a publicar los enlaces autorizados con mi código. Puedo retirar esta autorización.</label>
    <button type="button" disabled={busy||blocked||!requestConsent} onClick={()=>void solicitarAfiliacion()} className="mt-2 min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{busy?'Comprobando…':'Solicitar mi afiliación'}</button>
   </div>}
   {active&&reviewed&&path&&<div className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] p-4">
    <p className="text-sm font-semibold text-[#294A38]">Tu catálogo personal</p>
    <div className="mt-3 flex flex-wrap gap-3"><a href={path} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Ver mi catálogo</a><button type="button" disabled={copying||busy||blocked} onClick={()=>void copiar()} className="min-h-11 rounded-full border border-[#D8CFC8] px-5 py-3 text-sm font-semibold text-[#294A38] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{copying?'Copiando…':copy&&!copy.error?'Copiado':'Copiar enlace'}</button></div>
    <div className="mt-3"><a href="https://www.andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline underline-offset-4">Cotizar envío en Andreani</a></div>
    {copy&&<p role={copy.error?'alert':'status'} className="mt-3 text-sm leading-6 text-[#294A38]">{copy.text}</p>}
   </div>}
   {pilotAvailable&&(reviewed||pending)&&<a href="/afiliadas/catalogo-personal/whop-piloto" className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 text-sm">Ver referencias de prueba</a>}
   {r&&r.state!=='retirada'&&<button type="button" disabled={busy||blocked} onClick={()=>void save('withdraw')} className="mt-3 min-h-11 text-sm font-medium text-[#294A38] underline disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Retirar conexión</button>}
   {message&&<p role={blocked?'alert':'status'} className="mt-3 text-sm leading-6 text-[#294A38]">{message}</p>}
   {blocked&&<button type="button" className="mt-2 min-h-11 text-sm font-medium text-[#294A38] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]" onClick={()=>window.location.reload()}>Actualizar</button>}
  </div>
 </section>
}
