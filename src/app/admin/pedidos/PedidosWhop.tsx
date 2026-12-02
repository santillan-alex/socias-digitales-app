'use client'
import {useRef,useState} from 'react'
import type {OrderDto} from '@/lib/whop-orders'
const money=(x:OrderDto['charged'])=>x?new Intl.NumberFormat('es-AR',{style:'currency',currency:x.currency.toUpperCase()}).format(Number(x.amount)):'Sin comprobar'
export function idsPedidosUnicos(pedidos:unknown[]):boolean{
 const ids=pedidos.map(p=>p&&typeof p==='object'&&'paymentId' in p? p.paymentId:null)
 return ids.every(id=>typeof id==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(id))&&new Set(ids).size===ids.length
}
export default function PedidosWhop({habilitado}:{habilitado:boolean}){
 const [pedidos,setPedidos]=useState<OrderDto[]>([]),[estado,setEstado]=useState(''),[unknown,setUnknown]=useState(0),[cargando,setCargando]=useState(false)
 const enCurso=useRef(false)
 async function actualizar(){
  if(enCurso.current||!habilitado)return; enCurso.current=true;setCargando(true);setEstado('');setPedidos([]);setUnknown(0)
  try{const r=await fetch('/api/admin/pedidos/whop',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(45000)});const d=await r.json();
   if(!r.ok||d.estado!=='lista'||!Array.isArray(d.pedidos)||!idsPedidosUnicos(d.pedidos))throw Error()
   setPedidos(d.pedidos);setUnknown(Number.isInteger(d.sinClasificar)?d.sinClasificar:0);setEstado('Ventas consultadas. Confirmá las condiciones de envío y la guía antes de despachar.')
  }catch{setEstado('No pudimos consultar los pedidos completos. Usá el panel de Whop para comprobarlos.')}finally{enCurso.current=false;setCargando(false)}
 }
 return <section className="mt-8"><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-serif text-2xl">Ventas de Whop</h2><p className="mt-2 text-xs text-[#746A64]">Consulta de ventas de los últimos siete días. Una venta por pago. Sin cargos ni despachos automáticos.</p></div>{habilitado&&<button type="button" disabled={cargando} onClick={()=>void actualizar()} className="inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-5 text-sm font-medium text-[#294A38]">{cargando?'Consultando…':'Consultar ventas'}</button>}</div>
 {!habilitado&&<p role="status" className="mt-4 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm text-[#655B56]">La consulta de ventas todavía está pendiente de habilitar en Socias. Mientras tanto, comprobá la venta en MujerBlack y cotizá únicamente en Andreani. No se guardan cotizaciones, cobros ni guías desde esta vista.</p>}
 {estado&&<p role="status" className="mt-4 text-sm text-[#655B56]">{estado}</p>}{unknown>0&&<p role="alert" className="mt-2 text-sm text-[#655B56]">{unknown} pagos necesitan clasificación manual antes de mostrarse como pedidos físicos.</p>}
 {pedidos.length>0&&<div className="mt-5 divide-y divide-[#E7DDD5]">{pedidos.map(p=><article key={p.paymentId} className="py-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-base font-semibold">{p.destination?.name??'Destinatario sin comprobar'}</h3><p className="mt-1 break-all text-xs text-[#746A64]">{p.paymentId} · {new Date(p.paidAt).toLocaleDateString('es-AR',{timeZone:'America/Argentina/Cordoba'})}</p></div><p className="text-sm font-medium">{money(p.charged)} · {p.paymentStatus}</p></div><div className="mt-3 grid gap-4 sm:grid-cols-2"><div><p className="text-xs font-semibold text-[#294A38]">Productos</p><ul className="mt-2 text-sm leading-6">{p.lines.map((l,i)=><li key={l.id??i}>{l.quantity} × {l.title} · {l.sku??'SKU pendiente'}</li>)}</ul></div><div><p className="text-xs font-semibold text-[#294A38]">Destino</p><p className="mt-2 break-words text-sm leading-6">{p.destination?[p.destination.line1,p.destination.line2,p.destination.city,p.destination.state,p.destination.postalCode,p.destination.country].filter(Boolean).join(', '):'Dirección de envío no disponible'}</p>{p.phone&&<p className="mt-1 text-sm">{p.phone}</p>}</div></div>{p.blocks.length>0&&<p role="alert" className="mt-3 rounded-xl bg-[#F4CAD8]/50 p-3 text-sm">Necesita revisión antes de preparar el envío: pago, dirección o productos sin comprobar.</p>}<p className="mt-3 text-xs text-[#746A64]">Cotización y flete se comprueban aparte del pago. Si el envío estaba incluido, no corresponde otro cobro. La lectura no autoriza un despacho ni genera una guía.</p></article>)}</div>}
 </section>
}
