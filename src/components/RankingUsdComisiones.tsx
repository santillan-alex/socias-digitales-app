'use client'
import { useEffect,useRef,useState } from 'react'
import { useRouter } from 'next/navigation'
import { netMinorFromDecimal } from '@/lib/ranking-pilot'
import { esVentaRankingUsd,hoyArgentina,RANKING_USD_MIN_DATE,type VentaRankingUsd } from '@/lib/ranking-usd'
const etiquetas={pending:'En revisión',approved:'Aprobada',rejected:'Rechazada',reversed:'Revertida'} as const
const boton='inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60'
const secundario='inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 py-2.5 text-sm font-medium text-[#294A38] disabled:opacity-60'
const campo='mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white p-3 text-base'
const usd=(minor:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'USD'}).format(minor/100)
type Revision={id:string;action:'approved'|'rejected'|'reversed'}
export default function RankingUsdComisiones({admin=false}:{admin?:boolean}){
 const router=useRouter(),[ventas,setVentas]=useState<VentaRankingUsd[]|null>(null),[error,setError]=useState(''),[aviso,setAviso]=useState(''),[busy,setBusy]=useState(false),[congelado,setCongelado]=useState(false)
 const [revision,setRevision]=useState<Revision|null>(null),[verified,setVerified]=useState(''),[referencia,setReferencia]=useState(''),[confirmada,setConfirmada]=useState(false)
 const lock=useRef(false),intento=useRef<FormData|null>(null),formulario=useRef<HTMLFormElement|null>(null)
 async function cargar(){
  const r=await fetch('/api/ranking-usd',{cache:'no-store',signal:AbortSignal.timeout(15_000)}),body=await r.json()
  if(!r.ok||body.admin!==admin||!Array.isArray(body.ventas)||!body.ventas.every(esVentaRankingUsd))throw new Error(body.error||'No pudimos comprobar las comisiones.')
  setVentas(body.ventas);return body.ventas as VentaRankingUsd[]
 }
 useEffect(()=>{
  let activo=true
  const controller=new AbortController()
  void fetch('/api/ranking-usd',{cache:'no-store',signal:controller.signal}).then(async r=>{
   const body=await r.json();if(!r.ok||body.admin!==admin||!Array.isArray(body.ventas)||!body.ventas.every(esVentaRankingUsd))throw Error(body.error||'No pudimos comprobar las comisiones.')
   if(activo)setVentas(body.ventas)
  }).catch(e=>{if(activo)setError(e instanceof Error?e.message:'No pudimos comprobar las comisiones.')})
  return()=>{activo=false;controller.abort()}
 },[admin])
 async function actualizar(){
  if(lock.current)return
  lock.current=true;setBusy(true);setError('');setAviso('')
  try{await cargar();router.refresh()}catch(e){setError(e instanceof Error?e.message:'No pudimos comprobar las comisiones.')}
  finally{lock.current=false;setBusy(false)}
 }
 async function presentar(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(lock.current)return
  if(!intento.current){const form=new FormData(event.currentTarget);form.set('id',crypto.randomUUID());intento.current=form;setCongelado(true)}
  lock.current=true;setBusy(true);setError('');setAviso('')
  try{
   const body=intento.current!,r=await fetch('/api/ranking-usd',{method:'POST',body,signal:AbortSignal.timeout(30_000)}),result=await r.json()
   if(!r.ok){if([400,413,415,422].includes(r.status)){intento.current=null;setCongelado(false)}throw Error(result.error||'No pudimos confirmar el envío.')}
   if(result.ok!==true||!esVentaRankingUsd(result.venta)||result.venta.id!==body.get('id'))throw Error('No pudimos comprobar el envío. Reintentá con los mismos datos.')
   setAviso(result.venta.state==='pending'?'Comisión enviada. Flor debe revisar el comprobante.':'Comisión ya registrada; revisá su estado.')
   intento.current=null;setCongelado(false);formulario.current?.reset();router.refresh()
   try{await cargar()}catch{setVentas(null);setError('La comisión quedó registrada, pero falta comprobar el historial actualizado.')}
  }catch(e){setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'No pudimos confirmar el envío. Reintentá con los mismos datos.')}
  finally{lock.current=false;setBusy(false)}
 }
 async function revisar(event:React.FormEvent){
  event.preventDefault();if(!revision||!confirmada||lock.current)return
  lock.current=true;setBusy(true);setError('');setAviso('')
  try{
   const r=await fetch('/api/ranking-usd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...revision,verified:revision.action==='approved'?verified:null,reference:revision.action==='approved'?referencia:null,confirmed:true}),signal:AbortSignal.timeout(15_000)}),result=await r.json()
   if(!r.ok||result.ok!==true||!esVentaRankingUsd(result.venta)||result.venta.id!==revision.id||result.venta.state!==revision.action||(revision.action==='approved'&&result.venta.verified_usd_cents!==netMinorFromDecimal(verified)))throw Error(result.error||'No pudimos confirmar la revisión. Revisá el estado antes de repetir.')
   setAviso('Revisión guardada.');setRevision(null);setVerified('');setReferencia('');setConfirmada(false);router.refresh()
   try{await cargar()}catch{setVentas(null);setError('La revisión quedó guardada, pero falta comprobar el historial actualizado.')}
  }catch(e){setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'No pudimos confirmar la revisión. Actualizá antes de repetir.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <section aria-label={admin?'Comisiones verificadas de afiliadas':'Mis ventas verificadas'} className="mt-7 border-t border-[#E7DDD5] pt-6">
  <h3 className="font-serif text-xl font-semibold">{admin?'Verificar comisiones':'Mis ventas'}</h3>
  <p className="mt-2 text-sm leading-6 text-[#655B56]">{admin?'Revisá el comprobante y acreditá únicamente la comisión neta individual verificada en USD.':'Cargá una comisión individual en USD. Flor verificará tu comprobante antes de acreditar puntos. Cada USD verificado equivale a un punto.'}</p>
  {error&&<div role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-4 text-sm"><p>{error}</p><button type="button" className={secundario+' mt-2'} onClick={actualizar} disabled={busy}>Comprobar estado</button></div>}
  {aviso&&<p role="status" className="mt-4 rounded-xl bg-[#F4EFEA] p-3 text-sm">{aviso}</p>}
  {!ventas?<p role="status" className="mt-4 text-sm">{error?'Historial sin comprobar.':'Comprobando comisiones…'}</p>:<>
   {!admin&&<>
    <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#F4EFEA] p-3"><p className="text-xs text-[#655B56]">Ventas aprobadas</p><p className="mt-1 text-xl font-medium">{ventas.filter(v=>v.state==='approved').length}</p></div><div className="rounded-xl bg-[#F4EFEA] p-3"><p className="text-xs text-[#655B56]">En revisión</p><p className="mt-1 text-xl font-medium">{ventas.filter(v=>v.state==='pending').length}</p></div></div>
    <form ref={formulario} onSubmit={presentar} className="mt-5 space-y-4">
     <fieldset disabled={busy||congelado} className="space-y-3">
      <legend className="font-medium">Registrar una comisión</legend>
      <label className="block text-sm">Fecha de la comisión<input className={campo} name="commission_date" type="date" min={RANKING_USD_MIN_DATE} max={hoyArgentina()} required/></label>
      <label className="block text-sm">Plataforma o emisor<input className={campo} name="issuer" maxLength={60} pattern="[A-Za-z0-9][A-Za-z0-9\-]{0,59}" placeholder="ej. tienda-digital" required/></label>
      <label className="block text-sm">Referencia de transacción<input className={campo} name="reference" minLength={3} maxLength={128} placeholder="ID de la operación" required/><span className="mt-1 block text-xs text-[#655B56]">No incluyas nombres, emails ni datos de compradores.</span></label>
      <label className="block text-sm">Comisión neta (USD)<input className={campo} name="commission" inputMode="decimal" placeholder="Ej. 25,50" required/></label>
      <label className="block text-sm">Comprobante (hasta 3 MB)<input className={campo} name="proof" type="file" accept="image/png,image/jpeg,image/webp" required/><span className="mt-1 block text-xs text-[#655B56]">Ocultá los datos personales del comprador y dejá visibles la fecha, la operación, la moneda y la comisión.</span></label>
     </fieldset>
     <div className="flex flex-wrap gap-2"><button type="submit" className={boton} disabled={busy}>{busy?'Enviando…':congelado?'Reintentar el mismo envío':'Enviar a revisión'}</button>{congelado&&<button type="button" className={secundario} disabled={busy} onClick={()=>{intento.current=null;setCongelado(false);setError('Revisá el historial antes de presentar nuevamente la misma comisión.')}}>Editar datos</button>}</div>
    </form>
   </>}
   <h4 className="mt-6 text-sm font-medium">{admin?'Solicitudes e historial':'Tu historial'}</h4>
   {ventas.length===0?<p className="mt-2 text-sm text-[#655B56]">Todavía no hay comisiones registradas.</p>:<ul className="mt-3 divide-y divide-[#E7DDD5]">{ventas.map(row=><li key={row.id} className="space-y-2 py-3 text-sm"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium break-words">{admin&&row.nombre?row.nombre+' · ':''}{row.issuer}</p><p className="text-xs text-[#655B56]">{row.commission_date.split('-').reverse().join('/')} · Declarada {usd(row.claimed_usd_cents)}</p>{row.verified_usd_cents!==null&&<p className="text-xs text-[#655B56]">Verificada {usd(row.verified_usd_cents)}</p>}</div><span className="font-medium text-[#294A38]">{etiquetas[row.state]}</span></div>
    <div className="flex flex-wrap gap-2"><a className={secundario} href={`/api/ranking-usd/${row.id}/proof`} target="_blank" rel="noopener noreferrer">Ver comprobante</a>{admin&&row.state==='pending'&&<><button type="button" disabled={busy} className={boton} onClick={()=>{setRevision({id:row.id,action:'approved'});setVerified('');setReferencia('');setConfirmada(false)}}>Aprobar</button><button type="button" disabled={busy} className={secundario} onClick={()=>{setRevision({id:row.id,action:'rejected'});setVerified('');setReferencia('');setConfirmada(false)}}>Rechazar</button></>}{admin&&row.state==='approved'&&<button type="button" className={secundario} disabled={busy} onClick={()=>{setRevision({id:row.id,action:'reversed'});setVerified('');setReferencia('');setConfirmada(false)}}>Revertir puntos</button>}</div>
   </li>)}</ul>}
  </>}
  {admin&&revision&&<form onSubmit={revisar} className="mt-5 space-y-3 rounded-xl border border-[#E7DDD5] p-4">
   <h4 className="font-medium">{revision.action==='approved'?'Aprobar comisión':revision.action==='rejected'?'Rechazar comisión':'Revertir puntos acreditados'}</h4>
   {revision.action==='approved'&&<label className="block text-sm">Referencia leída del comprobante<input className={campo} value={referencia} onChange={e=>{setReferencia(e.target.value);setConfirmada(false)}} maxLength={128} placeholder="ID de la operación, sin datos personales" required/></label>}
   {revision.action==='approved'&&<label className="block text-sm">Comisión neta verificada en USD<input className={campo} value={verified} onChange={e=>{setVerified(e.target.value);setConfirmada(false)}} inputMode="decimal" placeholder="Leé el importe del comprobante" required/></label>}
   <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmada} onChange={e=>setConfirmada(e.target.checked)} className="mt-1 h-5 w-5 shrink-0"/>{revision.action==='approved'?'Confirmo que la comisión corresponde a una operación individual en USD y que verifiqué el comprobante.':'Confirmo esta decisión.'}</label>
   <div className="flex flex-wrap gap-2"><button className={boton} disabled={busy||!confirmada||(revision.action==='approved'&&(!verified||!referencia))} type="submit">Confirmar decisión</button><button className={secundario} type="button" disabled={busy} onClick={()=>setRevision(null)}>Cancelar</button></div>
  </form>}
 </section>
}
