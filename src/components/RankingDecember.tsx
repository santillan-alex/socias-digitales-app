'use client'
import { useEffect,useRef,useState } from 'react'
import type { RankingCandidate,RankingSale } from '@/lib/ranking-december'
import { netMinorFromDecimal } from '@/lib/ranking-pilot'

type Summary={points:string;position:number;owner_id?:string}
type View={admin:boolean;rate:number|null;open:boolean;sales:RankingSale[];candidates:RankingCandidate[];ranking:Summary[]}
type Command={action:'configure';rate:number;confirmed:true}|{action:'submit'|'approved'|'rejected'|'reversed';id:string;confirmed:true}
const labels={pending:'Pendiente',approved:'Aprobada',rejected:'Rechazada',reversed:'Revertida'} as const
const operations={submit:'Enviar a revisión',approved:'Aprobar',rejected:'Rechazar',reversed:'Revertir'} as const
const fmt=(minor:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'USD'}).format(minor/100)
const points=(raw:string)=>{ const n=BigInt(raw);return (n/BigInt(100)).toLocaleString('es-AR')+(n%BigInt(100)===BigInt(0)?'':','+String(n%BigInt(100)).padStart(2,'0').replace(/0$/,'')) }
const button='inline-flex min-h-11 rounded-full border border-[#294A38] px-4 py-3 text-sm font-medium text-[#294A38] disabled:opacity-50'
const primary='inline-flex min-h-11 rounded-full bg-[#294A38] px-4 py-3 text-sm font-medium text-white disabled:opacity-50'
export default function RankingDecember({admin=false,names={}}:{admin?:boolean;names?:Record<string,string>}) {
  const [view,setView]=useState<View|null>(null), [error,setError]=useState(''), [notice,setNotice]=useState(''), [busy,setBusy]=useState(false)
  const [rate,setRate]=useState(''),[selected,setSelected]=useState(''),[confirm,setConfirm]=useState(false),[review,setReview]=useState<{action:'approved'|'rejected'|'reversed';id:string}|null>(null)
  const lock=useRef(false), mounted=useRef(false)
  async function load() {
    const response=await fetch('/api/ranking-diciembre',{cache:'no-store'})
    const result=await response.json()
    if(!response.ok||result.admin!==admin)throw new Error(result.error||'No pudimos comprobar el ranking.')
    if(mounted.current)setView(result)
    return result as View
  }
  useEffect(()=>{ mounted.current=true;load().catch(e=>{if(mounted.current)setError(e.message)});return()=>{mounted.current=false} },[]) // eslint-disable-line react-hooks/exhaustive-deps
  async function reload(){if(lock.current)return; lock.current=true;setBusy(true);setError('');setNotice('');try{await load()}catch{setError('No pudimos cargar el ranking.')}finally{lock.current=false;setBusy(false)}}
  async function submit(command:Command){
    if(lock.current)return
    lock.current=true;setBusy(true);setError('');setNotice('')
    try {
      const response=await fetch('/api/ranking-diciembre',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)})
      const body=await response.json()
      const latest=await load()
      if(!response.ok||body.ok!==true)throw new Error(body.error||'No pudimos confirmar el cambio.')
      const saved= command.action==='configure'?latest.rate===command.rate:latest.sales.find(x=>x.id===command.id)?.state===body.state
      if(!saved)throw new Error('No pudimos comprobar el cambio. Actualizá antes de repetir.')
      setNotice(command.action==='configure'?'Regla guardada.':command.action==='submit'?'Solicitud registrada. Flor debe revisar la venta.':'Revisión guardada.')
      setConfirm(false);setSelected('');setReview(null)
    }catch(e){setError(e instanceof Error?e.message:'No pudimos confirmar el cambio. Revisá el estado antes de reintentar.')}
    finally{lock.current=false;setBusy(false)}
  }
  const policyRate=netMinorFromDecimal(rate)
  return <section aria-labelledby="ranking-dic-title" className="mt-8 space-y-5 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
    <header><p className="text-xs uppercase tracking-[.14em] text-[#746A64]">Desafío Socias · Diciembre 2026</p><h2 id="ranking-dic-title" className="mt-2 font-serif text-2xl">Ranking de ventas</h2>
      <p className="mt-2 text-sm leading-6 text-[#655B56]">Puntos por comisión neta individual en USD revisada por Flor. No es una promesa de pago o premio. La clasificación es privada; no se convierte ARS automáticamente.</p></header>
    {error&&<div role="alert" className="space-y-2 rounded-xl bg-[#F4CAD8] p-4 text-sm"><p>{error}</p><button type="button" disabled={busy} onClick={reload} className={button}>Actualizar</button></div>}
    {notice&&<p role="status" className="rounded-xl bg-[#F4EFEA] p-3 text-sm">{notice}</p>}
    {!view?<p role="status">Cargando clasificación…</p>:<>
      {view.rate===null?(admin?<form className="space-y-3" onSubmit={e=>{e.preventDefault();if(policyRate&&policyRate<=10000&&confirm)void submit({action:'configure',rate:policyRate,confirmed:true})}}>
        <label className="block text-sm font-medium">Puntos por USD (de 0,01 a 100)<input value={rate} onChange={e=>{setRate(e.target.value);setConfirm(false)}} inputMode="decimal" className="mt-2 block min-h-11 w-full max-w-sm rounded-xl border border-[#E7DDD5] bg-white p-3" placeholder="Definí la tasa" required /></label>
        <label className="flex items-start gap-3 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>Confirmo que esta regla queda fija para toda la edición de diciembre.</label>
        <button className={primary} type="submit" disabled={busy||!confirm||!policyRate||policyRate>10000}>Guardar regla</button>
      </form>:<p>Flor todavía no publicó la regla de puntos.</p>):<>
        <p className="text-sm"><strong>{points(String(view.rate))} puntos por USD.</strong> Período: 1 al 31 de diciembre, hora Argentina.</p>
        {!admin&&<div className="rounded-xl bg-[#F4EFEA] p-4"><p className="text-sm">Tus puntos aprobados</p><p className="font-serif text-3xl">{view.ranking[0]?points(view.ranking[0].points):'0'}</p>{view.ranking[0]&&<p className="mt-1 text-sm">Puesto privado #{view.ranking[0].position}</p>}</div>}
        {!admin&&view.open&&<form onSubmit={e=>{e.preventDefault();if(selected&&confirm)void submit({action:'submit',id:selected,confirmed:true})}} className="space-y-3">
          <p className="text-sm leading-6">Primero cargá cada venta por separado en Resultados con un comprobante sin datos personales innecesarios. Cuando esté aprobada, elegila acá para que Flor la revise para el ranking.</p>
          <label className="block text-sm">Comprobante de una venta de diciembre<select value={selected} onChange={e=>{setSelected(e.target.value);setConfirm(false)}} className="mt-2 block min-h-11 w-full rounded-xl border border-[#E7DDD5] bg-white p-3"><option value="">Elegí un comprobante</option>{view.candidates.map((c,i)=><option key={c.id} value={c.id}>{fmt(c.net_minor)} · {new Date(c.created_at).toLocaleDateString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'})} · N.º {i+1}</option>)}</select></label>
          <label className="flex items-start gap-3 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>Confirmo que es una única venta de diciembre y su comisión neta en USD.</label>
          <button type="submit" disabled={busy||!selected||!confirm||Boolean(error)} className={primary}>Enviar a revisión</button>
        </form>}
        {!admin&&!view.open&&<p className="text-sm">La recepción de ventas de esta edición no está abierta.</p>}
        {admin&&<div><h3 className="font-medium">Clasificación interna</h3>{view.ranking.length===0?<p className="mt-2 text-sm">Todavía no hay puntos aprobados.</p>:<ol className="mt-3 divide-y divide-[#E7DDD5]">{view.ranking.map(row=><li key={row.owner_id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>#{row.position} · {names[row.owner_id??''] || 'Cuenta registrada'}</span><span className="font-medium">{points(row.points)} puntos</span></li>)}</ol>}</div>}
      </>}
      <div><h3 className="font-medium">{admin?'Ventas a revisar e historial':'Tus solicitudes'}</h3>{view.sales.length===0?<p className="mt-2 text-sm">Todavía no hay solicitudes.</p>:<ul className="mt-3 divide-y divide-[#E7DDD5]">{view.sales.map(s=><li key={s.id} className="space-y-2 py-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><span>{admin&&`${names[s.owner_id??'']||'Cuenta registrada'} · `}{fmt(s.net_minor)}</span><strong>{labels[s.state]}</strong></div>
        {admin&&<div className="flex flex-wrap gap-2"><a href={`/api/resultados/${s.id}/archivo`} target="_blank" rel="noopener noreferrer" className={button}>Ver comprobante</a>{(s.state==='pending'?['approved','rejected'] as const:s.state==='approved'?['reversed'] as const:[]).map(action=><button className={button} type="button" key={action} disabled={busy||Boolean(error)} onClick={()=>{setReview({action,id:s.id});setConfirm(false)}}>{operations[action]}</button>)}</div>}</li>)}</ul>}</div>
      {admin&&review&&<form className="space-y-3 rounded-xl border border-[#E7DDD5] p-4" onSubmit={e=>{e.preventDefault();if(confirm){void submit({...review,confirmed:true})}}}>
        <h3 className="font-medium">{operations[review.action]} solicitud de {fmt(view.sales.find(s=>s.id===review.id)?.net_minor??0)}</h3>
        <label className="flex items-start gap-3 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>{review.action==='approved'?'Verifiqué el comprobante y que corresponde a una venta individual de diciembre por su comisión neta.':'Confirmo esta decisión.'}</label>
        <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>{setReview(null);setConfirm(false)}} disabled={busy}>Cancelar</button><button type="submit" className={primary} disabled={busy||!confirm||Boolean(error)}>Confirmar</button></div>
      </form>}
    </>}
  </section>
}
