export type PeriodoNegocioReto='7d'|'10d'|'mes'
export type TotalesNegocioReto={facturacionUSD:number;comisionUSD:number|null;ventas:number;comisionesSinVerificar:number}
export type DiaNegocioReto=TotalesNegocioReto&{fecha:string}
export type MetaNegocioReto={mes:string;objetivoUSD:number|null;objetivoARS:number|null;revision:number;facturacionUSD:number;editable:boolean}
export type DatosNegocioReto={estado:'lista';periodo:PeriodoNegocioReto;desde:string;hasta:string;tasaARS:1700;vistaPrevia:boolean;totales:TotalesNegocioReto;dias:DiaNegocioReto[];meta:MetaNegocioReto}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const exact=(v:Record<string,unknown>,k:string)=>Object.keys(v).sort().join(',')===k
const importe=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER
const entero=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const fechaValida=(v:unknown):v is string=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false
 const d=new Date(v+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v
}
const mesValido=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(v)
function totales(v:unknown):TotalesNegocioReto|null{
 if(!obj(v)||!exact(v,'comisionUSD,comisionesSinVerificar,facturacionUSD,ventas')||!importe(v.facturacionUSD)||!(v.comisionUSD===null||importe(v.comisionUSD))||!entero(v.ventas)||!entero(v.comisionesSinVerificar)||v.comisionesSinVerificar>v.ventas||(v.comisionesSinVerificar>0)!==(v.comisionUSD===null)||v.comisionUSD!==null&&v.comisionUSD>v.facturacionUSD+.01)return null
 return {facturacionUSD:v.facturacionUSD,comisionUSD:v.comisionUSD,ventas:v.ventas,comisionesSinVerificar:v.comisionesSinVerificar}
}
export function leerMetaNegocioRetoUI(v:unknown):MetaNegocioReto|null{
 if(!obj(v)||!exact(v,'editable,facturacionUSD,mes,objetivoARS,objetivoUSD,revision')||typeof v.editable!=='boolean'||!mesValido(v.mes)||!entero(v.revision)||v.revision>999999999||!importe(v.facturacionUSD))return null
 if(v.objetivoUSD===null?v.objetivoARS!==null||v.revision!==0:!importe(v.objetivoUSD)||v.objetivoUSD<=0||!importe(v.objetivoARS)||v.objetivoARS<=0||v.revision===0)return null
 return {mes:v.mes,objetivoUSD:v.objetivoUSD as number|null,objetivoARS:v.objetivoARS as number|null,revision:v.revision,facturacionUSD:v.facturacionUSD,editable:v.editable}
}
export function leerDatosNegocioRetoUI(v:unknown,periodo:PeriodoNegocioReto):DatosNegocioReto|null{
 if(!obj(v)||!exact(v,'desde,dias,estado,hasta,meta,periodo,tasaARS,totales,vistaPrevia')||v.estado!=='lista'||v.periodo!==periodo||v.tasaARS!==1700||typeof v.vistaPrevia!=='boolean'||!fechaValida(v.desde)||!fechaValida(v.hasta)||v.desde>v.hasta||!Array.isArray(v.dias))return null
 const t=totales(v.totales),m=leerMetaNegocioRetoUI(v.meta),longitud=Math.round((Date.parse(v.hasta+'T12:00:00Z')-Date.parse(v.desde+'T12:00:00Z'))/86400000)+1,max=periodo==='7d'?7:periodo==='10d'?10:31
 if(!t||!m||longitud>max||longitud!==v.dias.length)return null
 const dias:DiaNegocioReto[]=[]
 for(let i=0;i<v.dias.length;i++){
  const d=v.dias[i],expected=new Date(Date.parse(v.desde+'T12:00:00Z')+i*86400000).toISOString().slice(0,10)
  if(!obj(d)||!exact(d,'comisionUSD,comisionesSinVerificar,facturacionUSD,fecha,ventas')||d.fecha!==expected)return null
  const {fecha,...row}=d,t=totales(row);if(!t||typeof fecha!=='string')return null
  dias.push({fecha,...t})
 }
 if(dias.reduce((sum,d)=>sum+d.ventas,0)!==t.ventas||dias.reduce((sum,d)=>sum+d.comisionesSinVerificar,0)!==t.comisionesSinVerificar)return null
 return {estado:'lista',periodo,desde:v.desde,hasta:v.hasta,tasaARS:1700,vistaPrevia:v.vistaPrevia,totales:t,dias,meta:m}
}
export function confirmarMetaNegocioRetoUI(v:unknown,prev:MetaNegocioReto,objetivo:string):MetaNegocioReto|null{
 if(!obj(v)||!exact(v,'meta,ok')||v.ok!==true)return null
 const m=leerMetaNegocioRetoUI(v.meta)
 return m&&m.mes===prev.mes&&m.revision===prev.revision+1&&m.editable===true&&m.objetivoUSD===Number(objetivo)?m:null
}
export function objetivoRetoUI(v:unknown):string|null{
 if(typeof v!=='string'||v.length>16)return null
 const match=/^(0|[1-9]\d{0,9})(?:[.,](\d{1,2}))?$/.exec(v.trim())
 if(!match)return null
 const value=Number(match[1]+'.'+(match[2]??'0'))
 return value>0&&value<=1_000_000_000?value.toFixed(2):null
}
export function avanceMetaReto(meta:MetaNegocioReto|null){
 if(!meta||meta.objetivoUSD===null)return null
 const objetivo=Math.round(meta.objetivoUSD*100),facturado=Math.round(meta.facturacionUSD*100)
 return {porcentaje:Math.min(100,Math.floor(facturado/objetivo*100)),faltanteUSD:Math.max(0,objetivo-facturado)/100}
}
export const fechaArgentinaReto=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms)
export const monedaUSD=(v:number|null|undefined)=>v===null||v===undefined?'—':new Intl.NumberFormat('es-AR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',maximumFractionDigits:2}).format(v)
export const numeroRetoDashboard=(v:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(v)
export const etiquetaPeriodoReto:Record<PeriodoNegocioReto,string>={'7d':'Últimos 7 días','10d':'Últimos 10 días',mes:'Este mes'}
export function diasCalendarioReto(mes:string):{fecha:string;dia:number}[]|null{
 if(!mesValido(mes))return null
 const [year,m]=mes.split('-').map(Number),start=new Date(Date.UTC(year,m-1,1)),end=new Date(Date.UTC(year,m,0)),primera=(start.getUTCDay()+6)%7
 return [...Array.from({length:primera},()=>({fecha:'',dia:0})),...Array.from({length:end.getUTCDate()},(_,i)=>({fecha:mes+'-'+String(i+1).padStart(2,'0'),dia:i+1}))]
}
export function moverMesReto(mes:string,offset:number):string{
 const [year,m]=mes.split('-').map(Number)
 return new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7)
}
export type HitoCalendarioReto={id:string;titulo:string;fecha:string;enlace:string|null;accion:string}
export function leerHitosNegocioRetoUI(v:unknown):HitoCalendarioReto[]|null{
 if(!obj(v)||!exact(v,'hitos')||!Array.isArray(v.hitos)||v.hitos.length>1000)return null
 const result:HitoCalendarioReto[]=[],vistos=new Set<string>()
 for(const raw of v.hitos){
  if(!obj(raw)||!exact(raw,'accion,enlace,fecha,id,titulo')||typeof raw.id!=='string'||!raw.id||raw.id.length>240||vistos.has(raw.id)||typeof raw.titulo!=='string'||!raw.titulo.trim()||raw.titulo.length>400||typeof raw.fecha!=='string'||raw.fecha.length>50||!Number.isFinite(Date.parse(raw.fecha))||typeof raw.accion!=='string'||!raw.accion.trim()||raw.accion.length>200)return null
  let enlace:string|null=null
  if(raw.enlace!==null){if(typeof raw.enlace!=='string'||raw.enlace.length>2000)return null;try{const u=new URL(raw.enlace);if(u.protocol!=='https:'||u.username||u.password)return null;enlace=raw.enlace}catch{return null}}
  vistos.add(raw.id);result.push({id:raw.id,titulo:raw.titulo,fecha:raw.fecha,enlace,accion:raw.accion})
 }
 return result.sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha)||a.id.localeCompare(b.id))
}
