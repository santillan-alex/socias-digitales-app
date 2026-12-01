'use client'
import { useRef,useState } from 'react'
import { codigoPostalEntrada,esCotizacionCliente,formatearImporteEnvio,type CotizacionCliente,type OpcionEnvio } from '@/lib/envios-catalogo'
const boton='inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2'
export function OpcionesEntrega({opciones,seleccion,alElegir,fixture=false}:{opciones:OpcionEnvio[];seleccion:string|null;alElegir:(id:string)=>void;fixture?:boolean}){
 return <fieldset className="mt-4 min-w-0 space-y-2"><legend className="text-sm font-semibold">Elegí la entrega {fixture?'(simulación)':''}</legend>
 {opciones.map(o=><label key={o.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-4 py-3 text-sm"><input type="radio" name="entrega" checked={seleccion===o.id} onChange={()=>alElegir(o.id)} className="h-5 w-5 shrink-0 accent-[#294A38]"/><span className="min-w-0 flex-1 break-words">{o.etiqueta}</span><strong>{formatearImporteEnvio(o.importeCentavos,o.moneda)}{fixture?' · prueba':''}</strong></label>)}</fieldset>
}
// Optional future mounting in product detail; all actual quote and checkout
// persistence gates remain closed in this candidate. No customer PII is asked.
export default function CotizacionEnvioCliente({catalogo,productoId}:{catalogo:string;productoId:string}){
 const [postal,setPostal]=useState(''),[resultado,setResultado]=useState<CotizacionCliente|null>(null),[seleccion,setSeleccion]=useState<string|null>(null),[cargando,setCargando]=useState(false)
 const lock=useRef(false)
 function cambiarPostal(x:string){setPostal(x);setResultado(null);setSeleccion(null)}
 async function cotizar(e:React.FormEvent){
  e.preventDefault();if(lock.current||!codigoPostalEntrada(postal))return
  lock.current=true;setCargando(true);setResultado(null);setSeleccion(null)
  try{
   const r=await fetch('/api/envios/cotizar',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({catalogo,productoId,destinoPostal:postal,cantidad:1}),signal:AbortSignal.timeout(12000)}),data:unknown=await r.json()
   if(!esCotizacionCliente(data)||data.estado==='cotizada'&&(!r.ok||Date.parse(data.venceAt)<=Date.now()))throw Error()
   setResultado(data)
  }catch{setResultado({estado:'manual',mensaje:'No pudimos comprobar el envío. Flor deberá confirmarlo; no se calculó ni cobró un importe.'})}
  finally{lock.current=false;setCargando(false)}
 }
 return <section className="mt-5 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><h2 className="font-serif text-2xl">Envío</h2><p className="mt-2 text-xs leading-5 text-[#655B56]">Consultá las opciones de entrega con tu código postal. Todavía no se crea ningún pedido ni se cobra.</p>
 <form className="mt-3 flex min-w-0 flex-wrap items-end gap-2" onSubmit={cotizar}><label className="min-w-0 grow text-sm font-medium">Código postal<input value={postal} onChange={e=>cambiarPostal(e.target.value)} disabled={cargando} maxLength={8} autoComplete="postal-code" placeholder="1885" required className="mt-1 block w-full rounded-xl border border-[#D8CFC8] bg-white px-3 py-3 text-base"/></label><button type="submit" className={boton} disabled={cargando||!codigoPostalEntrada(postal)}>{cargando?'Consultando…':'Consultar envío'}</button></form>
 {resultado&&resultado.estado!=='cotizada'&&<p role="status" className="mt-4 text-sm leading-6 text-[#655B56]">{resultado.mensaje}</p>}
 {resultado?.estado==='cotizada'&&<><OpcionesEntrega opciones={resultado.opciones} seleccion={seleccion} alElegir={setSeleccion}/>{seleccion&&<p role="status" className="mt-3 text-sm text-[#655B56]">Opción seleccionada. El checkout todavía requiere confirmar el costo y vincular este pedido; no se inició un pago.</p>}</>}
 </section>
}
