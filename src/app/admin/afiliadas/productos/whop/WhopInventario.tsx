'use client'
import {useRef,useState} from 'react'
import {esResultadoInventario,type InventoryResult} from '@/lib/whop-inventory'
import WhopPublicarEspejo from './WhopPublicarEspejo'
export default function WhopInventario({espejo=false}:{espejo?:boolean}={}){
 const [resultado,setResultado]=useState<InventoryResult|null>(null),[seleccion,setSeleccion]=useState<string[]>([]),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),lock=useRef(false)
 async function consultar(){
  if(lock.current)return;lock.current=true;setOcupado(true);setError('');setResultado(null);setSeleccion([])
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/inventory',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(42000)}),body:unknown=await response.json();if(!response.ok||!esResultadoInventario(body))throw Error();setResultado(body)}
  catch{setError('No pudimos completar la consulta. Volvé a intentar; no se guardó ningún dato.')}finally{lock.current=false;setOcupado(false)}
 }
 const seleccionados=resultado?.productos.filter(p=>seleccion.includes(p.productoId)).length??0
 return <section aria-label="Inventario de MujerBlack" className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
 <h2 className="font-serif text-2xl">Inventario de MujerBlack · Vista previa</h2>
 <p className="mt-2 text-sm leading-6 text-[#655B56]">Consultá las publicaciones visibles de Whop. Elegí manualmente cuáles son productos físicos para revisar. La consulta no modifica fichas manuales ni habilita compras o comisiones.</p>
 <button type="button" onClick={consultar} disabled={ocupado} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 text-sm font-medium text-white disabled:opacity-60">{ocupado?'Consultando…':'Consultar inventario'}</button>
 {error&&<p role="alert" className="mt-4 text-sm text-[#7C1D2A]">{error}</p>}
 {resultado&&resultado.estado!=='lista'&&<p role="alert" className="mt-4 text-sm">No pudimos confirmar una lista completa (diagnóstico: {resultado.estado}). No se muestra un inventario parcial.</p>}
 {resultado?.estado==='lista'&&<>
 <p role="status" className="mt-4 text-sm font-medium">{resultado.productos.length} publicaciones devueltas · {seleccionados} seleccionadas para revisión local</p>
 <p className="mt-2 text-xs leading-5 text-[#655B56]">La variante por defecto es la única consultada. Seleccionar no guarda nada y no confirma disponibilidad, producto físico, afiliación ni comisión. Las publicaciones de prueba quedan sin seleccionar hasta que las identifiques.</p>
 <div className="mt-4 divide-y divide-[#E7DDD5]">{resultado.productos.map(p=><article key={p.productoId} className="py-4">
 <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={seleccion.includes(p.productoId)} disabled={!p.varianteId} onChange={e=>setSeleccion(s=>e.target.checked?[...s,p.productoId]:s.filter(x=>x!==p.productoId))} className="mt-1 h-4 w-4"/><span><strong className="break-words font-medium">{p.titulo}</strong><span className="block mt-1 text-xs text-[#655B56]">{p.precioARS===null?'Precio ARS de pago único no comprobado':'ARS '+p.precioARS} · {p.foto==='faltante'?'Sin imagen informada en galería':p.foto==='informada'?p.fotoUrl?'Foto pública de Whop identificada':p.fotoHost?'Imagen informada · origen '+p.fotoHost+' pendiente de validación':'Imagen de galería informada, URL sin comprobar':'Galería sin comprobar'}</span></span></label>
 <p className="ml-7 mt-2 break-all text-xs text-[#655B56]">Producto {p.productoId} {p.varianteId&&' · Variante '+p.varianteId}</p>
 </article>)}</div>
 <p className="mt-4 text-xs leading-5 text-[#655B56]">No se comparan ni sustituyen automáticamente los precios locales. La ficha local de Mochila puede diferir de la publicación de Whop en moneda, precio y comisión. Revisá ambas por separado antes de decidir una vinculación.</p>
 {espejo&&<button type="button" onClick={()=>setSeleccion(resultado.productos.filter(p=>p.varianteId&&p.precioARS).map(p=>p.productoId))} className="mr-4 mt-3 min-h-11 text-sm text-[#294A38] underline">Seleccionar los productos con precio ARS verificado</button>}<button type="button" onClick={()=>setSeleccion([])} className="mt-3 min-h-11 text-sm text-[#294A38] underline">Limpiar selección</button>
 {espejo&&<WhopPublicarEspejo seleccion={seleccion}/>}
 </>}
 </section>
}
