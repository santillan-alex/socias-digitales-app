'use client'
import {useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import RetoUpload from './RetoUpload'
type Member={id:string;nombre:string;estado:string;email:string;confirmada:boolean}
type Class={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;tieneVideo:boolean}
const btn='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
const input='mt-1 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-4 py-3 text-base'
async function api(body:Record<string,unknown>){
 const res=await fetch('/api/admin/reto-diciembre',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json();if(!res.ok)throw new Error(data.error||'No pudimos confirmar los cambios.');return data
}
export default function RetoAdmin({miembros,clases}:{miembros:Member[];clases:Class[]}){
 const router=useRouter();const lock=useRef(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[edicion,setEdicion]=useState<Class|null>(null)
 const [titulo,setTitulo]=useState(''),[descripcion,setDescripcion]=useState(''),[orden,setOrden]=useState('0')
 async function accion(body:Record<string,unknown>,limpiar=false){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('')
  try{await api(body);setNotice('Cambio confirmado.');if(limpiar){setEdicion(null);setTitulo('');setDescripcion('');setOrden('0')}router.refresh()}
  catch(cause){setError(cause instanceof Error?cause.message:'Revisá los cambios.')}finally{lock.current=false;setBusy(false)}
 }
 function editar(c:Class){setEdicion(c);setTitulo(c.titulo);setDescripcion(c.descripcion);setOrden(String(c.orden));setNotice('');setError('')}
 return <main className="min-w-0 px-5 py-7 sm:px-8 lg:px-10">
 <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Panel de Flor</p><h1 className="mt-2 font-serif text-4xl">Reto Diciembre.</h1>
 <p className="mt-3 text-sm leading-6 text-[#655B56]">Inscripciones de esta edición y clases independientes de la formación general.</p>
 <label className="mt-6 block text-sm font-medium">Enlace de inscripción<input readOnly className={input} value="https://app.sociasdigitales.com/registro/reto-diciembre" onFocus={e=>e.currentTarget.select()}/></label>
 {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-4 text-sm text-[#7C1D2A]">{error}</p>}
 {notice&&<p role="status" className="mt-4 text-sm text-[#294A38]">{notice}</p>}
 <section className="mt-8"><h2 className="font-serif text-2xl">Inscripciones</h2><p className="mt-2 text-sm text-[#655B56]">Aprobar o retirar el acceso afecta únicamente este Reto.</p>
 {!miembros.length?<p className="mt-4 text-sm">No hay solicitudes.</p>:<ul className="mt-4 divide-y divide-[#E7DDD5]">{miembros.map(m=><li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><strong className="break-words text-sm">{m.nombre}</strong><p className="break-all text-sm text-[#655B56]">{m.email}</p><p className="text-sm text-[#655B56]">{m.estado==='pendiente'?'Pendiente':m.estado==='aprobada'?'Aprobada':'Revocada'}</p></div>
 {m.estado==='pendiente'&&<button className={btn} disabled={busy||!m.confirmada} onClick={()=>accion({action:'aprobar',id:m.id})}>Aprobar</button>}
 {m.estado==='aprobada'&&<button className="min-h-11 text-sm text-[#7C1D2A] underline" disabled={busy} onClick={()=>{if(window.confirm('¿Retirar el acceso a esta edición?'))void accion({action:'revocar',id:m.id})}}>Retirar acceso</button>}</li>)}</ul>}
 </section>
 <section className="mt-8 border-t border-[#E7DDD5] pt-7"><h2 className="font-serif text-2xl">{edicion?'Editar ficha':'Nueva clase'}</h2>
 <form className="mt-4 grid max-w-xl gap-3" onSubmit={e=>{e.preventDefault();void accion({action:edicion?'editar':'crear',...(edicion?{id:edicion.id}:{}),titulo,descripcion,orden:Number(orden)},true)}}>
 <label className="text-sm font-medium">Título<input required maxLength={180} className={input} value={titulo} onChange={e=>setTitulo(e.target.value)}/></label>
 <label className="text-sm font-medium">Descripción<textarea maxLength={3000} className={input} value={descripcion} onChange={e=>setDescripcion(e.target.value)}/></label>
 <label className="text-sm font-medium">Orden<input required type="number" min={0} max={9999} className={input} value={orden} onChange={e=>setOrden(e.target.value)}/></label>
 <button className={btn} disabled={busy}>{busy?'Guardando…':'Guardar ficha'}</button>
 </form>
 <div className="mt-6 grid gap-4 sm:grid-cols-2">{clases.map(c=><article key={c.id} className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><p className="text-xs font-semibold text-[#655B56]">{c.activo?'Publicada':'Borrador'} · Orden {c.orden}</p><h3 className="mt-2 break-words font-serif text-2xl">{c.titulo}</h3>
 <div className="mt-4 flex flex-wrap gap-3"><button className="min-h-11 text-sm text-[#294A38] underline" disabled={busy} onClick={()=>editar(c)}>Editar</button>
 <button className={btn} disabled={busy||(!c.activo&&!c.tieneVideo)} onClick={()=>accion({action:c.activo?'retirar':'publicar',id:c.id})}>{c.activo?'Retirar publicación':'Publicar'}</button></div>
 <RetoUpload claseId={c.id} tieneVideo={c.tieneVideo} onUploaded={()=>router.refresh()}/></article>)}</div>
 </section></main>
}
