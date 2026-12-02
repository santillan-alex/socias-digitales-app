import {guardarMiCodigoWhop} from '@/lib/whop-single-affiliate-server'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
import {whopJson} from '@/lib/whop-connection-server'
export const runtime='nodejs'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({error:'Solicitud no válida.'},415)
 let input:unknown
 try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1800)))}catch(e){return whopJson({error:'Revisá los datos.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const r=await guardarMiCodigoWhop(input)
 return r.status===200?whopJson({record:r.record,...(r.diagnostic?{diagnostic:r.diagnostic}:{})}):whopJson({error:'No pudimos confirmar la conexión.'},r.status)
}
