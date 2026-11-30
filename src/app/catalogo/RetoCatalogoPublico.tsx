'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { botonReto, DetalleProductoReto, FiltrosReto, TarjetaProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { esCatalogoPublicoReto, filtrarCatalogoReto, reconciliarDetalleReto, type CatalogoPublicoReto, type CategoriaReto } from '@/lib/reto-catalogo'

export default function RetoCatalogoPublico({ inicial }: { inicial: CatalogoPublicoReto; urlCompartir: string }) {
  const [catalogo,setCatalogo]=useState(inicial),[busqueda,setBusqueda]=useState(''),[categoria,setCategoria]=useState<CategoriaReto|'todas'>('todas')
  const [detalleId,setDetalleId]=useState<string|null>(null),[cargando,setCargando]=useState(false),[mensaje,setMensaje]=useState(''),[recarga,setRecarga]=useState(0)
  const seleccion=useRef<string|null>(null),leyendo=useRef(false),focoPendiente=useRef(false),botonActualizar=useRef<HTMLButtonElement>(null)
  const productos=catalogo.estado==='lista'?catalogo.productos:[], visibles=filtrarCatalogoReto(productos,busqueda,categoria,'todos')
  const detalle=productos.find(p=>p.id===detalleId)??null
  function seleccionar(id:string|null){seleccion.current=id;setDetalleId(id)}
  useEffect(()=>{if(!detalle&&focoPendiente.current&&!cargando){focoPendiente.current=false;botonActualizar.current?.focus()}},[detalle,cargando])
  function aplicarCatalogo(nuevo:CatalogoPublicoReto){
    const anterior=seleccion.current,resultado=reconciliarDetalleReto(nuevo,anterior)
    if(anterior&&!resultado.detalleId){focoPendiente.current=true;seleccionar(null)}
    setCatalogo(nuevo)
    if(nuevo.estado==='lista'){
      // No exponer revisiones de base de datos: el contador local vuelve a pedir las fotos.
      setRecarga(r=>r+1)
      setMensaje(resultado.retirado?'Este producto ya no está disponible en el catálogo.':'Catálogo actualizado.')
    }
  }
  async function actualizar(){
    if(leyendo.current)return;leyendo.current=true;setCargando(true);setMensaje('')
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000)
    try{
      const response=await fetch('/api/reto-catalogo',{cache:'no-store',signal:controller.signal}),body:unknown=await response.json()
      if(!esCatalogoPublicoReto(body)||!response.ok&&body.estado!=='error')throw Error()
      aplicarCatalogo(body)
    }catch{aplicarCatalogo({estado:'error',mensaje:'No pudimos cargar los productos. Volvé a intentar.'})}
    finally{clearTimeout(timer);leyendo.current=false;setCargando(false)}
  }
  return <main className="min-h-screen w-full min-w-0 bg-[#F4EFEA] text-[#211C19] pb-12"><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-b border-[#E7DDD5] px-5 py-5 sm:px-8"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} className="h-11 w-auto max-w-[160px] object-contain" priority/><p className="text-xs font-medium uppercase tracking-[.14em] text-[#294A38]">Reto de ventas · Diciembre</p></header><div className="mx-auto w-full min-w-0 max-w-6xl px-5 sm:px-8"><section className="grid min-w-0 gap-6 border-b border-[#E7DDD5] py-8 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12 lg:py-12"><div><p className="text-xs font-medium uppercase tracking-[.18em] text-[#294A38]">La colección · diciembre</p><h1 className="mt-3 font-serif text-[clamp(2.5rem,6vw,4.2rem)] font-semibold leading-[1.06] tracking-[-.035em]">Detalles que <span className="text-[#294A38] italic">hacen la diferencia.</span></h1><p className="mt-4 max-w-xl text-base leading-7 text-[#746A64]">Maquillaje, carteras, perfumes y lencería. Una selección para regalar o regalarte.</p>{catalogo.estado==='lista'&&<div className="mt-5 flex flex-wrap items-center gap-3"><a href="#productos-reto" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium !text-white shadow-[inset_0_1px_1px_#ffffff30] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]">Ver productos <svg aria-hidden="true" className="ml-2 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 7l10 10M17 8v9H8"/></svg></a></div>}</div><figure className="min-w-0"><Image src="/art/reto-diciembre-editorial.webp" alt="Composición editorial ilustrativa de maquillaje, cartera, perfume y lencería" width={1200} height={800} priority className="aspect-[3/2] w-full rounded-[20px] object-cover"/><figcaption className="mt-2 text-xs text-[#746A64]">Imagen de ambientación ilustrativa.</figcaption></figure></section>
  {catalogo.estado==='error'?<section className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="text-xl font-semibold">Catálogo no disponible</h2><p role="alert" className="mt-3 text-sm text-[#746A64]">{catalogo.mensaje}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={`${botonReto} mt-4`}>{cargando?'Cargando…':'Reintentar'}</button></section>:<><div id="productos-reto" className="scroll-mt-4"><FiltrosReto busqueda={busqueda} alBuscar={setBusqueda} categoria={categoria} alCategoria={setCategoria}/></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-[#746A64]">{visibles.length} {visibles.length===1?'producto':'productos'}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={botonReto}>{cargando?'Actualizando…':'Actualizar catálogo'}</button></div>{mensaje&&!detalle&&<p role="status" className="mt-2 text-sm text-[#294A38]">{mensaje}</p>}<section aria-label="Catálogo de diciembre" className="mt-4 grid min-w-0 grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-3">{visibles.map(p=><TarjetaProductoReto key={p.id} producto={p} admin={false} accion={()=>seleccionar(p.id)} recarga={recarga}/>)}{!visibles.length&&<article className="col-span-full rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-6"><h2 className="text-xl font-semibold">{productos.length?'Sin coincidencias':'Próximamente'}</h2><p className="mt-3 text-sm text-[#746A64]">{productos.length?'Probá otra búsqueda o categoría.':'Estamos preparando la selección de diciembre.'}</p></article>}</section></>}
  <footer className="mt-10 border-t border-[#E7DDD5] pt-5 text-xs text-[#746A64]">Socias Digitales Academy · Catálogo de consulta, sin compras en línea.</footer></div>{detalle&&<DetalleProductoReto producto={detalle} alCerrar={()=>seleccionar(null)} alActualizar={()=>void actualizar()} cargando={cargando} recarga={recarga} mensaje={mensaje}/>}</main>
}
