'use client'
import {useCallback,useRef,useState} from 'react'
import {esResultadoInventario,esProductoComercialReto,estadoInventarioReto,type InventoryResult} from '@/lib/whop-inventory'
import WhopPublicarEspejo from './WhopPublicarEspejo'
export default function WhopInventario({espejo=false}:{espejo?:boolean}={}){
 const [resultado,setResultado]=useState<InventoryResult|null>(null),[seleccion,setSeleccion]=useState<string[]>([]),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),lock=useRef(false)
 const [publicados,setPublicados]=useState<string[]|null>(null),[busqueda,setBusqueda]=useState(''),[filtro,setFiltro]=useState<'todos'|'pendiente'|'sin-foto'|'publicado'|'excluido'>('todos')
 const inicializado=useRef(false)
 async function consultar(){
  if(lock.current)return;lock.current=true;setOcupado(true);setError('');setResultado(null);setSeleccion([]);setPublicados(null);setFiltro('todos');inicializado.current=false
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/inventory',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(42000)}),body:unknown=await response.json();if(!response.ok||!esResultadoInventario(body))throw Error();setResultado(body)}
  catch{setError('No pudimos completar la consulta. Volvé a intentar; no se guardó ningún dato.')}finally{lock.current=false;setOcupado(false)}
 }
 const seleccionados=resultado?.productos.filter(p=>seleccion.includes(p.productoId)).length??0
 const productos=resultado?.productos??[],ids=new Set(publicados??[]),normalizar=(s:string)=>s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu,'')
 const comerciales=productos.filter(esProductoComercialReto),pendientes=publicados?comerciales.filter(p=>!ids.has(p.productoId)):[],sinFoto=comerciales.filter(p=>!p.fotoUrl),excluidos=productos.filter(p=>!esProductoComercialReto(p))
 const visibles=productos.filter(p=>(!busqueda.trim()||normalizar(p.titulo+' '+p.productoId).includes(normalizar(busqueda.trim())))&&(filtro==='todos'||filtro==='sin-foto'&&esProductoComercialReto(p)&&!p.fotoUrl||filtro===estadoInventarioReto(p,ids)))
 const actualizarPublicados=useCallback((items:string[])=>{setPublicados(items);if(!inicializado.current){inicializado.current=true;setSeleccion(items.filter(id=>resultado?.productos.some(p=>p.productoId===id&&esProductoComercialReto(p))))}},[resultado])
 return <section aria-label="Inventario de MujerBlack" className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
 <h2 className="font-serif text-2xl">Inventario de MujerBlack</h2>
 <p className="mt-2 text-sm leading-6 text-[#655B56]">Compará los productos visibles en Whop con el catálogo de las socias. La consulta no modifica fichas manuales ni habilita compras o comisiones.</p>
 <button type="button" onClick={consultar} disabled={ocupado} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 text-sm font-medium text-white disabled:opacity-60">{ocupado?'Consultando…':'Consultar inventario'}</button>
 {error&&<p role="alert" className="mt-4 text-sm text-[#7C1D2A]">{error}</p>}
 {resultado&&resultado.estado!=='lista'&&<p role="alert" className="mt-4 text-sm">No pudimos confirmar una lista completa (diagnóstico: {resultado.estado}). No se muestra un inventario parcial.</p>}
 {resultado?.estado==='lista'&&<>
 <p role="status" className="mt-4 text-sm font-medium">{resultado.productos.length} publicaciones devueltas · {seleccionados} seleccionadas para revisión local</p>
 <p className="mt-2 text-xs leading-5 text-[#655B56]">La consulta no altera stock ni comisiones. Las pruebas internas, herramientas y planes ajenos al Reto se excluyen de las nuevas publicaciones.</p>
 {espejo&&publicados&&<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Resumen del inventario"><div className="rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-3"><span className="text-xs text-[#655B56]">Publicados</span><strong className="block text-2xl text-[#294A38]">{publicados.length}</strong></div><div className="rounded-2xl border border-[#EC9BB6] bg-[#F4CAD8] p-3"><span className="text-xs text-[#294A38]">Pendientes</span><strong className="block text-2xl text-[#294A38]">{pendientes.length}</strong></div><div className="rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-3"><span className="text-xs text-[#655B56]">Sin foto en Whop</span><strong className="block text-2xl text-[#294A38]">{sinFoto.length}</strong></div><div className="rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-3"><span className="text-xs text-[#655B56]">No aplican</span><strong className="block text-2xl text-[#294A38]">{excluidos.length}</strong></div></div>}
 {espejo&&<WhopPublicarEspejo seleccion={seleccion} onPublicados={actualizarPublicados}/>}
 <div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">Buscar artículo<input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Nombre o ID" className="mt-1 min-h-11 w-full rounded-xl border border-[#D8CFC8] bg-white px-3 text-base"/></label><label className="text-sm font-medium">Mostrar<select value={filtro} onChange={e=>setFiltro(e.target.value as typeof filtro)} className="mt-1 min-h-11 w-full rounded-xl border border-[#D8CFC8] bg-white px-3 text-base"><option value="todos">Todos los artículos</option><option value="pendiente" disabled={!publicados}>Pendientes del catálogo</option><option value="sin-foto">Sin foto en Whop</option><option value="publicado" disabled={!publicados}>Ya publicados</option><option value="excluido">Prueba / no aplica</option></select></label></div>
 {espejo&&publicados&&<div className="mt-3 flex flex-wrap gap-3"><button type="button" onClick={()=>setSeleccion(s=>[...new Set([...s,...comerciales.filter(p=>p.fotoUrl).map(p=>p.productoId)])])} className="min-h-11 text-sm font-semibold text-[#294A38] underline">Sumar artículos con foto comprobada</button><button type="button" onClick={()=>setSeleccion(publicados.filter(id=>comerciales.some(p=>p.productoId===id)))} className="min-h-11 text-sm text-[#294A38] underline">Conservar selección publicada</button></div>}
 <div className="mt-4 divide-y divide-[#E7DDD5]">{visibles.map(p=><article key={p.productoId} className="py-4">
 <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={seleccion.includes(p.productoId)} disabled={!esProductoComercialReto(p)||espejo&&!publicados} onChange={e=>setSeleccion(s=>e.target.checked?[...s,p.productoId]:s.filter(x=>x!==p.productoId))} className="mt-1 h-5 w-5 shrink-0"/><span><strong className="break-words font-medium">{p.titulo}</strong><span className="block mt-1 text-xs text-[#655B56]">{p.precioARS===null?'Precio ARS de pago único no comprobado':'ARS '+p.precioARS} · {p.foto==='faltante'?'Sin imagen informada en galería':p.foto==='informada'?p.fotoUrl?'Foto pública de Whop identificada':p.fotoHost?'Imagen informada · origen '+p.fotoHost+' pendiente de validación':'Imagen de galería informada, URL sin comprobar':'Galería sin comprobar'}</span></span></label>
 <p className="ml-7 mt-2 break-all text-xs text-[#655B56]">{publicados&&<span className="mr-2 font-semibold text-[#294A38]">{estadoInventarioReto(p,ids)==='publicado'?'Publicado':estadoInventarioReto(p,ids)==='excluido'?'No aplica':'Pendiente'}</span>} Producto {p.productoId} {p.varianteId&&' · Variante '+p.varianteId}</p>
 </article>)}</div>
 {!visibles.length&&<p role="status" className="mt-4 text-sm text-[#655B56]">No hay artículos que coincidan con este filtro.</p>}
 <p className="mt-4 text-xs leading-5 text-[#655B56]">Verificá los productos sin foto en Whop antes de sumarlos. Los artículos publicados se conservan salvo que los desmarques.</p>
 </>}
 </section>
}
