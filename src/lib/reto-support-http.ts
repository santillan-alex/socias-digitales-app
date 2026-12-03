import 'server-only'
import {consultaSoporte,mutacionSoporte} from './reto-support'
import {errorSoporte,guardarSoporteReto,leerSoporteReto} from './reto-support-server'
import {leerImagenAcotada,ImagenDemasiadoGrande} from './class-cover-server'
import {origenMetricasPermitido} from './metrics'
const json=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
export async function rutaSoporteReto(request:Request,admin=false){
 try{
  const url=new URL(request.url)
  if(request.method==='GET'){
   const query=consultaSoporte(url,admin);if(!query)return json({error:'Consulta no válida.'},400)
   const {status,...body}=await leerSoporteReto(admin,query);return json(body,status)
  }
  if(request.method!=='POST'||url.search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return json({error:'Solicitud no válida.'},403)
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Solicitud no válida.'},415)
  let raw:unknown
  try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,12000)))}catch(e){return json({error:e instanceof ImagenDemasiadoGrande?'Mensaje demasiado largo.':'Solicitud no válida.'},e instanceof ImagenDemasiadoGrande?413:400)}
  const input=mutacionSoporte(raw,admin);if(!input)return json({error:'Revisá el mensaje antes de enviarlo.'},400)
  const {status,...body}=await guardarSoporteReto(admin,input);return json(body,status)
 }catch{return json({error:errorSoporte(503).error},503)}
}
