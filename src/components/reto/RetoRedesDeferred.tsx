'use client'

import dynamic from 'next/dynamic'
import {useEffect,useRef,useState} from 'react'
import s from './RetoRedes.module.css'

function RedesCargando(){
 return <section className={s.root} aria-label="Para redes"><div className={s.header}><div><p className={s.eyebrow}>Tus resultados, tu historia</p><h3>Para redes.</h3></div></div><p className={s.loading} role="status">Preparando tu espacio para redes…</p></section>
}

// Load the image/canvas workflow only when the student approaches the section.
const RetoRedes = dynamic(()=>import('./RetoRedes'),{ssr:false,loading:RedesCargando})

export default function RetoRedesDeferred(){
 const [activo,setActivo]=useState(false),ancla=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const node=ancla.current
  if(activo||!node)return
  const alHash=()=>{if(window.location.hash==='#para-redes-reto')setActivo(true)}
  window.addEventListener('hashchange',alHash)
  alHash()
  if(typeof IntersectionObserver!=='function'){
   setActivo(true)
   return()=>window.removeEventListener('hashchange',alHash)
  }
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))setActivo(true)},{rootMargin:'400px 0px'})
  observer.observe(node)
  return()=>{observer.disconnect();window.removeEventListener('hashchange',alHash)}
 },[activo])
 return <div id="para-redes-reto" ref={ancla} tabIndex={-1} style={{display:'flow-root',scrollMarginTop:24}}>
  {activo?<RetoRedes ancla={false}/>:<section className={s.root} aria-label="Para redes">
   <div className={s.header}><div><p className={s.eyebrow}>Tus resultados, tu historia</p><h3>Para redes.</h3><p>Celebrá tus avances con una historia hecha a partir de tus ventas verificadas.</p></div><button type="button" className={s.ghost} onClick={()=>{ancla.current?.focus();setActivo(true)}}>Preparar mi historia</button></div>
  </section>}
 </div>
}
