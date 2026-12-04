import {whopJson} from '@/lib/whop-connection-server'
import {listarMensajesDiariosRetoAdmin,guardarMensajeDiarioRetoAdmin} from '@/lib/reto-mensaje-diario-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(request:Request){
 if(new URL(request.url).search)return whopJson({error:'Solicitud no válida.'},400)
 const {status,...body}=await listarMensajesDiariosRetoAdmin();return whopJson(body,status)
}
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return whopJson({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,2048)))}catch{return whopJson({error:'Revisá el mensaje.'},400)}
 const {status,...body}=await guardarMensajeDiarioRetoAdmin(request,raw);return whopJson(body,status)
}
