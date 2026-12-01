'use client'
import { useState } from 'react'
import { OpcionesEntrega } from '@/components/CotizacionEnvioCliente'
import { aplicarEventoEnvio,formatearImporteEnvio,type EventoEnvio,type OrdenEnvio } from '@/lib/envios-catalogo'
import { FIXTURE_ENVIO,ordenFixtureEnvio,pagoFixture,atribucionFixture,reembolsoFixture } from '@/lib/envios-catalogo-fixture'
const labels={pendiente_pago:'Pendiente de pago',pago_verificado:'Pago verificado (simulado)',preparacion:'En preparación',despachado:'Despachado',entregado:'Entregado',cancelado:'Cancelado'} as const
const btn='inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-4 py-2 text-sm font-semibold text-[#294A38] disabled:opacity-50'
export default function EnviosFixture(){
 const [seleccion,setSeleccion]=useState<string|null>(null),[orden,setOrden]=useState<OrdenEnvio|null>(null),[tracking,setTracking]=useState(''),[mensaje,setMensaje]=useState('')
 function simular(e:EventoEnvio){
  if(!orden)return
  const actual=aplicarEventoEnvio(orden,e)
  if(!actual){setMensaje('Transición no válida. Revisá los requisitos.');return}
  setOrden(actual);setMensaje('Fixture actualizado; no se realizó ninguna operación real.')
 }
 const opcion=FIXTURE_ENVIO.opciones.find(o=>o.id===seleccion)
 const base=orden?{id:'fixture-'+String(orden.revision+1),esperada:orden.revision}:null
 return <main className="mx-auto min-w-0 max-w-4xl px-5 py-8 text-[#211C19] sm:px-8"><p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Panel de Flor · Prueba aislada</p><h1 className="mt-2 font-serif text-4xl">Circuito de envíos.</h1><div role="alert" className="mt-4 rounded-2xl border border-[#EC9BB6] bg-[#F4CAD8] p-4 text-sm font-medium">SIMULACIÓN. No hay cotizaciones reales, ventas, clientes, cobros, guías ni comisiones. Los importes son inventados para probar el flujo.</div>
 <section className="mt-6 rounded-3xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-2xl">1. Cotización / selección</h2><p className="mt-2 text-sm text-[#655B56]">Hudson {FIXTURE_ENVIO.origen} → CP {FIXTURE_ENVIO.destino} · mochila de prueba {FIXTURE_ENVIO.paquete.largoCm}×{FIXTURE_ENVIO.paquete.anchoCm}×{FIXTURE_ENVIO.paquete.altoCm} cm · 1 kg.</p>
 {orden?<p className="mt-3 text-sm">Seleccionada: {orden.entrega} · {formatearImporteEnvio(orden.importeEnvioCentavos,orden.moneda)} (simulado, snapshot fijo)</p>:<><OpcionesEntrega opciones={FIXTURE_ENVIO.opciones} seleccion={seleccion} alElegir={setSeleccion} fixture/><button type="button" className={btn+' mt-4'} disabled={!opcion} onClick={()=>{if(opcion)setOrden(ordenFixtureEnvio(opcion))}}>Simular pedido pendiente</button></>}
 </section>
 {orden&&base&&<section className="mt-5 rounded-3xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-2xl">2. Pedido y despacho</h2><p role="status" className="mt-2 text-lg font-medium text-[#294A38]">{labels[orden.estado]}</p><dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2"><div><dt className="text-xs text-[#655B56]">Total fixture</dt><dd>{formatearImporteEnvio(orden.importeTotalCentavos,orden.moneda)}</dd></div><div><dt className="text-xs text-[#655B56]">Atribución Whop</dt><dd>{orden.atribucion==='comprobada'?'Comprobada en fixture; no hay puntos ni comisión real':orden.atribucion==='reversa_pendiente'?'Reversión por verificar; fixture':'Pendiente de verificar'}</dd></div>{orden.tracking&&<div><dt className="text-xs text-[#655B56]">Seguimiento de prueba</dt><dd>{orden.tracking}</dd></div>}</dl>
 <div className="mt-4 flex flex-wrap gap-2">
 {orden.estado==='pendiente_pago'&&<><button type="button" className={btn} onClick={()=>simular({...base,tipo:'pago_verificado',prueba:pagoFixture(orden)})}>Simular prueba de pago Whop</button><button type="button" className={btn} onClick={()=>simular({...base,tipo:'cancelar_pendiente'})}>Cancelar fixture pendiente</button></>}
 {orden.paymentId&&orden.estado!=='cancelado'&&orden.atribucion==='pendiente'&&<button type="button" className={btn} onClick={()=>simular({...base,tipo:'atribucion_verificada',prueba:atribucionFixture(orden)})}>Simular atribución verificada</button>}
 {orden.estado==='pago_verificado'&&<button type="button" className={btn} onClick={()=>simular({...base,tipo:'preparar'})}>Preparar fixture</button>}
 {orden.estado==='preparacion'&&<><label className="min-w-0 text-sm">Número de seguimiento ficticio<input value={tracking} onChange={e=>setTracking(e.target.value)} maxLength={40} placeholder="FIXTURE123" className="mt-1 block w-full rounded-xl border border-[#D8CFC8] px-4 py-3 text-base"/></label><button type="button" className={btn} disabled={!tracking} onClick={()=>simular({...base,tipo:'despachar',tracking})}>Marcar despacho ficticio</button></>}
 {orden.estado==='despachado'&&<button type="button" className={btn} onClick={()=>simular({...base,tipo:'entregar',tracking:orden.tracking??''})}>Confirmar entrega ficticia</button>}
 {(orden.estado==='pago_verificado'||orden.estado==='preparacion')&&<button type="button" className={btn} onClick={()=>simular({...base,tipo:'reembolso_verificado',prueba:reembolsoFixture(orden)})}>Simular reembolso confirmado</button>}
 </div>
 {mensaje&&<p role="status" className="mt-4 text-sm text-[#655B56]">{mensaje}</p>}
 <ol className="mt-4 space-y-1 text-xs text-[#655B56]">{orden.eventos.map(e=><li key={e.id}>{e.tipo} · prueba local</li>)}</ol>
 <button className={btn+' mt-5'} type="button" onClick={()=>{if(window.confirm('¿Reiniciar únicamente esta simulación?')){setOrden(null);setSeleccion(null);setTracking('');setMensaje('')}}}>Reiniciar fixture</button></section>}
 </main>
}
