'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {leerModulosAdminReto,leerModuloGuardadoReto,validarInputModuloReto,type InputModuloReto,type ModuloAdminReto,type ClaseModuloAdminReto,type AccesoModuloReto} from '@/lib/reto-modulos'
type Data={modulos:ModuloAdminReto[];clases:ClaseModuloAdminReto[]}
const url='/api/admin/reto-diciembre/modulos'
const field='w-full min-h-10 min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 py-2 text-sm'
const button='inline-flex min-h-10 items-center justify-center rounded-full border border-[#294A38] px-3 py-2 text-xs font-semibold text-[#294A38] disabled:opacity-50'
const solid='inline-flex min-h-10 items-center justify-center rounded-full bg-[#294A38] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50'
function ClaseFila({clase,modulos,disabled,guardar}:{clase:ClaseModuloAdminReto;modulos:ModuloAdminReto[];disabled:boolean;guardar:(input:InputModuloReto)=>Promise<void>}){
 const [moduloId,setModuloId]=useState(clase.moduloId??''),[orden,setOrden]=useState(String(clase.orden))
 useEffect(()=>{setModuloId(clase.moduloId??'');setOrden(String(clase.orden))},[clase.moduloId,clase.orden,clase.revision])
 const input=validarInputModuloReto({accion:'asignar',id:clase.id,revision:clase.revision,moduloId,orden:Number(orden)})
 return <div className="grid min-w-0 gap-2 border-t border-[#E7DDD5] pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,190px)_70px_auto] sm:items-center">
  <div className="min-w-0"><p className="break-words text-sm font-semibold text-[#294A38]">{clase.titulo}</p><p className="text-xs text-[#655B56]">{clase.activo?'Publicada':'Borrador'}</p></div>
  <label className="min-w-0"><span className="sr-only">Módulo de {clase.titulo}</span><select className={field} value={moduloId} disabled={disabled} onChange={e=>setModuloId(e.target.value)}>{modulos.map(m=><option key={m.id} value={m.id}>{m.titulo}</option>)}</select></label>
  <label><span className="sr-only">Orden de {clase.titulo}</span><input type="number" min="0" max="9999" step="1" className={field} value={orden} disabled={disabled} onChange={e=>setOrden(e.target.value)}/></label>
  <button type="button" className={button} disabled={disabled||!input||moduloId===clase.moduloId&&Number(orden)===clase.orden} onClick={()=>{if(input)void guardar(input)}}>Guardar</button>
 </div>
}
type Draft={titulo:string;descripcion:string;orden:string;acceso:AccesoModuloReto}
function ModuloFila({modulo,index,total,disabled,guardar}:{modulo:ModuloAdminReto;index:number;total:number;disabled:boolean;guardar:(input:InputModuloReto)=>Promise<void>}){
 const [edit,setEdit]=useState(false),[draft,setDraft]=useState<Draft>({titulo:modulo.titulo,descripcion:modulo.descripcion,orden:String(modulo.orden),acceso:modulo.acceso})
 useEffect(()=>setDraft({titulo:modulo.titulo,descripcion:modulo.descripcion,orden:String(modulo.orden),acceso:modulo.acceso}),[modulo])
 const input=validarInputModuloReto({accion:'editar',id:modulo.id,revision:modulo.revision,titulo:draft.titulo.trim(),descripcion:draft.descripcion.trim(),orden:Number(draft.orden),acceso:draft.acceso})
 return <article className="min-w-0 rounded-xl border border-[#E7DDD5] bg-white p-3">
  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-[#655B56]">Módulo {String(index+1).padStart(2,'0')}</p><h4 className="mt-1 break-words text-lg font-semibold text-[#294A38]">{modulo.titulo}</h4><p className="text-xs text-[#655B56]">{modulo.acceso==='libre'?'Acceso libre':'Avance secuencial'}</p></div><button type="button" className={button} disabled={disabled} onClick={()=>setEdit(v=>!v)}>{edit?'Cerrar':'Editar módulo'}</button></div>
  {edit&&<div className="mt-3 grid gap-2"><label className="text-xs font-medium">Nombre<input className={field} maxLength={120} value={draft.titulo} onChange={e=>setDraft(d=>({...d,titulo:e.target.value}))}/></label><label className="text-xs font-medium">Descripción<input className={field} maxLength={500} value={draft.descripcion} onChange={e=>setDraft(d=>({...d,descripcion:e.target.value}))}/></label><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-medium">Orden<input type="number" min="1" max="9999" step="1" className={field} value={draft.orden} onChange={e=>setDraft(d=>({...d,orden:e.target.value}))}/></label><label className="text-xs font-medium">Acceso<select className={field} value={draft.acceso} disabled={modulo.accesoFijo||disabled} onChange={e=>setDraft(d=>({...d,acceso:e.target.value==='libre'?'libre':'secuencial'}))}><option value="secuencial">Secuencial</option><option value="libre">Libre</option></select></label></div><div className="flex justify-end"><button type="button" className={solid} disabled={disabled||!input} onClick={()=>{if(input)void guardar(input)}}>Guardar módulo</button></div></div>}
 </article>
}
export default function RetoModulosAdmin({classRevision='',disabled=false,onChanged}:{classRevision?:string;disabled?:boolean;onChanged?:()=>void}){
 const [data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[creating,setCreating]=useState(false)
 const [draft,setDraft]=useState<Draft>({titulo:'',descripcion:'',orden:'3',acceso:'secuencial'}),requestId=useRef<string|null>(null),lock=useRef(false),requestGeneration=useRef(0)
 const read=useCallback(async(signal?:AbortSignal)=>{
  const generation=++requestGeneration.current;setLoading(true);setError('')
  try{
   const r=await fetch(url,{cache:'no-store',signal}),raw=await r.json(),out=raw?.estado==='lista'?leerModulosAdminReto({status:'ok',modulos:raw.modulos,clases:raw.clases}):null
   if(!r.ok||!out)throw Error(r.status===403?'Solo administradores activos.':'No pudimos comprobar los módulos.')
   if(signal?.aborted||generation!==requestGeneration.current)return
   setData(out)
  }catch(e){if(signal?.aborted||generation!==requestGeneration.current)return;setData(null);setError(e instanceof Error?e.message:'No pudimos comprobar los módulos.')}
  finally{if(!signal?.aborted&&generation===requestGeneration.current)setLoading(false)}
 },[])
 useEffect(()=>{const ctrl=new AbortController();void read(ctrl.signal);return ()=>ctrl.abort()},[read,classRevision])
 async function guardar(input:InputModuloReto){
  if(lock.current||disabled||loading)return;lock.current=true;setSaving(true);setError('');setNotice('')
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store'}),raw=await r.json()
   const proof=raw?.estado==='lista'?leerModuloGuardadoReto({status:'ok',...(raw.modulo?{modulo:raw.modulo}:{clase:raw.clase})},input):null
   if(!r.ok||!proof){if(r.status===409){await read();throw Error('La organización cambió. Volvé a comprobar antes de guardar.')}throw Error('No pudimos confirmar el cambio. Actualizá para volver a intentar.')}
   if(input.accion==='crear'){setCreating(false);setDraft({titulo:'',descripcion:'',orden:String(Math.min(9999,(data?.modulos.length??2)+2)),acceso:'secuencial'});requestId.current=null}
   await read();setNotice('Cambio confirmado. El video y el progreso no se modificaron.');onChanged?.()
  }catch(e){setError(e instanceof Error?e.message:'No pudimos confirmar el cambio.')}
  finally{lock.current=false;setSaving(false)}
 }
 const block=disabled||loading||saving
 return <section aria-labelledby="reto-modulos-admin-heading" id="modulos-reto" className="mt-5 min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#F5F1ED] p-4 sm:p-5">
  <header className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div><h3 id="reto-modulos-admin-heading" className="font-serif text-2xl">Módulos del Reto</h3><p className="mt-1 text-sm text-[#655B56]">Organizá las clases por bloque. La bienvenida queda fuera de los módulos.</p></div><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={block} onClick={()=>void read()}>Actualizar</button><button type="button" className={solid} disabled={block||!data||data.modulos.length>=30} onClick={()=>{setCreating(v=>!v);requestId.current=null}}>{creating?'Cerrar':'+ Nuevo módulo'}</button></div></header>
  {error&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">{error}</p>}{notice&&<p role="status" className="mt-3 text-sm text-[#294A38]">{notice}</p>}
  {loading?<p role="status" className="mt-3 text-sm">Comprobando organización…</p>:data&&<>
   {creating&&<div className="my-3 grid gap-2 rounded-xl border border-[#E7DDD5] bg-white p-3"><h4 className="font-semibold">Nuevo módulo</h4><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-medium">Nombre<input className={field} value={draft.titulo} maxLength={120} onChange={e=>{setDraft(d=>({...d,titulo:e.target.value}));requestId.current=null}}/></label><label className="text-xs font-medium">Descripción<input className={field} value={draft.descripcion} maxLength={500} onChange={e=>{setDraft(d=>({...d,descripcion:e.target.value}));requestId.current=null}}/></label><label className="text-xs font-medium">Orden<input type="number" min="1" max="9999" className={field} value={draft.orden} onChange={e=>{setDraft(d=>({...d,orden:e.target.value}));requestId.current=null}}/></label><label className="text-xs font-medium">Acceso<select className={field} value={draft.acceso} onChange={e=>{setDraft(d=>({...d,acceso:e.target.value==='libre'?'libre':'secuencial'}));requestId.current=null}}><option value="secuencial">Secuencial</option><option value="libre">Libre</option></select></label></div><div className="flex justify-end"><button className={solid} type="button" disabled={block||!draft.titulo.trim()||!Number.isInteger(Number(draft.orden))||Number(draft.orden)<1} onClick={()=>{const id=requestId.current??crypto.randomUUID();requestId.current=id;const input=validarInputModuloReto({accion:'crear',requestId:id,titulo:draft.titulo.trim(),descripcion:draft.descripcion.trim(),orden:Number(draft.orden),acceso:draft.acceso});if(input)void guardar(input)}}>Crear módulo</button></div></div>}
   <div className="mt-4 grid gap-3 sm:grid-cols-2">{data.modulos.map((m,index)=><ModuloFila key={m.id} modulo={m} index={index} total={data.modulos.length} guardar={guardar} disabled={block}/>)}</div>
   <div className="mt-4 rounded-xl border border-[#E7DDD5] bg-white p-3"><h4 className="font-semibold text-[#294A38]">Asignar clases</h4><p className="mt-1 text-xs text-[#655B56]">Elegí su módulo y orden. No hace falta volver a cargar el MP4.</p><div className="mt-3 space-y-3">{data.clases.filter(c=>c.tipo==='clase').map(c=><ClaseFila key={c.id} clase={c} modulos={data.modulos} disabled={block} guardar={guardar}/>)}{data.clases.every(c=>c.tipo!=='clase')&&<p className="text-sm text-[#655B56]">Todavía no hay clases. Creá una ficha abajo.</p>}</div></div>
  </>}
 </section>
}
