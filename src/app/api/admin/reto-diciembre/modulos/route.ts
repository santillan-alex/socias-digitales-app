import {leerOrganizacionAdminReto,guardarOrganizacionAdminReto} from '@/lib/reto-modulos-server'
import {validarInputModuloReto} from '@/lib/reto-modulos'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'}})
export async function GET(request:Request){
 if(new URL(request.url).search)return json({error:'Solicitud no válida.'},400)
 const {status,...body}=await leerOrganizacionAdminReto();return json(body,status)
}
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return json({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,4096)))}catch(e){return json({error:'Revisá los datos del módulo.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const input=validarInputModuloReto(raw);if(!input)return json({error:'Revisá los datos del módulo.'},400)
 const {status,...body}=await guardarOrganizacionAdminReto(input);return json(body,status)
}
