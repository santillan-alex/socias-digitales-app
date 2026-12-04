import { cotizarEnvioCliente,HEADERS_ENVIO } from '@/lib/envios-catalogo-server'
import { leerImagenAcotada,ImagenDemasiadoGrande } from '@/lib/class-cover-server'
export const runtime='nodejs'
const json=(body:object,status:number)=>Response.json(body,{status,headers:HEADERS_ENVIO})
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return json({estado:'error',mensaje:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json({estado:'error',mensaje:'Solicitud no válida.'},415)
 let input:unknown
 try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch(e){return json({estado:'error',mensaje:'Revisá el envío.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const r=await cotizarEnvioCliente(input);return json(r.cotizacion,r.status)
}
