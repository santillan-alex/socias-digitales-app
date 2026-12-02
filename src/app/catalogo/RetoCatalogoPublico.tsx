'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import './catalogo-general.css'
import WhopMirrorCards from '@/components/reto-catalogo/WhopMirrorCards'
import {EMPTY_MIRROR,esMirrorPublico,type MirrorPublic} from '@/lib/whop-public-catalog'
import { botonReto, DetalleProductoReto, FiltrosReto, TarjetaProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { esCatalogoPublicoReto, filtrarCatalogoReto, reconciliarDetalleReto, type CatalogoPublicoReto, type CategoriaReto } from '@/lib/reto-catalogo'

export default function RetoCatalogoPublico({ inicial,espejoInicial=EMPTY_MIRROR }: { inicial: CatalogoPublicoReto; espejoInicial?:MirrorPublic; urlCompartir: string }) {
  const [espejo,setEspejo]=useState(espejoInicial)
  const [catalogo,setCatalogo]=useState(inicial),[busqueda,setBusqueda]=useState(''),[categoria,setCategoria]=useState<CategoriaReto|'todas'>('todas')
  const [detalleId,setDetalleId]=useState<string|null>(null),[cargando,setCargando]=useState(false),[mensaje,setMensaje]=useState(''),[recarga,setRecarga]=useState(0)
  const seleccion=useRef<string|null>(null),leyendo=useRef(false),focoPendiente=useRef(false),botonActualizar=useRef<HTMLButtonElement>(null)
  const productos=catalogo.estado==='lista'?catalogo.productos:[], visibles=filtrarCatalogoReto(productos,busqueda,categoria,'todos')
  const term=busqueda.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es')
  const espejoVisibles=espejo.estado==='lista'?espejo.productos.filter(p=>(categoria==='todas'||p.categoria===categoria)&&(!term||p.nombre.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es').includes(term))):[]
  const totalVisibles=visibles.length+espejoVisibles.length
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
    let mirrorPromise:Promise<MirrorPublic>|null=null
    try{
      const pending:Promise<MirrorPublic>=fetch('/api/whop-catalogo',{cache:'no-store',signal:controller.signal}).then(async (r):Promise<MirrorPublic>=>{const d:unknown=await r.json();return esMirrorPublico(d)?d:{estado:'error',productos:[],consultadoEn:null}}).catch(():MirrorPublic=>({estado:'error',productos:[],consultadoEn:null}))
      mirrorPromise=pending;void pending.then(d=>setEspejo(d))
      const response=await fetch('/api/reto-catalogo',{cache:'no-store',signal:controller.signal}),body:unknown=await response.json()
      if(!esCatalogoPublicoReto(body)||!response.ok&&body.estado!=='error')throw Error()
      aplicarCatalogo(body)
    }catch{aplicarCatalogo({estado:'error',mensaje:'No pudimos cargar los productos. Volvé a intentar.'})}
    finally{if(mirrorPromise)await mirrorPromise;clearTimeout(timer);leyendo.current=false;setCargando(false)}
  }
  return <main data-catalogo-general="true" className="min-h-screen w-full min-w-0 bg-[#FFFDFA] text-[#211C19] pb-12"><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} className="h-11 w-auto max-w-[160px] object-contain" priority/><p className="text-xs font-medium uppercase tracking-[.14em] text-[#294A38]">Reto de ventas · Diciembre</p></header><div className="mx-auto w-full min-w-0 max-w-6xl px-5 sm:px-8"><section aria-labelledby="navidad-catalogo" className="grid min-w-0 overflow-hidden rounded-[24px] border border-[#E7DDD5] bg-[#294A38] text-white sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"><div className="min-w-0 px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-12"><p className="inline-flex items-center rounded-full bg-[#7C1D2A] px-3 py-1.5 text-xs font-medium uppercase tracking-[.14em] text-[#FAF7F3]">Navidad · Edición diciembre</p><h1 id="navidad-catalogo" className="mt-4 font-serif text-[clamp(2.25rem,6vw,4.1rem)] font-medium leading-[1.07] tracking-[-.035em]">Regalos que <span className="italic text-[#F4CAD8]">hacen la diferencia.</span></h1><p className="mt-4 max-w-xl text-base leading-6 text-[#FAF7F3]">Maquillaje, carteras, perfumes y lencería. Una selección para regalar o regalarte en estas fiestas.</p>{(catalogo.estado==='lista'||espejo.productos.length>0)&&<div className="mt-5 flex flex-wrap items-center gap-3"><a href="#productos-reto" className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#FAF7F3] bg-[#FAF7F3] px-5 py-3 text-sm font-semibold !text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FAF7F3]">Ver productos <svg aria-hidden="true" className="ml-2 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 7l10 10M17 8v9H8"/></svg></a></div>}</div><figure className="relative min-h-40 min-w-0 border-t border-[#E7DDD5] sm:border-l sm:border-t-0"><Image src="/art/reto-diciembre-editorial.webp" alt="Composición editorial ilustrativa de maquillaje, cartera, perfume y lencería" width={1200} height={800} priority className="absolute inset-0 h-full w-full object-cover object-[50%_55%]"/><figcaption className="absolute bottom-2 right-2 max-w-[calc(100%-16px)] rounded-md bg-[#FFFDFA] px-2 py-1 text-xs text-[#655B56]">Imagen de ambientación ilustrativa.</figcaption></figure></section>
  {catalogo.estado==='error'&&!espejo.productos.length?<section className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="text-xl font-semibold">Catálogo no disponible</h2><p role="alert" className="mt-3 text-sm text-[#746A64]">{catalogo.mensaje}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={`${botonReto} mt-4`}>{cargando?'Cargando…':'Reintentar'}</button></section>:<><div id="productos-reto" className="scroll-mt-4"><FiltrosReto busqueda={busqueda} alBuscar={setBusqueda} categoria={categoria} alCategoria={setCategoria}/></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-[#746A64]">{totalVisibles} {totalVisibles===1?'producto':'productos'}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={botonReto}>{cargando?'Actualizando…':'Actualizar catálogo'}</button></div>{mensaje&&!detalle&&<p role="status" className="mt-2 text-sm text-[#294A38]">{mensaje}</p>}<section aria-label="Catálogo de diciembre" className="mt-6 grid min-w-0 grid-cols-1 gap-x-4 gap-y-7 min-[360px]:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3">{visibles.map(p=><TarjetaProductoReto key={p.id} producto={p} admin={false} accion={()=>seleccionar(p.id)} recarga={recarga}/>)}<WhopMirrorCards productos={espejoVisibles} comprasGenerales/>{!totalVisibles&&<article className="col-span-full rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-6"><h2 className="text-xl font-semibold">{productos.length||espejo.productos.length?'Sin coincidencias':'Próximamente'}</h2><p className="mt-3 text-sm text-[#746A64]">{productos.length||espejo.productos.length?'Probá otra búsqueda o categoría.':'Estamos preparando la selección de diciembre.'}</p></article>}</section>{catalogo.estado==='error'&&<p role='alert' className='mt-3 text-xs text-[#746A64]'>No pudimos comprobar las fichas cargadas manualmente.</p>}{espejo.estado==='error'&&<p role='alert' className='mt-3 text-xs text-[#746A64]'>No pudimos comprobar los productos de MujerBlack. Actualizá el catálogo.</p>}</>}
  <footer className="mt-10 border-t border-[#E7DDD5] pt-5 text-xs text-[#746A64]">Precio final y stock en Whop.</footer></div>{detalle&&<DetalleProductoReto producto={detalle} alCerrar={()=>seleccionar(null)} alActualizar={()=>void actualizar()} cargando={cargando} recarga={recarga} mensaje={mensaje}/>}</main>
}
