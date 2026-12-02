'use client'
import {useState} from 'react'
import {formatearARS,enlaceProductoWhop,fotoCatalogoPublica,type MirrorItem} from '@/lib/whop-public-catalog'
const NOMBRES_CATEGORIA={carteras:'Carteras',maquillaje:'Maquillaje',perfumes:'Perfumes','ropa-interior':'Ropa interior',otras:'Socias Digitales'} as const
// Exact 16:9 gallery files inspected for safe centered crop; other media retains its original framing.
const GALERIA_HORIZONTAL_REVISADA=new Set(["https://assets-2-prod.whop.com/public/uploads/2026-12-02/cea4ce97-3f24-4922-b332-b7ac178ef93c/image.jpg","https://assets-2-prod.whop.com/public/uploads/2026-12-02/e2b8704f-1a60-48cc-82f1-6c9c8845545e/image.png","https://assets-2-prod.whop.com/public/uploads/2026-12-02/ef1a4a99-b695-4b9c-9c32-c6e426137ddb/image.jpg","https://assets-2-prod.whop.com/public/uploads/2026-12-02/28e7bff9-acf2-42ba-8033-a63139e1d704/image.png"])
function Foto({producto}:{producto:MirrorItem}){
 const [fallo,setFallo]=useState<string|null>(null)
 const url=producto.fotoUrl?fotoCatalogoPublica(producto.fotoUrl,producto.id):null
 return <div className="flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-[20px] bg-[#F5F1ED] p-0 text-center text-xs text-[#746A64]">{url&&fallo!==url?<img src={url} alt={producto.nombre} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFallo(url)} className={`h-full w-full object-contain${GALERIA_HORIZONTAL_REVISADA.has(url)?' scale-[1.4]':''}`}/>:'Foto pendiente'}</div>
}
export default function WhopMirrorCards({productos,comprasGenerales=false}:{productos:MirrorItem[];comprasGenerales?:boolean}){
 return <>{productos.map(p=><article key={p.id} className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4"><Foto producto={p}/><p className="mt-3 text-xs font-medium tracking-wide text-[#294A38]">{NOMBRES_CATEGORIA[p.categoria]??'Socias Digitales'}</p><h2 className="mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg">{p.nombre}</h2><p className="mt-auto pt-3 text-base font-semibold tabular-nums text-[#294A38]">{formatearARS(p.precioARS)} <span className="text-xs font-normal">ARS</span></p>{comprasGenerales&&enlaceProductoWhop(p.productoUrl)&&<a href={p.productoUrl} target='_blank' rel='noopener noreferrer' className='mt-3 flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-2 py-2 text-center text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'>Comprar en Whop</a>}{comprasGenerales&&!enlaceProductoWhop(p.productoUrl)&&<p className='mt-3 flex min-h-11 items-center justify-center text-center text-xs text-[#746A64]'>Enlace pendiente</p>}</article>)}</>
}
