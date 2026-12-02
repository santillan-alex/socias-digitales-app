'use client'
import {useState} from 'react'
import {formatearARS,enlaceProductoWhop,type MirrorItem} from '@/lib/whop-public-catalog'
import {whopFotoPublica} from '@/lib/whop-photo'
import {fotoSociasPathValida} from '@/lib/whop-photo-fallback'
function Foto({producto}:{producto:MirrorItem}){
 const [fallos,setFallos]=useState<string[]>([])
 const proveedor=producto.fotoUrl?whopFotoPublica(producto.fotoUrl,undefined,producto.id):null
 const respaldo=fotoSociasPathValida(producto.fotoSociasUrl,producto.id)?producto.fotoSociasUrl:null
 const url=[proveedor,respaldo].find(u=>u&&!fallos.includes(u))??null
 return <div className="flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-[20px] bg-[#F5F1ED] p-0 text-center text-xs text-[#746A64]">{url?<img src={url} alt={producto.nombre} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFallos(actual=>actual.includes(url)?actual:[...actual.slice(-3),url])} className="h-full w-full object-contain"/>:'Foto pendiente'}</div>
}
export default function WhopMirrorCards({productos,comprasGenerales=false}:{productos:MirrorItem[];comprasGenerales?:boolean}){
 return <>{productos.map(p=><article key={p.id} className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4"><Foto producto={p}/><p className="mt-3 text-xs font-medium tracking-wide text-[#294A38]">MujerBlack</p><h2 className="mt-2 break-words text-base font-medium leading-tight sm:text-lg">{p.nombre}</h2><p className="mt-auto pt-3 text-base font-semibold tabular-nums text-[#294A38]">{formatearARS(p.precioARS)} <span className="text-xs font-normal">ARS</span></p><p className="mt-1 text-xs text-[#746A64]">Precio consultado en Whop.</p>{comprasGenerales&&enlaceProductoWhop(p.productoUrl)&&<a href={p.productoUrl} target='_blank' rel='noopener noreferrer' className='mt-3 flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-2 py-2 text-center text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'>Comprar en Whop</a>}{comprasGenerales&&!enlaceProductoWhop(p.productoUrl)&&<p className='mt-3 flex min-h-11 items-center justify-center text-center text-xs text-[#746A64]'>Enlace pendiente</p>}</article>)}</>
}
