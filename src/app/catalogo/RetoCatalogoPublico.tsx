'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import './catalogo-general.css'
import WhopMirrorCards from '@/components/reto-catalogo/WhopMirrorCards'
import {EMPTY_MIRROR,esMirrorPublico,filtrarEspejoWhop,type MirrorPublic} from '@/lib/whop-public-catalog'
import { botonReto, DetalleProductoReto, FiltrosReto, TarjetaProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { esCatalogoPublicoReto, filtrarCatalogoReto, reconciliarDetalleReto, type CatalogoPublicoReto, type CategoriaReto } from '@/lib/reto-catalogo'

// Original decorative gift illustration. It is not merchandise or an offer.
function RegalosNavidad(){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 520 178" className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
  <defs><pattern id="navidad-papel" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M9 2v14M2 9h14" stroke="#294A38" strokeOpacity=".11" strokeWidth="1"/></pattern></defs>
  <g fill="none" stroke="#BA9560" strokeWidth="1.7"><path d="M27 24v15m-7-7h14M484 26v18m-9-9h18M451 54v12m-6-6h12M69 51v12m-6-6h12M265 12v12m-6-6h12"/><circle cx="114" cy="24" r="2.5"/><circle cx="411" cy="20" r="2.5"/><circle cx="333" cy="38" r="2.5"/></g>
  <g stroke="#294A38" strokeWidth="2.5" strokeLinecap="round" fill="none"><path d="M0 156Q48 125 91 139M8 169Q43 111 111 113M520 161Q470 121 428 143M511 176Q478 109 407 115"/><path d="M24 142l-5-23m15 18 5-29m5 24 13-28m1 25 16-25m-7 24 24-18M22 153l-9-17m17 13 4-23m7 16 9-23m9 15 13-18m-1 15 23-17M490 144l8-24m-18 18-2-28m-10 24-10-27m-3 25-15-28m8 28-22-19M496 155l11-19m-21 13-5-25m-7 16-8-23m-6 16-13-18m-2 19-22-16"/></g>
  <g stroke="#AD8054" strokeWidth="1.2"><rect x="105" y="67" width="109" height="99" rx="3" fill="#294A38"/><rect x="166" y="67" width="17" height="99" fill="#D4AE7A"/><path d="M105 100h109" stroke="#D4AE7A" strokeWidth="17"/><rect x="116" y="69" width="87" height="26" fill="url(#navidad-papel)" opacity=".25"/><path d="M174 68C134 31 145 24 158 31q18 9 16 37m0 0c34-43 53-27 29-12q-14 10-29 12" fill="none" stroke="#D4AE7A" strokeWidth="9" strokeLinecap="round"/><path d="M174 67l-15 27m15-27 16 24" stroke="#D4AE7A" strokeWidth="7" strokeLinecap="round"/></g>
  <g stroke="#A0565D" strokeWidth="1.2"><rect x="314" y="54" width="103" height="112" rx="3" fill="#7C1D2A"/><path d="M365 54v112M314 92h103" stroke="#E9BDCB" strokeWidth="15"/><path d="M365 54C328 12 313 37 337 47q12 6 28 7m0 0c37-42 53-15 28-9q-13 7-28 9" stroke="#E9BDCB" strokeWidth="8" strokeLinecap="round" fill="none"/><path d="M366 54l-14 23m14-23 13 22" stroke="#E9BDCB" strokeWidth="6" strokeLinecap="round"/></g>
  <g stroke="#BB9C74" strokeWidth="1.2"><rect x="191" y="91" width="145" height="75" rx="3" fill="#F1DDD0"/><rect x="191" y="91" width="145" height="75" fill="url(#navidad-papel)"/><path d="M263 91v75M191 124h145" stroke="#7C1D2A" strokeWidth="15"/><path d="M263 91C227 51 209 76 236 84q13 6 27 7m0 0c38-40 53-15 29-8q-12 6-29 8" stroke="#7C1D2A" strokeWidth="8" strokeLinecap="round" fill="none"/><path d="M263 91l-17 26m17-26 21 23" stroke="#7C1D2A" strokeWidth="6" strokeLinecap="round"/></g>
  <g fill="#D1AE76" stroke="#9E7B4D" strokeWidth="1.1"><circle cx="85" cy="151" r="13"/><path d="M82 135h6v4h-6z"/><circle cx="434" cy="157" r="10"/><path d="M431 144h6v4h-6z"/></g>
 </svg>
}

// Purely decorative holiday art; product media, prices and purchase links are unchanged.
function NavidadAmbiente({pausado}:{pausado:boolean}) {
 return <div className="sd-holiday-ambient" aria-hidden="true" data-pausado={pausado?'true':'false'}>
  <div className="sd-holiday-snow"/>
  <svg className="sd-holiday-sleigh" viewBox="0 0 420 118" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false">
   <g stroke="#AA774E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M10 98h126q16 0 22-11M28 78l-8 20m99-26 6 26M142 58l112-2 12 7M281 55l65-1"/><path d="M253 75l-9 23 9 1m18-23 5 22 8 1m29-24-8 22 8 1m15-24 5 23 8 1"/></g>
   <path d="M14 72q39 18 104 0l24-26-22 4-18 14H35L14 56z" fill="#7C1D2A" stroke="#AA774E" strokeWidth="2"/>
   <path d="M34 62V34h29v31m-19-33h11" fill="#294A38" stroke="#D4AE7A" strokeWidth="3"/>
   <path d="M62 61V38q0-13 14-13t15 13v23" fill="#7C1D2A"/><circle cx="77" cy="18" r="10" fill="#EAD8C5"/><path d="M66 17l9-14 16 14z" fill="#7C1D2A"/><path d="M68 17h22" stroke="#FFFDFA" strokeWidth="4"/><circle cx="75" cy="3" r="3.3" fill="#FFFDFA"/><path d="M70 20q7 17 15 1" fill="#FFFDFA"/>
   <g fill="#A97A59" stroke="#8D6446" strokeWidth="1.7"><path d="M224 66q0-15 17-16h36l12-16 13 2 3 12-13 8-13 20-44 3z"/><path d="M296 36l-7-17m11 17 8-17m-19 0-9-6m27 6 10-6" fill="none" strokeLinecap="round"/><path d="M315 66q0-15 17-16h36l12-16 13 2 3 12-13 8-13 20-44 3z"/><path d="M387 36l-7-17m11 17 8-17m-19 0-9-6m27 6 10-6" fill="none" strokeLinecap="round"/></g>
   <circle cx="305" cy="45" r="3" fill="#7C1D2A"/><circle cx="396" cy="45" r="3" fill="#7C1D2A"/>
  </svg>
 </div>
}

// Only current public catalog items with an already-approved local refined photo.
// The display is decorative: no extra purchase links, prices or eligibility claims.
function CarterasColgantes({espejo,pausado}:{espejo:MirrorPublic;pausado:boolean}){
 const photos=espejo.estado==='lista'?espejo.productos.filter(p=>p.categoria==='carteras'&&p.foto==='disponible'&&typeof p.fotoUrl==='string'&&/^\/catalogo\/mujerblack\/[a-z0-9-]+-refinada\.webp$/.test(p.fotoUrl)).slice(0,3):[]
 if(!photos.length)return null
 return <section aria-hidden="true" data-pausado={pausado?'true':'false'} className="sd-holiday-bag-strip">
  <p className="sd-holiday-bag-title">Pequeños grandes regalos <span>✦</span></p>
  <div className="sd-holiday-bag-row">{photos.map((p,i)=><div className="sd-holiday-bag" key={p.id}>
   <span className="sd-holiday-bag-ribbon"/>
   <div className="sd-holiday-bag-dangle">
    <svg focusable="false" viewBox="0 0 108 72" className="sd-holiday-bag-bow" xmlns="http://www.w3.org/2000/svg">
     <defs><linearGradient id={'sd-bow-'+i} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#46131e"/><stop offset=".28" stopColor="#9f3648"/><stop offset=".47" stopColor="#ce7180"/><stop offset=".68" stopColor="#761b32"/><stop offset="1" stopColor="#46131e"/></linearGradient></defs>
     <g fill={'url(#sd-bow-'+i+')'} stroke="#681e30" strokeWidth=".7"><path d="M52 33C33 10 5 7 8 27s24 23 44 12z"/><path d="M55 33C75 8 102 8 100 27S75 50 55 39z"/><path d="M50 40Q36 56 25 68l14-3 8 7 9-29z"/><path d="M58 40Q72 57 85 67l-14-2-8 7-10-29z"/><rect x="48" y="30" width="12" height="13" rx="4"/></g>
     <path d="M14 23Q30 17 47 33M94 23Q79 17 62 33" fill="none" stroke="#e09aa2" strokeOpacity=".72" strokeWidth="1.1"/>
    </svg>
    <div className="sd-holiday-bag-photo"><Image src={p.fotoUrl!} alt="" width={240} height={240} sizes="(max-width: 639px) 25vw, 144px" className="h-full w-full object-contain"/></div>
   </div>
  </div>)}</div>
 </section>
}

export default function RetoCatalogoPublico({ inicial,espejoInicial=EMPTY_MIRROR }: { inicial: CatalogoPublicoReto; espejoInicial?:MirrorPublic; urlCompartir: string }) {
  const [pausado,setPausado]=useState(false)
  const [espejo,setEspejo]=useState(espejoInicial)
  const [catalogo,setCatalogo]=useState(inicial),[busqueda,setBusqueda]=useState(''),[categoria,setCategoria]=useState<CategoriaReto|'todas'>('todas')
  const [detalleId,setDetalleId]=useState<string|null>(null),[cargando,setCargando]=useState(false),[mensaje,setMensaje]=useState(''),[recarga,setRecarga]=useState(0)
  const seleccion=useRef<string|null>(null),leyendo=useRef(false),focoPendiente=useRef(false),botonActualizar=useRef<HTMLButtonElement>(null)
  const productos=catalogo.estado==='lista'?catalogo.productos:[], visibles=filtrarCatalogoReto(productos,busqueda,categoria,'todos')
  const espejoVisibles=espejo.estado==='lista'?filtrarEspejoWhop(espejo.productos,busqueda,categoria):[]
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
  return <main data-catalogo-general="true" className="min-h-screen w-full min-w-0 bg-[#FFFDFA] text-[#211C19] pb-12"><NavidadAmbiente pausado={pausado}/><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} className="h-11 w-auto max-w-[160px] object-contain" priority/><div className="flex flex-wrap items-center gap-3"><p className="text-xs font-medium uppercase tracking-[.14em] text-[#294A38]">Reto de ventas · Diciembre</p><button type="button" className="sd-holiday-pause min-h-11 rounded-full border border-[#D9C2A6] bg-[#FFFDFA] px-3 text-xs text-[#294A38]" aria-pressed={pausado} onClick={()=>setPausado(v=>!v)}>{pausado?"Reanudar animación":"Pausar animación"}</button></div></header><div className="mx-auto w-full min-w-0 max-w-6xl px-5 sm:px-8"><section aria-labelledby="navidad-catalogo" className="sd-holiday-hero grid min-w-0 overflow-hidden rounded-[24px] border border-[#E7DDD5] bg-[#294A38] text-white sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"><div className="min-w-0 px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-12"><p className="sd-holiday-eyebrow inline-flex items-center gap-2 rounded-full bg-[#7C1D2A] px-3 py-1.5 text-xs font-medium uppercase tracking-[.14em] text-[#FAF7F3]"><span aria-hidden="true" className="text-[#E5C88E]">✦</span> Navidad · Edición diciembre</p><h1 id="navidad-catalogo" className="mt-4 font-serif text-[clamp(2.25rem,6vw,4.1rem)] font-medium leading-[1.07] tracking-[-.035em]">Regalos que <span className="italic text-[#F4CAD8]">hacen la diferencia.</span></h1><p className="mt-4 max-w-xl text-base leading-6 text-[#FAF7F3]">Maquillaje, carteras, perfumes y lencería. Una selección para regalar o regalarte en estas fiestas.</p>{(catalogo.estado==='lista'||espejo.productos.length>0)&&<div className="mt-5 flex flex-wrap items-center gap-3"><a href="#productos-reto" className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#FAF7F3] bg-[#FAF7F3] px-5 py-3 text-sm font-semibold !text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FAF7F3]">Ver productos <svg aria-hidden="true" className="ml-2 h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 7l10 10M17 8v9H8"/></svg></a></div>}</div><figure className="sd-holiday-figure grid min-w-0 border-t border-[#E7DDD5] sm:border-l sm:border-t-0"><div className="sd-holiday-gifts" aria-hidden="true"><RegalosNavidad/></div><div className="sd-holiday-photo"><Image src="/art/reto-diciembre-editorial.webp" alt="Composición editorial ilustrativa de maquillaje, cartera, perfume y lencería" width={1200} height={800} priority className="absolute inset-0 h-full w-full object-cover object-[50%_55%]"/></div><figcaption className="sd-holiday-caption">Imagen de ambientación ilustrativa.</figcaption></figure></section><CarterasColgantes espejo={espejo} pausado={pausado}/>
  {catalogo.estado==='error'&&!espejo.productos.length?<section className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="text-xl font-semibold">Catálogo no disponible</h2><p role="alert" className="mt-3 text-sm text-[#746A64]">{catalogo.mensaje}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={`${botonReto} mt-4`}>{cargando?'Cargando…':'Reintentar'}</button></section>:<><div id="productos-reto" className="scroll-mt-4"><FiltrosReto busqueda={busqueda} alBuscar={setBusqueda} categoria={categoria} alCategoria={setCategoria}/></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-[#746A64]">{totalVisibles} {totalVisibles===1?'producto':'productos'}</p><button ref={botonActualizar} type="button" disabled={cargando} onClick={()=>void actualizar()} className={botonReto}>{cargando?'Actualizando…':'Actualizar catálogo'}</button></div>{mensaje&&!detalle&&<p role="status" className="mt-2 text-sm text-[#294A38]">{mensaje}</p>}<section aria-label="Catálogo de diciembre" className="mt-6 grid min-w-0 grid-cols-1 gap-x-4 gap-y-7 min-[360px]:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3">{visibles.map(p=><TarjetaProductoReto key={p.id} producto={p} admin={false} accion={()=>seleccionar(p.id)} recarga={recarga}/>)}<WhopMirrorCards productos={espejoVisibles} comprasGenerales/>{!totalVisibles&&<article className="col-span-full rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-6"><h2 className="text-xl font-semibold">{productos.length||espejo.productos.length?'Sin coincidencias':'Próximamente'}</h2><p className="mt-3 text-sm text-[#746A64]">{productos.length||espejo.productos.length?'Probá otra búsqueda o categoría.':'Estamos preparando la selección de diciembre.'}</p></article>}</section>{catalogo.estado==='error'&&<p role='alert' className='mt-3 text-xs text-[#746A64]'>No pudimos comprobar las fichas cargadas manualmente.</p>}{espejo.estado==='error'&&<p role='alert' className='mt-3 text-xs text-[#746A64]'>No pudimos comprobar los productos de MujerBlack. Actualizá el catálogo.</p>}</>}
  <footer className="mt-10 border-t border-[#E7DDD5] pt-5 text-xs text-[#746A64]">Precio final y stock en Whop.</footer></div>{detalle&&<DetalleProductoReto producto={detalle} alCerrar={()=>seleccionar(null)} alActualizar={()=>void actualizar()} cargando={cargando} recarga={recarga} mensaje={mensaje}/>}</main>
}
