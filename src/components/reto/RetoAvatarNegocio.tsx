'use client'

import {useState} from 'react'
import Link from 'next/link'
import {RETO_PERFIL_FOTO_URL} from '@/lib/reto-avatar'

interface Props {avatar?:string|null;nombre:string;className?:string}
export default function RetoAvatarNegocio({avatar,nombre,className}:Props){
 const [fallida,setFallida]=useState<string|null>(null)
 const visible=Boolean(avatar&&avatar!==fallida)
 const inicial=Array.from(nombre.trim())[0]?.toLocaleUpperCase('es-AR')||'S'
 return <div className={className} data-reto-avatar="true">
  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#f4cad8] bg-[#f4cad8] font-semibold text-[#294a38]" aria-hidden="true">
   {visible?<img src={avatar!} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={()=>setFallida(avatar!)}/>:inicial}
  </span>
  <Link href={RETO_PERFIL_FOTO_URL} prefetch={false} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">{visible?'Cambiar foto':'Subir foto'}</Link>
 </div>
}
