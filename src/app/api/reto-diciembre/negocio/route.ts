import {consultarMiPanelNegocioReto,actualizarMiMetaNegocioReto} from '@/lib/reto-negocio-panel-server'
import {consultarPeriodoNegocioReto,validarMetaNegocioReto} from '@/lib/reto-negocio-panel'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'}})
export async function GET(request:Request){
 const periodo=consultarPeriodoNegocioReto(new URL(request.url))
 if(!periodo)return json({error:'Elegí un período válido.'},400)
 const {status,...body}=await consultarMiPanelNegocioReto(periodo)
 return json(body,status)
}
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return json({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return json({error:'Revisá la meta.'},400)}
 const input=validarMetaNegocioReto(raw);if(!input)return json({error:'Revisá la meta.'},400)
 const {status,...body}=await actualizarMiMetaNegocioReto(input);return json(body,status)
}
