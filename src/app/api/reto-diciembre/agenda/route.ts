import {leerMiAgendaPersonal,guardarMiAgendaPersonal} from '@/lib/reto-agenda-personal-server'
import {rangoAgendaPersonal,validarAgendaPersonal} from '@/lib/reto-agenda-personal'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'}})
export async function GET(request:Request){
 const rango=rangoAgendaPersonal(new URL(request.url))
 if(!rango)return json({error:'Elegí un rango válido de hasta 42 días.'},400)
 const {status,...body}=await leerMiAgendaPersonal(rango);return json(body,status)
}
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return json({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,8192)))}catch(e){return json({error:'Revisá los datos de tu agenda.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const input=validarAgendaPersonal(raw);if(!input)return json({error:'Revisá los datos de tu agenda.'},400)
 const {status,...body}=await guardarMiAgendaPersonal(input);return json(body,status)
}
