import { prepararMiCatalogoAutomatico,HEADERS_CATALOGO_PERSONAL } from '@/lib/catalogo-personal-server'
import { leerImagenAcotada } from '@/lib/class-cover-server'
export const runtime='nodejs'
export async function POST(request:Request){
 const url=new URL(request.url),json=(body:object,status:number)=>Response.json(body,{status,headers:HEADERS_CATALOGO_PERSONAL})
 if(request.headers.get('origin')!==url.origin||url.search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json({error:'Solicitud no válida.'},403)
 let input:unknown;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return json({error:'Solicitud no válida.'},400)}
 const r=await prepararMiCatalogoAutomatico(input)
 return r.muestra?json({muestra:r.muestra},r.status):json({error:'No se confirmó tu catálogo. Actualizá para comprobar el estado.'},r.status)
}
