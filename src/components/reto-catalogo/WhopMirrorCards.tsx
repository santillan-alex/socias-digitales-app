'use client'
import {useState} from 'react'
import {formatearARS,type MirrorItem} from '@/lib/whop-public-catalog'
import {whopFotoPublica} from '@/lib/whop-photo'
function Foto({producto}:{producto:MirrorItem}){
 const [fallo,setFallo]=useState<string|null>(null)
 const url=producto.fotoUrl?whopFotoPublica(producto.fotoUrl,undefined,producto.id):null
 return <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-[#F4EFEA] px-3 text-center text-xs text-[#746A64]">{url&&fallo!==url?<img src={url} alt={producto.nombre} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFallo(url)} className="h-full w-full object-contain"/>:'Foto pendiente'}</div>
}
export default function WhopMirrorCards({productos}:{productos:MirrorItem[]}){
 return <>{productos.map(p=><article key={p.id} className="flex min-w-0 flex-col rounded-[20px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><Foto producto={p}/><p className="mt-3 text-xs text-[#746A64]">MujerBlack</p><h2 className="mt-2 break-words font-serif text-lg leading-tight">{p.nombre}</h2><p className="mt-3 font-medium tabular-nums text-[#294A38]">{formatearARS(p.precioARS)} <span className="text-xs font-normal">ARS</span></p><p className="mt-1 text-xs text-[#746A64]">Precio consultado en Whop.</p></article>)}</>
}
