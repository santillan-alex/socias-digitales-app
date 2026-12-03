import type {MedicionPreguntaReto,MedicionVersionReto} from '@/lib/reto-encuesta-medicion'
const porcentaje=(n:number|null)=>n===null?'—':new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(n)+'%'
function TarjetaMedicion({pregunta:p}:{pregunta:MedicionPreguntaReto}){
 return <article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FAF7F3] p-4 sm:p-5">
  <h4 className="min-w-0 break-words text-base font-semibold leading-6 text-[#211C19]">{p.pregunta}</h4>
  <p className="mt-2 text-xs leading-5 text-[#655B56]"><strong className="font-impact text-[#294A38]">{p.validas}</strong> {p.validas===1?'respuesta válida':'respuestas válidas'} de {p.aplicables}</p>
  {p.validas===0&&<p className="mt-2 text-xs font-medium text-[#701F32]">Aún no hay respuestas válidas.</p>}
  <ul className="mt-4 space-y-3">{p.opciones.map(op=><li key={op.label} className="min-w-0">
   <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 text-sm"><span className="min-w-0 break-words">{op.label}</span><span className="font-impact shrink-0 font-semibold text-[#294A38]">{op.cantidad} · {porcentaje(op.porcentaje)}</span></div>
   <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E7DDD5]"><div className="h-full rounded-full bg-[#294A38]" style={{width:`${op.porcentaje??0}%`}}/></div>
  </li>)}</ul>
  {(p.omitidas>0||p.sinRespuesta>0||p.noAplicaban>0)&&<p className="mt-4 border-t border-[#E7DDD5] pt-3 text-xs leading-5 text-[#655B56]">{[p.omitidas?`${p.omitidas} prefirieron no responder`:null,p.sinRespuesta?`${p.sinRespuesta} sin respuesta válida`:null,p.noAplicaban?`${p.noAplicaban} no recibieron esta pregunta`:null].filter(Boolean).join(' · ')}</p>}
 </article>
}
const Cuadricula=({preguntas}:{preguntas:MedicionPreguntaReto[]})=><div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">{preguntas.map(p=><TarjetaMedicion key={p.id} pregunta={p}/>)}</div>
export default function MedicionEncuestaReto({versiones}:{versiones:MedicionVersionReto[]|null}){
 return <section aria-labelledby="medicion-reto" className="mt-6 min-w-0 border-y border-[#E7DDD5] py-5">
  <h3 id="medicion-reto" className="font-impact text-xl font-semibold text-[#211C19]">Experiencia en ventas</h3>
  <p className="mt-1 text-xs leading-5 text-[#655B56]">Porcentajes calculados solo sobre respuestas válidas de cada pregunta.</p>
  {versiones===null?<p role="alert" className="mt-3 text-sm text-[#701F32]">No pudimos comprobar las mediciones de esta versión.</p>:versiones.length===0?<p role="status" className="mt-3 text-sm text-[#655B56]">Todavía no hay una versión publicada para medir.</p>:<div className="mt-4 space-y-6">{versiones.map(v=>{
   const ventas=v.preguntas.filter(p=>p.ventas),otras=v.preguntas.filter(p=>!p.ventas)
   return <section key={v.id} aria-label={`Medición versión ${v.version}`} className="min-w-0"><p className="text-xs font-semibold text-[#701F32]">Versión {v.version}{v.activa?' · Actual':''} · {v.filas} {v.filas===1?'formulario':'formularios'}</p>
    {ventas.length?<Cuadricula preguntas={ventas}/>:<p className="mt-3 text-sm text-[#655B56]">Esta versión no incluye las preguntas de experiencia en ventas.</p>}
    {otras.length>0&&<details className="mt-4 rounded-xl border border-[#E7DDD5] px-4 py-2"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-[#294A38]">Otras respuestas · {otras.length} preguntas</summary><Cuadricula preguntas={otras}/></details>}
   </section>
  })}</div>}
 </section>
}
