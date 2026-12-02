'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import RetoDiciembreCover from '@/components/RetoDiciembreCover'
import './catalogo-general.css'
import WhopMirrorCards from '@/components/reto-catalogo/WhopMirrorCards'
import {EMPTY_MIRROR,esMirrorPublico,filtrarEspejoWhop,type MirrorPublic} from '@/lib/whop-public-catalog'
import { botonReto, DetalleProductoReto, FiltrosReto, TarjetaProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { esCatalogoPublicoReto, filtrarCatalogoReto, reconciliarDetalleReto, type CatalogoPublicoReto, type CategoriaReto } from '@/lib/reto-catalogo'

export default function RetoCatalogoPublico({ inicial,espejoInicial=EMPTY_MIRROR }: { inicial: CatalogoPublicoReto; espejoInicial?:MirrorPublic; urlCompartir: string }) {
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
  return (
    <main data-catalogo-general="true" className="sd-catalog">
      <div className="sd-holiday-ribbon"><span aria-hidden="true">✦</span><p>Edición especial de Navidad</p><span aria-hidden="true">✦</span></div>
      <header className="sd-catalog-header sd-catalog-width">
        <a href="/catalogo" className="sd-catalog-logo" aria-label="Socias Digitales · Catálogo">
          <Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="160px" priority />
        </a>
        <p className="sd-catalog-edition">La guía de regalos <span>Diciembre · 2026</span></p>
        {(catalogo.estado === 'lista' || espejo.productos.length > 0) &&
          <a className="sd-catalog-header-link" href="#productos-reto">Explorar catálogo</a>}
      </header>

      <div className="sd-catalog-width">
        <section aria-labelledby="navidad-catalogo" className="sd-catalog-campaign">
          <RetoDiciembreCover priority />
          <div className="sd-catalog-cover-caption"><span>Team Socias × The Revolution Argentina</span><span>Reto diciembre · 01</span></div>
          <div className="sd-catalog-intro">
            <div>
              <p className="sd-holiday-eyebrow">Navidad · Edición diciembre</p>
              <h1 id="navidad-catalogo">Regalos que hacen la <em>diferencia.</em></h1>
            </div>
            <div className="sd-catalog-intro-action">
              <p>Maquillaje, carteras, perfumes y lencería. Una selección para regalar o regalarte en estas fiestas.</p>
              {(catalogo.estado === 'lista' || espejo.productos.length > 0) &&
                <a href="#productos-reto" className="sd-catalog-primary">Encontrá tu regalo</a>
              }
            </div>
          </div>
        </section>

        {catalogo.estado === 'error' && !espejo.productos.length ? (
          <section className="sd-catalog-empty">
            <h2>Catálogo no disponible</h2>
            <p role="alert">{catalogo.mensaje}</p>
            <button ref={botonActualizar} type="button" disabled={cargando} onClick={() => void actualizar()} className={botonReto}>
              {cargando ? 'Cargando…' : 'Reintentar'}
            </button>
          </section>
        ) : (
          <>
            <section id="productos-reto" className="sd-catalog-shop" aria-labelledby="sd-catalog-collection">
              <div className="sd-catalog-collection-heading">
                <div>
                  <p className="sd-catalog-kicker"><span aria-hidden="true">01 /</span> La selección</p>
                  <h2 id="sd-catalog-collection">La colección de diciembre.</h2>
                </div>
                <p>Elegí por categoría o buscá ese regalo<br className="sd-catalog-desktop-break" /> que tenés en mente.</p>
              </div>

              <FiltrosReto editorial busqueda={busqueda} alBuscar={setBusqueda} categoria={categoria} alCategoria={setCategoria} />

              <div className="sd-catalog-results">
                <p role="status">{totalVisibles} {totalVisibles === 1 ? 'producto' : 'productos'}{busqueda || categoria !== 'todas' ? ' en tu selección' : ' para descubrir'}</p>
                <button ref={botonActualizar} type="button" disabled={cargando} onClick={() => void actualizar()} className="sd-catalog-refresh">
                  {cargando ? 'Actualizando…' : 'Actualizar catálogo'}
                </button>
              </div>
              {mensaje && !detalle && <p role="status" className="sd-catalog-message">{mensaje}</p>}

              <section aria-label="Catálogo de diciembre" className="sd-catalog-grid">
                {visibles.map(p => <TarjetaProductoReto key={p.id} producto={p} admin={false} accion={() => seleccionar(p.id)} recarga={recarga} />)}
                <WhopMirrorCards productos={espejoVisibles} comprasGenerales />
                {!totalVisibles && (
                  <article className="sd-catalog-empty">
                    <h2>{productos.length || espejo.productos.length ? 'Sin coincidencias' : 'Próximamente'}</h2>
                    <p>{productos.length || espejo.productos.length ? 'Probá otra búsqueda o categoría.' : 'Estamos preparando la selección de diciembre.'}</p>
                    {(busqueda || categoria !== 'todas') &&
                      <button type="button" className="sd-catalog-primary" onClick={() => { setBusqueda(''); setCategoria('todas') }}>Ver todos los productos</button>
                    }
                  </article>
                )}
              </section>

              {catalogo.estado === 'error' && <p role="alert" className="sd-catalog-message">No pudimos comprobar las fichas cargadas manualmente.</p>}
              {espejo.estado === 'error' && <p role="alert" className="sd-catalog-message">No pudimos comprobar los productos de MujerBlack. Actualizá el catálogo.</p>}
            </section>
          </>
        )}

        <footer className="sd-catalog-footer">
          <p className="sd-catalog-footer-edition"><span aria-hidden="true">✦</span> Edición especial · Diciembre 2026</p>
          <Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="140px" />
          <p>Precio final y stock en Whop.</p>
          <a href="#navidad-catalogo">Volver arriba</a>
        </footer>
      </div>
      {detalle && <DetalleProductoReto producto={detalle} alCerrar={() => seleccionar(null)} alActualizar={() => void actualizar()} cargando={cargando} recarga={recarga} mensaje={mensaje} />}
    </main>
  )
}
