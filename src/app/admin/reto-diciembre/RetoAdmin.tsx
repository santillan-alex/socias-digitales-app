'use client'
import {useState,useRef} from 'react'
import {useRouter} from 'next/navigation'
import RetoUpload from './RetoUpload'
import RetoRegistroLink from './RetoRegistroLink'
import RetoWorkflowNav from './RetoWorkflowNav'
import RetoMensajeDiarioAdmin from './RetoMensajeDiarioAdmin'
import {RetoPremiosBadge} from '@/components/reto/RetoPremios'
type Member={id:string;nombre:string;estado:string;email:string;confirmada:boolean|null;encuestaCompleta:boolean|null;cuentaActiva:boolean|null;esPrueba?:boolean;flujoWhop?:boolean;whopEstado?:'pendiente'|'revisada'|'rechazada'|'retirada'|'sin_vincular'|null}
type Class={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;tieneVideo:boolean;tipo?:'bienvenida'|'clase'}
const btn='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-60'
const input='mt-1 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-4 py-3 text-base'
async function api(body:Record<string,unknown>){
 const res=await fetch('/api/admin/reto-diciembre',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json();if(!res.ok)throw new Error(data.error||'No pudimos confirmar los cambios.');return data
}
const datosCompletos=(m:Member)=>m.confirmada===true&&m.encuestaCompleta===true&&m.cuentaActiva===true
const inscripcionConfirmada=(m:Member)=>m.estado!=='revocada'&&m.flujoWhop===true&&datosCompletos(m)&&(m.estado==='pendiente'||m.estado==='aprobada')
export default function RetoAdmin({miembros,clases,aprendizajeHabilitado=false,encuestaRetoActiva=false,inscripcionLibre=false}:{miembros:Member[];clases:Class[];aprendizajeHabilitado?:boolean;encuestaRetoActiva?:boolean;inscripcionLibre?:boolean}){
 const router=useRouter();const lock=useRef(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[edicion,setEdicion]=useState<Class|null>(null)
 const [titulo,setTitulo]=useState(''),[descripcion,setDescripcion]=useState(''),[orden,setOrden]=useState('0')
 const [tipo,setTipo]=useState<'bienvenida'|'clase'>('clase')
 const [busqueda,setBusqueda]=useState(''),[filtro,setFiltro]=useState('todos'),[verPruebas,setVerPruebas]=useState(false)
 const reales=miembros.filter(m=>!m.esPrueba),visibles=miembros.filter(m=>(verPruebas||!m.esPrueba)&&(filtro==='todos'||(filtro==='confirmadas'?inscripcionConfirmada(m):filtro==='por-completar'?m.estado!=='revocada'&&!inscripcionConfirmada(m):m.estado===filtro))&&[m.nombre,m.email].some(x=>x.toLocaleLowerCase('es').includes(busqueda.trim().toLocaleLowerCase('es'))))
 async function accion(body:Record<string,unknown>,limpiar=false){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('')
  try{await api(body);setNotice('Cambio confirmado.');if(limpiar){setEdicion(null);setTitulo('');setDescripcion('');setOrden('0');setTipo('clase')}router.refresh()}
  catch(cause){setError(cause instanceof Error?cause.message:'Revisá los cambios.')}finally{lock.current=false;setBusy(false)}
 }
 function editar(c:Class){setEdicion(c);setTitulo(c.titulo);setDescripcion(c.descripcion);setOrden(String(c.orden));setTipo(c.tipo??'clase');setNotice('');setError('')}
 const textosWhop={pendiente:'Afiliación pendiente',revisada:'Vinculación registrada',rechazada:'Solicitud rechazada',retirada:'Vinculación retirada',sin_vincular:'Falta vincular'} as const
 const estado=(valor:boolean|null,si:string,no:string)=>valor===true?si:valor===false?no:'Sin comprobar'
 return <main className="min-w-0 px-5 py-7 sm:px-8 lg:px-10">
 <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Panel de Flor</p><h1 className="mt-2 font-serif text-4xl">Socias Reto Diciembre.</h1>
 <p className="mt-3 text-sm leading-6 text-[#655B56]">Inscriptas, afiliaciones y clases de esta edición.</p>
 <RetoRegistroLink/>
 <RetoWorkflowNav encuesta={encuestaRetoActiva}/>
 <RetoPremiosBadge/>
 <RetoMensajeDiarioAdmin/>
 {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-4 text-sm text-[#7C1D2A]">{error}</p>}
 {notice&&<p role="status" className="mt-4 text-sm text-[#294A38]">{notice}</p>}
 <section id="inscripciones" className="mt-8 scroll-mt-24"><h2 className="font-serif text-2xl">Inscripciones</h2><p className="mt-2 text-sm text-[#655B56]">La inscripción al Reto es gratuita: cuenta activa, correo confirmado y encuesta completa. Whop se confirma por separado para habilitar las clases y el catálogo. Los demás programas no cambian.</p>
 <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{([{label:'Inscripciones totales',n:reales.length},{label:inscripcionLibre?'Inscripción confirmada':'Pendientes',n:reales.filter(m=>inscripcionLibre?inscripcionConfirmada(m):m.estado==='pendiente').length},{label:inscripcionLibre?'Por completar o comprobar':'Inscripción aprobada',n:reales.filter(m=>inscripcionLibre?m.estado!=='revocada'&&!inscripcionConfirmada(m):m.estado==='aprobada').length},{label:'Acceso retirado',n:reales.filter(m=>m.estado==='revocada').length}]).map(x=><div key={x.label} className="min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-3"><p className="text-xs text-[#655B56]">{x.label}</p><strong className="mt-1 block text-2xl font-semibold text-[#294A38]">{x.n}</strong></div>)}</div>
 <div className="mt-4 grid gap-3 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-3 sm:grid-cols-2"><label className="text-sm font-medium">Buscar alumna<input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Nombre o email" className={input}/></label><label className="text-sm font-medium">Estado<select value={filtro} onChange={e=>setFiltro(e.target.value)} className={input}><option value="todos">Todas las inscripciones</option>{inscripcionLibre?<><option value="confirmadas">Inscripción confirmada</option><option value="por-completar">Por completar o comprobar</option></>:<><option value="pendiente">Pendientes</option><option value="aprobada">Aprobadas</option></>}<option value="revocada">Acceso retirado</option></select></label><label className="flex min-h-11 items-center gap-2 text-sm text-[#294A38]"><input type="checkbox" className="h-5 w-5 accent-[#294A38]" checked={verPruebas} onChange={e=>setVerPruebas(e.target.checked)}/> Mostrar cuentas de prueba</label><p role="status" className="self-center text-xs text-[#655B56]">{visibles.length} inscripciones en esta vista</p></div>
 {!visibles.length?<p className="mt-4 text-sm">No hay inscripciones en esta vista.</p>:<ul className="mt-4 space-y-3">{visibles.map(m=>{
 const lista=datosCompletos(m),confirmada=inscripcionConfirmada(m)
 return <li key={m.id} className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4">
 <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><strong className="break-words text-base">{m.nombre}</strong><p className="break-all text-sm text-[#655B56]">{m.email}</p>{m.esPrueba&&<span className="mt-1 inline-block text-xs font-semibold text-[#746A64]">Cuenta de prueba · fuera de métricas</span>}</div>
 <span className={`rounded-full px-3 py-1 text-xs font-medium ${(confirmada||m.estado==='aprobada'&&!m.flujoWhop)?'bg-[#294A38] text-white':m.estado==='pendiente'?'bg-[#F4CAD8] text-[#211C19]':'border border-[#E7DDD5] text-[#655B56]'}`}>{m.estado==='revocada'?'Acceso al Reto retirado':m.flujoWhop?(confirmada?'Inscripción confirmada':'Inscripción por completar o comprobar'):m.estado==='pendiente'?'Reto Diciembre pendiente':m.estado==='aprobada'?'Socias Reto Diciembre · Aprobada':'Estado sin comprobar'}</span></div>
 <dl className="mt-4 grid min-w-0 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
 <div><dt className="text-xs text-[#655B56]">Correo</dt><dd className="mt-1 font-medium">{estado(m.confirmada,'Confirmado','Por confirmar')}</dd></div>
 <div><dt className="text-xs text-[#655B56]">Encuesta</dt><dd className="mt-1 font-medium">{estado(m.encuestaCompleta,'Completa','Pendiente')}</dd></div>
 <div><dt className="text-xs text-[#655B56]">Cuenta</dt><dd className="mt-1 font-medium">{estado(m.cuentaActiva,'Activa','No elegible')}</dd></div>
 {m.flujoWhop&&<div><dt className="text-xs text-[#655B56]">Whop</dt><dd className="mt-1 font-medium">{m.whopEstado?textosWhop[m.whopEstado]:'Sin comprobar'}</dd></div>}
 </dl>
 {m.estado==='pendiente'&&m.flujoWhop&&<div className="mt-4 flex flex-wrap items-center gap-3"><p className="text-sm text-[#655B56]">{!lista?'Faltan pasos de ingreso por completar.':m.whopEstado==='pendiente'?'Revisá la solicitud de Whop. No hace falta aprobar el Reto por separado.':m.whopEstado==='revisada'?'La vinculación está registrada. La alumna puede volver a verificar el acceso desde su cuenta.':m.whopEstado===null||m.whopEstado===undefined?'No pudimos comprobar el estado de la vinculación.':'Inscripción confirmada. La alumna puede entrar a la bienvenida y completar Whop.'}</p><a href="/admin/whop-single-code" className="inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-4 py-2 text-sm font-semibold text-[#294A38]">Solicitudes de afiliación ↗</a></div>}
 {m.estado==='pendiente'&&!m.flujoWhop&&!inscripcionLibre&&<div className="mt-4 flex flex-wrap items-center gap-3"><button className={btn} disabled={busy||!lista} onClick={()=>{if(lista)void accion({action:'aprobar',id:m.id})}}>Aprobar</button><p className="min-w-0 text-xs leading-5 text-[#655B56]">{lista?'Lista para aprobar.':'Solo se puede aprobar una cuenta activa con correo confirmado y encuesta completa.'}</p></div>}
 {m.estado==='aprobada'&&<button className="mt-4 min-h-11 text-sm text-[#7C1D2A] underline" disabled={busy} onClick={()=>{if(window.confirm('¿Retirar el acceso a esta edición?'))void accion({action:'revocar',id:m.id})}}>Retirar acceso</button>}
 </li>
 })}</ul>}
 </section>
 <section id="clases" className="mt-8 scroll-mt-24 border-t border-[#E7DDD5] pt-7"><h2 className="font-serif text-2xl">{edicion?'Editar ficha':'Nueva clase'}</h2>
 {aprendizajeHabilitado&&<p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">La bienvenida aparece primero, antes de vincular Whop. Las demás clases se habilitan con la afiliación verificada.</p>}
 <form className="mt-4 grid max-w-xl gap-3" onSubmit={e=>{e.preventDefault();void accion({action:edicion?'editar':'crear',...(edicion?{id:edicion.id}:{}),titulo,descripcion,orden:Number(orden),...(aprendizajeHabilitado?{tipo}:{})},true)}}>
 {aprendizajeHabilitado&&<label className="text-sm font-medium">Ubicación<select className={input} value={tipo} disabled={busy} onChange={e=>setTipo(e.target.value==='bienvenida'?'bienvenida':'clase')}><option value="clase">Clase del Reto</option><option value="bienvenida">Bienvenida al Reto</option></select></label>}
 <label className="text-sm font-medium">Título<input required maxLength={180} className={input} value={titulo} onChange={e=>setTitulo(e.target.value)}/></label>
 <label className="text-sm font-medium">Descripción<textarea maxLength={3000} className={input} value={descripcion} onChange={e=>setDescripcion(e.target.value)}/></label>
 <label className="text-sm font-medium">Orden<input required type="number" min={0} max={9999} className={input} value={orden} onChange={e=>setOrden(e.target.value)}/></label>
 <button className={btn} disabled={busy}>{busy?'Guardando…':'Guardar ficha'}</button>
 </form>
 {!clases.length&&<p className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm leading-6">Todavía no hay videos. Guardá la ficha y cargá el MP4 en su tarjeta; después podés publicarlo.</p>}
 <div className="mt-6 grid gap-4 sm:grid-cols-2">{clases.map(c=><article key={c.id} className={`min-w-0 rounded-2xl border border-[#E7DDD5] p-5 ${c.tipo==='bienvenida'?'bg-[#F4CAD8]':'bg-[#FFFDFA]'}`}><p className="text-xs font-semibold text-[#294A38]">{c.tipo==='bienvenida'?'Bienvenida · ':''}{c.activo?'Publicada':'Borrador'} · Orden {c.orden}</p><h3 className="mt-2 break-words font-serif text-2xl">{c.titulo}</h3>
 <div className="mt-4 flex flex-wrap gap-3"><button className="min-h-11 text-sm text-[#294A38] underline" disabled={busy} onClick={()=>editar(c)}>Editar</button>
 <button className={btn} disabled={busy||(!c.activo&&!c.tieneVideo)} onClick={()=>accion({action:c.activo?'retirar':'publicar',id:c.id})}>{c.activo?'Retirar publicación':'Publicar'}</button></div>
 <RetoUpload claseId={c.id} tieneVideo={c.tieneVideo} onUploaded={()=>router.refresh()}/></article>)}</div>
 </section></main>
}
