'use client'
import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {avanceMetaReto,confirmarMetaNegocioRetoUI,etiquetaPeriodoReto,leerDatosNegocioRetoUI,monedaUSD,numeroRetoDashboard,objetivoRetoUI,type DatosNegocioReto,type DiaNegocioReto,type MetaNegocioReto,type PeriodoNegocioReto} from '@/lib/reto-negocio-dashboard-ui'
import RetoCalendarioNegocio,{type AgendaNegocioReto} from './RetoCalendarioNegocio'
import s from './RetoNegocioDashboard.module.css'
const periodos:PeriodoNegocioReto[]=['7d','10d','mes']
const api='/api/reto-diciembre/negocio'
const pesos=(valor:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}).format(valor)
const fechaCorta=(v:string)=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(v+'T12:00:00Z'))
const nombreMes=(v:string)=>new Intl.DateTimeFormat('es-AR',{month:'long',timeZone:'UTC'}).format(new Date(v+'-01T12:00:00Z'))
function Icono({tipo}:{tipo:'meta'|'grafico'|'copiar'|'check'|'moneda'|'puntos'|'anterior'|'siguiente'}){
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{tipo==='meta'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:tipo==='grafico'?<path d="M4 3v17h17M8 15l4-5 4 2 5-7"/>:tipo==='copiar'?<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>:tipo==='moneda'?<><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h1m10 0h1"/></>:tipo==='puntos'?<><path d="m12 3 2.5 5.5 6 .7-4.5 4 1.4 6L12 16l-5.4 3.2 1.4-6-4.5-4 6-.7L12 3Z"/></>:tipo==='anterior'?<path d="m14 6-6 6 6 6"/>:tipo==='siguiente'?<path d="m10 6 6 6-6 6"/>:<path d="m5 12 4 4L19 6"/>}</svg>
}
export function RetoCopiarCatalogo({ruta}:{ruta:string}){
 const [estado,setEstado]=useState<'inicial'|'copiado'|'manual'>('inicial'),input=useRef<HTMLInputElement|null>(null)
 const alias=ruta.slice('/catalogo/'.length),url=/^\/catalogo\/[a-z]+(?:-[a-z]+)*$/.test(ruta)&&alias.length>=3&&alias.length<=32?'https://app.sociasdigitales.com'+ruta:null
 if(!url)return null
 async function copiar(){try{await navigator.clipboard.writeText(url!);setEstado('copiado')}catch{setEstado('manual');requestAnimationFrame(()=>{input.current?.focus();input.current?.select()})}}
 return <div className={s.copyWrap}><button type="button" className={s.copyButton} onClick={()=>void copiar()}><Icono tipo={estado==='copiado'?'check':'copiar'}/>{estado==='copiado'?'Enlace copiado':'Copiar enlace del catálogo'}</button>{estado==='manual'&&<label className={s.copyManual}>Copiá tu enlace<input ref={input} value={url} readOnly onFocus={e=>e.currentTarget.select()}/></label>}<span role="status" className={s.srOnly}>{estado==='copiado'?'Tu enlace está listo para compartir.':''}</span></div>
}
function AnilloMeta({porcentaje,desconocido=false}:{porcentaje:number|null;desconocido?:boolean}){
 const circ=2*Math.PI*47
 return <div className={s.ringFrame} aria-label={desconocido?'Objetivo por comprobar':porcentaje===null?'Sin objetivo definido':`${porcentaje}% del objetivo alcanzado`}>
  <svg className={s.goalRing} viewBox="0 0 116 116" aria-hidden="true">
   <circle cx="58" cy="58" r="47" stroke="#E5DED6" strokeWidth="9" fill="none"/>
   {porcentaje!==null&&<circle cx="58" cy="58" r="47" stroke="#294A38" strokeWidth="9" strokeLinecap="round" fill="none" strokeDasharray={circ} strokeDashoffset={circ*(1-porcentaje/100)} transform="rotate(-90 58 58)"/>}
  </svg><div className={s.ringCenter}><strong>{porcentaje===null?'—':porcentaje+'%'}</strong><span>{desconocido?'Por comprobar':porcentaje===null?'Sin definir':'Del objetivo'}</span></div>
 </div>
}
export function ObjetivoNegocioReto({meta,loading,error,ocupado,alGuardar}:{meta:MetaNegocioReto|null;loading:boolean;error:string;ocupado:boolean;alGuardar:(objetivo:string,meta:MetaNegocioReto)=>Promise<boolean>}){
 const [edit,setEdit]=useState(false),[valor,setValor]=useState(''),id=useId()
 const avance=avanceMetaReto(meta),valido=objetivoRetoUI(valor)
 const objetivoConfigurado=meta!==null&&meta.objetivoUSD!==null
 function editar(){if(!meta?.editable)return;setValor(meta?.objetivoUSD?.toString()??'');setEdit(true)}
 return <section className={`${s.goalCard} ${avance?.faltanteUSD===0?s.goalComplete:''}`} aria-label="Objetivo personal del Reto"><div className={s.cardHeading}><div><h3>Objetivo mensual</h3></div><span className={s.roundIcon}><Icono tipo="meta"/></span></div>
  {meta?<><p className={s.cardHint}>{nombreMes(meta.mes)} · Facturación verificada</p><AnilloMeta porcentaje={avance?.porcentaje??null}/>{objetivoConfigurado?<div className={s.goalNumbers}><p><span>Facturado</span><strong>{monedaUSD(meta.facturacionUSD)} <small>USD</small></strong></p><p><span>Objetivo</span><strong>{monedaUSD(meta.objetivoUSD)} <small>USD</small></strong></p></div>:<p className={s.goalPrompt}>Definí cuánto querés facturar este mes.</p>}
   {objetivoConfigurado&&meta.objetivoARS!==null&&<p className={s.goalEquivalent}>Equivale a {pesos(meta.objetivoARS)} ARS</p>}
   {avance&&<div className={`${s.missingMeta} ${avance.faltanteUSD===0?s.missingComplete:''}`}><span>{avance.faltanteUSD===0?<>¡Objetivo cumplido!</>:'Te falta'}</span>{avance.faltanteUSD>0&&<strong>{monedaUSD(avance.faltanteUSD)} USD</strong>}</div>}
   {meta.editable?(edit?<form className={s.goalEditor} onSubmit={e=>{e.preventDefault();if(valido&&!ocupado&&meta.editable)void alGuardar(valido,meta).then(ok=>{if(ok)setEdit(false)})}}><label htmlFor={id}>Nuevo objetivo (USD)</label><input id={id} inputMode="decimal" maxLength={16} placeholder="Ej. 500" value={valor} onChange={e=>setValor(e.currentTarget.value)} disabled={ocupado}/><div className={s.goalChips}>{['300','1000','1500'].map(n=><button type="button" onClick={()=>setValor(n)} disabled={ocupado} key={n}>{n}</button>)}</div><div className={s.goalActions}><button type="submit" className={s.primaryButton} disabled={ocupado||!valido}>{ocupado?'Guardando…':'Guardar'}</button><button type="button" className={s.smallButton} disabled={ocupado} onClick={()=>setEdit(false)}>Cancelar</button></div></form>:<button type="button" className={s.goalEdit} disabled={ocupado||loading} onClick={editar}>{objetivoConfigurado?'Editar objetivo':'Definir objetivo'} <span aria-hidden="true">↗</span></button>):<span className={s.closedGoal}>Edición finalizada</span>}
  </>:<><AnilloMeta porcentaje={null} desconocido/><p className={s.emptyText}>{loading?'Comprobando tu objetivo…':error||'Tu objetivo todavía no está disponible.'}</p></>}
 </section>
}
type SnapshotNegocio={facturacionUSD:number|null;comisionUSD:number|null;puntos:number|null}
const montoValido=(n:number|null|undefined)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null
/** Draw only real observations. Gaps in commission verification remain gaps. */
export function segmentosSerie(valores:readonly (number|null)[],width=240,height=54){
 const max=Math.max(0,...valores.filter((n):n is number=>n!==null)),pad=4
 const x=(i:number)=>pad+(width-2*pad)*(valores.length<=1?.5:i/(valores.length-1))
 const y=(n:number)=>height-pad-(height-2*pad)*(max>0?n/max:0)
 const paths:string[]=[],puntos:{x:number;y:number}[]=[]
 let tramo=''
 valores.forEach((n,i)=>{if(n===null){if(tramo)paths.push(tramo);tramo='';return}const punto={x:x(i),y:y(n)};puntos.push(punto);tramo+=(tramo?' L':'M')+punto.x.toFixed(2)+' '+punto.y.toFixed(2)})
 if(tramo)paths.push(tramo)
 return {paths,puntos}
}
function MiniSerie({valores,titulo}:{valores:readonly(number|null)[];titulo:string}){
 const id=useId(),fig=segmentosSerie(valores)
 if(!fig.puntos.length)return <div className={s.miniEmpty} aria-label={titulo}>{'—'}</div>
 return <svg className={s.miniChart} viewBox="0 0 240 54" role="img" aria-labelledby={id} preserveAspectRatio="none"><title id={id}>{titulo}</title>
  <line x1="4" x2="236" y1="50" y2="50" stroke="currentColor" opacity=".16" strokeDasharray="3 4"/>
  {fig.paths.map((d,i)=><path key={i} d={d} className={s.greenTrace} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}{fig.puntos.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={fig.puntos.length===1?2.7:1.4} fill="currentColor"/>)}
 </svg>
}
export function MetricasNegocioReto({data,periodo,negocio,loading,error}:{data:DatosNegocioReto|null;periodo:PeriodoNegocioReto;negocio?:SnapshotNegocio;loading:boolean;error:string}){
 const actual=data?.periodo===periodo&&!loading&&!error?data:null, fallback=periodo==='mes'&&!error&&loading&&!data?negocio:undefined
 const etiqueta = periodo==='mes'&&!actual&&!error&&loading&&!data?'de la edición':etiquetaPeriodoReto[periodo]
 const gross=actual?actual.totales.facturacionUSD:montoValido(fallback?.facturacionUSD),comision=actual?actual.totales.comisionUSD:montoValido(fallback?.comisionUSD),puntos=montoValido(negocio?.puntos)
 const ventaPromedio=actual&&actual.totales.ventas>0?actual.totales.facturacionUSD/actual.totales.ventas:null
 return <div className={s.metricGrid} aria-label="Indicadores de mi negocio">
  <article className={`${s.metricTile} ${s.grossTile}`}><div className={s.metricTop}><span>Mi facturación</span><span className={s.metricIcon}><Icono tipo="grafico"/></span></div><p className={s.metricValue}>{monedaUSD(gross)} <small>USD</small></p><div className={s.metricCaption}>{actual?etiquetaPeriodoReto[periodo]:etiqueta==='de la edición'?'Facturación de la edición':etiqueta}</div>{actual&&<div className={s.grossFacts}><div><span>Ventas</span><strong>{numeroRetoDashboard(actual.totales.ventas)}</strong></div><div><span>Promedio por venta</span><strong>{monedaUSD(ventaPromedio)} {ventaPromedio!==null&&<small>USD</small>}</strong></div></div>}</article>
  <article className={`${s.metricTile} ${s.commissionTile}`}><div className={s.metricTop}><span>Mi comisión</span><span className={s.metricIcon}><Icono tipo="moneda"/></span></div><p className={s.metricValue}>{monedaUSD(comision)} <small>USD</small></p><div className={s.metricCaption}>{actual?etiquetaPeriodoReto[periodo]:etiqueta==='de la edición'?'Comisiones de la edición':etiqueta}{(actual?.totales.comisionUSD===null||fallback?.comisionUSD===null)?<span>Por verificar</span>:null}</div>{actual&&<MiniSerie valores={actual.dias.map(d=>d.comisionUSD)} titulo="Comisión verificada por día; los días pendientes se dejan sin traza"/>}</article>
  <article className={`${s.metricTile} ${s.pointsTile}`}><div className={s.metricTop}><span>Mis puntos</span><span className={s.metricIcon}><Icono tipo="puntos"/></span></div><p className={s.metricValue}>{puntos===null?'—':numeroRetoDashboard(puntos)} <small>pts</small></p><div className={s.metricCaption}>Ranking de esta edición</div><p className={s.pointsRule}>1 USD facturado = 1 punto</p></article>
 </div>
}
function trazos(dias:DiaNegocioReto[]){
 const width=600,height=270,left=48,right=12,top=20,bottom=32,grafW=width-left-right,grafH=height-top-bottom,max=Math.max(0,...dias.map(d=>Math.max(d.facturacionUSD,d.comisionUSD??0)))
 const scale=max===0?1:Math.pow(10,Math.floor(Math.log10(max))),maxY=max===0?0:Math.ceil(max/scale)*scale
 const step=grafW/Math.max(dias.length,1),y=(n:number)=>top+grafH*(1-(maxY?n/maxY:0)),puntos=dias.map((d,i)=>({x:left+step*(i+.5),y:y(d.facturacionUSD),cy:d.comisionUSD===null?null:y(d.comisionUSD),d}))
 return {width,height,left,right,top,bottom,grafW,grafH,maxY,step,puntos}
}
export function GraficoVentasReto({dias}:{dias:DiaNegocioReto[]}){
 const [fechaElegida,setFechaElegida]=useState<string|null>(null),[tooltipAbierto,setTooltipAbierto]=useState(false)
 const fig=trazos(dias),{width,height,left,right,top,grafH,maxY,step,puntos}=fig,baseline=top+grafH,has=maxY>0
 const columnas=Math.min(22,step*.64),labels=[0,.25,.5,.75,1],hayVentas=dias.some(d=>d.ventas>0),cada=Math.max(1,Math.ceil(dias.length/7))
 const diasConVentas=dias.filter(d=>d.ventas>0).length,mejorDia=dias.reduce<DiaNegocioReto|null>((best,d)=>d.facturacionUSD>0&&(!best||d.facturacionUSD>best.facturacionUSD)?d:best,null)
 const preferida=dias.reduce<string|null>((ultima,d)=>d.ventas>0?d.fecha:ultima,null)??dias[dias.length-1]?.fecha??null
 const activa=dias.some(d=>d.fecha===fechaElegida)?fechaElegida:preferida,indice=dias.findIndex(d=>d.fecha===activa),dia=indice>=0?dias[indice]:null,punto=indice>=0?puntos[indice]:null
 const titleId=useId(),comisiones:string[]=[];let tramo=''
 for(const p of puntos){if(p.cy===null){if(tramo)comisiones.push(tramo);tramo='';continue}tramo+=(tramo?' L':'M')+p.x.toFixed(1)+' '+p.cy.toFixed(1)}if(tramo)comisiones.push(tramo)
 function cambiarDia(delta:number){const otro=dias[indice+delta];if(otro){setFechaElegida(otro.fecha);setTooltipAbierto(false)}}
 function seleccionar(fecha:string){setFechaElegida(fecha);setTooltipAbierto(true)}
 return <><div className={s.chartLegend}><span><i className={s.grossLegend}/>Facturación</span><span><i className={s.commissionLegend}/>Comisión</span>{dias.some(d=>d.comisionUSD===null)&&<span className={s.unverifiedLegend}>Comisiones pendientes: sin traza</span>}</div><div className={s.chartPlot}><svg viewBox={`0 0 ${width} ${height}`} className={s.chartGraph} role="img" aria-labelledby={titleId} preserveAspectRatio="xMidYMid meet" onPointerLeave={e=>{if(e.pointerType==='mouse')setTooltipAbierto(false)}}><title id={titleId}>{'Facturación y comisión diaria verificadas del período seleccionado en dólares. '+(has?'Consulta el detalle por día debajo del gráfico.':hayVentas?'Facturación visible menor a un centavo de dólar.':'No hubo ventas verificadas.')}</title>
  {labels.map(frac=>{const y=baseline-frac*grafH;return <g key={frac}><line x1={left} x2={width-right} y1={y} y2={y} stroke="#E9E2DC" strokeWidth=".8"/>{(has||frac===0)&&<text x={left-7} y={y+3} textAnchor="end" fill="#655B56" fontSize="11.5" fontFamily="Arial">{maxY>=1000?new Intl.NumberFormat('es-AR',{notation:'compact',maximumFractionDigits:1}).format(maxY*frac):numeroRetoDashboard(maxY*frac)}</text>}</g>})}
  {punto&&<rect className={s.chartFocusBand} x={punto.x-step/2+1} y={top} width={Math.max(0,step-2)} height={grafH} rx="5"/>}
  {puntos.map(({x,y,d},i)=><rect key={d.fecha} className={`${s.chartBar} ${d.fecha===activa?s.chartBarActive:''}`} x={x-columnas/2} y={y} width={columnas} height={Math.max(0,baseline-y)} fill="#E6A8BC" fillOpacity=".88" rx="5" style={{animationDelay:`${Math.min(i*20,180)}ms`}}><title>{fechaCorta(d.fecha)+' · '+monedaUSD(d.facturacionUSD)+' USD · '+d.ventas+' ventas'}</title></rect>)}
  {comisiones.map((d,i)=><path key={i} d={d} fill="none" stroke="#294A38" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>)}
  {puntos.filter(p=>p.cy!==null&&p.d.comisionUSD!==null&&p.d.comisionUSD>0).map(p=><circle key={p.d.fecha} cx={p.x} cy={p.cy!} r={p.d.fecha===activa?4:3} fill="#294A38" stroke="#fffdfa" strokeWidth="1"/>)}
  {puntos.filter((_,i)=>i%cada===0||i===puntos.length-1).map(({x,d},i,all)=>i===all.length-1&&i>0&&x-all[i-1].x<26?null:<text key={d.fecha} x={x} y={height-8} textAnchor="middle" fill="#655B56" fontSize="12" fontFamily="Arial">{d.fecha.slice(-2)}</text>)}
  {puntos.map(({x,d})=><rect key={'hit-'+d.fecha} data-dia={d.fecha} className={s.chartHit} x={x-step/2} y={top} width={step} height={grafH} fill="transparent" aria-hidden="true" onPointerEnter={e=>{if(e.pointerType==='mouse')seleccionar(d.fecha)}} onPointerDown={()=>seleccionar(d.fecha)} onClick={()=>seleccionar(d.fecha)}/>)}
 </svg>{tooltipAbierto&&dia&&punto&&<div className={s.chartTooltip} style={{left:`clamp(78px,${(punto.x/width)*100}%,calc(100% - 78px))`}} aria-hidden="true"><strong>{fechaCorta(dia.fecha)}</strong><span>Facturación {monedaUSD(dia.facturacionUSD)} USD</span><span>{dia.ventas} {dia.ventas===1?'venta':'ventas'} · {dia.comisionUSD===null?'Comisión por verificar':monedaUSD(dia.comisionUSD)+' USD comisión'}</span></div>}</div>
 {!has?<p className={s.chartEmpty}>{hayVentas?'Facturación visible menor a US$0,01.':'Sin ventas verificadas en este período.'}</p>:<div className={s.chartInsights}><div><span>Días con ventas</span><strong>{numeroRetoDashboard(diasConVentas)}</strong></div>{mejorDia&&<div><span>Mejor día · {fechaCorta(mejorDia.fecha)}</span><strong>{monedaUSD(mejorDia.facturacionUSD)} <small>USD</small></strong></div>}</div>}
 {dia&&<div className={s.chartDay}><div className={s.chartDayNav}><button type="button" className={s.chartDayArrow} aria-label="Día anterior" disabled={indice<=0} onClick={()=>cambiarDia(-1)}><Icono tipo="anterior"/></button><div><span>Detalle del día · USD</span><strong>{fechaCorta(dia.fecha)}</strong></div><button type="button" className={s.chartDayArrow} aria-label="Día siguiente" disabled={indice>=dias.length-1} onClick={()=>cambiarDia(1)}><Icono tipo="siguiente"/></button></div><div className={s.chartDayValues} aria-live="polite" aria-atomic="true"><div><span>Facturación</span><strong>{monedaUSD(dia.facturacionUSD)}</strong></div><div><span>Comisión</span><strong>{dia.comisionUSD===null?'—':monedaUSD(dia.comisionUSD)}</strong>{dia.comisionUSD===null&&<small>Por verificar</small>}</div><div><span>Ventas</span><strong>{numeroRetoDashboard(dia.ventas)}</strong></div><span className={s.srOnly}>{fechaCorta(dia.fecha)}</span></div></div>}
 <details className={s.chartDetails}><summary>Ver detalle diario</summary><div className={s.dailyTable}>{dias.map(d=><div key={d.fecha} className={s.dailyRow}><span>{fechaCorta(d.fecha)}</span><strong>{monedaUSD(d.facturacionUSD)} USD</strong><span className={s.dailyCommission}>{d.comisionUSD===null?'Comisión por verificar':monedaUSD(d.comisionUSD)+' USD comisión'}</span><small>{d.ventas} {d.ventas===1?'venta':'ventas'}</small></div>)}</div></details></>
}
export function VentasNegocioReto({data,periodo,loading,error,ocupado,alPeriodo,reintentar,integrado=false}:{data:DatosNegocioReto|null;periodo:PeriodoNegocioReto;loading:boolean;error:string;ocupado:boolean;integrado?:boolean;alPeriodo:(p:PeriodoNegocioReto)=>void;reintentar:()=>void}){
 return <section className={s.chartCard} aria-label="Evolución de ventas verificadas"><div className={s.cardHeading}><div><h3>Evolución de ventas</h3></div><button type="button" disabled={ocupado||loading} className={s.smallButton} aria-label="Actualizar ventas del período" onClick={reintentar}>Actualizar</button></div>
 {!integrado&&<div className={s.periodos} aria-label="Período de ventas">{periodos.map(p=><button onClick={()=>alPeriodo(p)} disabled={ocupado} type="button" key={p} aria-pressed={p===periodo}>{p==='7d'?'7 días':p==='10d'?'10 días':'Mes'}</button>)}</div>}
 {data&&data.periodo===periodo&&!loading&&!error?<>{!integrado&&<div className={s.chartTotal}><div><span>{etiquetaPeriodoReto[periodo]} · USD</span><strong>{monedaUSD(data.totales.facturacionUSD)}</strong></div><span className={s.saleCount}>{data.totales.ventas} {data.totales.ventas===1?'venta':'ventas'}</span></div>}<p className={s.chartRange}>{fechaCorta(data.desde)} – {fechaCorta(data.hasta)}</p><GraficoVentasReto key={periodo} dias={data.dias}/>{!integrado&&<div className={s.chartFooter}><div><span>Comisión del período</span><strong>{monedaUSD(data.totales.comisionUSD)} <small>USD</small></strong></div>{data.totales.comisionUSD===null&&<small>Por verificar</small>}</div>}</>:<div className={s.chartPlaceholder} role={error?'alert':'status'}><span className={s.chartPlaceholderIcon}><Icono tipo="grafico"/></span><p>{loading?'Comprobando tus ventas…':error||'No pudimos comprobar tus ventas.'}</p>{!loading&&<button type="button" className={s.smallButton} onClick={reintentar}>Reintentar</button>}</div>}
 </section>
}
export default function RetoNegocioDashboard({agenda,calendario,negocio,herramientas}:{agenda?:AgendaNegocioReto;calendario?:ReactNode;negocio?:SnapshotNegocio;herramientas?:ReactNode}){
 const [periodo,setPeriodo]=useState<PeriodoNegocioReto>('mes'),[datos,setDatos]=useState<DatosNegocioReto|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[goalError,setGoalError]=useState(''),[goalSaved,setGoalSaved]=useState(''),[saving,setSaving]=useState(false),[seq,setSeq]=useState(0)
 const write=useRef<AbortController|null>(null)
 useEffect(()=>{
  const c=new AbortController();let desmontado=false
  const timeout=setTimeout(()=>{c.abort();if(!desmontado){setDatos(null);setLoading(false);setError('La consulta demoró más de lo esperado. Volvé a intentar.')}},18000)
  void fetch(api+'?periodo='+periodo,{cache:'no-store',credentials:'same-origin',signal:c.signal}).then(async r=>{if(c.signal.aborted||desmontado)return;const d=r.ok?leerDatosNegocioRetoUI(await r.json(),periodo):null;if(!d)throw Object.assign(Error(),{status:r.status});if(!c.signal.aborted&&!desmontado){setDatos(d);setLoading(false);setError('')}}).catch(e=>{if(c.signal.aborted||desmontado)return;setDatos(null);setLoading(false);setError(e?.status===401||e?.status===403?'No pudimos comprobar tu acceso. Volvé a ingresar.':e?.status===404?'Los datos del Reto todavía no están disponibles.':'No pudimos comprobar tus ventas.');}).finally(()=>clearTimeout(timeout))
  return()=>{desmontado=true;clearTimeout(timeout);c.abort()}
 },[periodo,seq])
 useEffect(()=>()=>{const c=write.current;write.current=null;c?.abort()},[])
 function cargar(p:PeriodoNegocioReto){if(saving)return;setPeriodo(p);setLoading(true);setError('');setGoalError('');setSeq(n=>n+1)}
 async function guardar(objetivo:string,meta:MetaNegocioReto):Promise<boolean>{
  if(write.current||saving||loading||!datos||!meta.editable||meta.revision!==datos.meta.revision)return false
  const c=new AbortController();write.current=c;setSaving(true);setGoalError('');setGoalSaved('');const timeout=setTimeout(()=>c.abort(),18000)
  try{const r=await fetch(api,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({mes:meta.mes,revision:meta.revision,objetivoUSD:objetivo}),signal:c.signal}),d=r.ok?confirmarMetaNegocioRetoUI(await r.json(),meta,objetivo):null;if(!d){if(r.status===401||r.status===403)setDatos(null);throw Error()}if(!c.signal.aborted){setDatos(prev=>prev?{...prev,meta:d}:prev);setGoalSaved('Objetivo actualizado.');return true}}
  catch{if(write.current===c){setGoalError('No pudimos confirmar el objetivo. Volvé a actualizar antes de reintentar.');setLoading(true);setSeq(n=>n+1)}}
  finally{clearTimeout(timeout);if(write.current===c){write.current=null;setSaving(false)}}
  return false
 }
 return <><section className={s.analyticsHeading} aria-label="Mi rendimiento"><div><p className={s.analyticsKicker}>Mi rendimiento</p><h3>Resumen</h3></div><div className={s.periodos} aria-label="Período de ventas">{periodos.map(p=><button onClick={()=>cargar(p)} disabled={saving} type="button" key={p} aria-pressed={p===periodo}>{p==='7d'?'7 días':p==='10d'?'10 días':'Mes'}</button>)}</div></section>
 <MetricasNegocioReto data={datos} periodo={periodo} negocio={negocio} loading={loading} error={error}/>
 {herramientas}
 <div className={s.analyticsGrid}>
  <VentasNegocioReto data={datos} periodo={periodo} loading={loading} error={error} ocupado={saving} alPeriodo={cargar} reintentar={()=>cargar(periodo)} integrado/>
  <ObjetivoNegocioReto meta={datos?.meta??null} loading={loading} error={error} ocupado={saving||loading} alGuardar={guardar}/>
  <div className={s.agendaSlot}>{agenda?<RetoCalendarioNegocio agenda={agenda}/>:calendario?<div className={s.legacyAgenda}>{calendario}</div>:<RetoCalendarioNegocio/>}</div>
 </div>
 {datos?.vistaPrevia&&<p className={s.accountPreview}>Cuenta de prueba · estos importes no suman al ranking.</p>}
 {goalError&&<p role="alert" className={s.feedbackError}>{goalError}</p>}{goalSaved&&<p role="status" className={s.feedbackSuccess}>{goalSaved}</p>}
 </>
}
