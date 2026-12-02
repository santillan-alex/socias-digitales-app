import Link from 'next/link'
import { leerRankingGeneralFlor,leerRankingGeneralPropio,usarFuenteRankingUsd } from '@/lib/ranking-general-server'
import { RANKING_USD_COBERTURA } from '@/lib/ranking-usd'
import RankingUsdComisiones from './RankingUsdComisiones'
import { formatearPuntosGeneral,RANKING_GENERAL_COBERTURA,type FilaRankingGeneral } from '@/lib/ranking-general'

const superficie='mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7'
const enlace='inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white'
function Encabezado({titulo='Ranking general',usd=false}:{titulo?:string;usd?:boolean}){
 return <header><p className="text-xs uppercase tracking-[.14em] text-[#746A64]">Afiliadas · Clasificación privada</p><h2 className="mt-1 font-serif text-2xl font-semibold text-[#171413]">{titulo}</h2><p className="mt-2 text-xs leading-5 text-[#655B56]">{usd?RANKING_USD_COBERTURA:RANKING_GENERAL_COBERTURA}. Las ventas históricas no otorgan puntos automáticamente.</p></header>
}
export async function RankingGeneralAlumna({compacto=false,panelDiciembre=false}:{compacto?:boolean;panelDiciembre?:boolean}={}){
 const vista=await leerRankingGeneralPropio(),usd=usarFuenteRankingUsd()
 if(vista.estado==='deshabilitado'||vista.estado==='denegado')return null
 return <section id={compacto?undefined:"mi-ranking"} aria-label="Mi posición en el ranking general" className={panelDiciembre?"min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-6":superficie}>{panelDiciembre?<header><p className="text-xs font-medium text-[#746A64]">Tu progreso</p><h2 className="mt-1 font-serif text-2xl text-[#171413]">Mi ranking</h2><p className="mt-2 text-xs leading-5 text-[#655B56]">{usd?"1 USD de comisión verificada = 1 punto.":RANKING_GENERAL_COBERTURA}</p></header>:<Encabezado titulo="Mi ranking" usd={usd}/>}
  {vista.estado==='error'?<p role="alert" className="mt-4 text-sm text-[#655B56]">No pudimos comprobar tu clasificación. Actualizá tu página para consultar nuevamente.</p>
   :vista.estado==='sin_regla'?<><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[#F4EFEA] p-4"><p className="text-xs text-[#655B56]">Mis puntos</p><p className="mt-2 font-serif text-3xl text-[#294A38]">—</p></div><div className="rounded-2xl bg-[#F4EFEA] p-4"><p className="text-xs text-[#655B56]">Mi posición</p><p className="mt-2 font-serif text-3xl text-[#294A38]">—</p></div></div><p className="mt-3 text-sm text-[#655B56]">Flor todavía no definió la regla de puntos de esta edición.</p></>
   :vista.estado==='listo'?<><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[#F4EFEA] p-4"><p className="text-xs text-[#655B56]">Mis puntos</p><p className="mt-2 break-words font-serif text-3xl tabular-nums text-[#294A38]">{formatearPuntosGeneral(vista.puntos)}</p></div><div className="rounded-2xl bg-[#F4EFEA] p-4"><p className="text-xs text-[#655B56]">Mi posición</p><p className="mt-2 font-serif text-3xl tabular-nums text-[#294A38]">{vista.posicion===null?'—':`#${vista.posicion}`}</p></div></div>{vista.posicion===null&&<p className="mt-3 text-sm text-[#655B56]">Todavía no tenés actividad puntuada.</p>}</>:null}
 {usd&&vista.estado==='listo'&&(panelDiciembre?<details className="mt-3 border-t border-[#E7DDD5]"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-[#294A38]">Mis comisiones verificadas</summary><RankingUsdComisiones/></details>:compacto?<Link href="/inicio#mi-ranking" className={`${enlace} mt-4`}>Ver mis ventas</Link>:<RankingUsdComisiones/>)}
 </section>
}
function Filas({filas}:{filas:FilaRankingGeneral[]}){
 return <ol className="mt-4 divide-y divide-[#E7DDD5]" aria-label="Clasificación de afiliadas">{filas.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div className="flex min-w-0 items-center gap-3"><span className="min-w-12 tabular-nums font-medium text-[#294A38]">{row.posicion===null?'—':`#${row.posicion}`}</span><span className="min-w-0 break-words text-[#171413]">{row.nombre}</span></div><span className="font-medium tabular-nums text-[#655B56]">{row.posicion===null?'Sin actividad':`${formatearPuntosGeneral(row.puntos)} puntos`}</span></li>)}</ol>
}
export async function RankingGeneralFlor({completo=false}:{completo?:boolean}){
 const vista=await leerRankingGeneralFlor(),usd=usarFuenteRankingUsd()
 if(vista.estado==='deshabilitado'||vista.estado==='denegado')return completo?<p role="status" className="p-5">El ranking general no está disponible.</p>:null
 return <section aria-label="Ranking general de afiliadas" className={superficie}><Encabezado titulo={completo?'Ranking general':'Top afiliadas'} usd={usd}/>
  {vista.estado==='error'?<p role="alert" className="mt-4 text-sm text-[#655B56]">No pudimos comprobar la clasificación completa. Actualizá la página; no mostramos cifras parciales.</p>
  :vista.estado==='sin_regla'?<><p className="mt-4 text-sm text-[#655B56]">{vista.filas.length} afiliadas activas elegibles. Flor todavía no definió la regla de puntos.</p>{completo&&vista.filas.length>0&&<Filas filas={vista.filas}/>}<div className="mt-3 flex flex-wrap gap-3"><Link href="/admin/resultados" className={enlace}>Revisar la regla de la edición</Link>{!completo&&<Link href="/admin/ranking-general" className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-5 py-3 text-sm font-medium text-[#294A38]">Ver ranking general</Link>}</div></>
  :vista.estado==='listo'?<>
    <p className="mt-4 text-sm text-[#655B56]">{vista.filas.length} afiliadas activas elegibles.</p>
    {completo?(vista.filas.length>0?<Filas filas={vista.filas}/>:<p className="mt-3 text-sm">Todavía no hay afiliadas activas elegibles.</p>)
      :vista.filas.some(row=>row.posicion!==null)?<><Filas filas={vista.filas.filter(row=>row.posicion!==null).slice(0,3)}/><Link href="/admin/ranking-general" className={`${enlace} mt-4`}>Ver ranking general</Link></>:<><p className="mt-3 text-sm text-[#655B56]">Todavía no hay ventas con puntos aprobados.</p><Link href="/admin/ranking-general" className={`${enlace} mt-4`}>Ver ranking general</Link></>}
  </>:null}
  {usd&&completo&&vista.estado==='listo'&&<RankingUsdComisiones admin/>}
  {completo&&<Link href="/admin" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Volver al panel</Link>}
 </section>
}
