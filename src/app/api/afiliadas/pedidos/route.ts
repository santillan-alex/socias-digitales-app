import {whopJson} from '@/lib/whop-connection-server'
import {leerMisPedidosSeguimiento,informarPagoEnvioAfiliada} from '@/lib/whop-pedidos-seguimiento-server'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
export async function GET(request:Request){
 if(new URL(request.url).search)return whopJson({error:'Solicitud no válida.'},400)
 const r=await leerMisPedidosSeguimiento(),{status,...body}=r;return whopJson(body,status)
}

export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return whopJson({error:'Solicitud no válida.'},400)}
 const r=await informarPagoEnvioAfiliada(raw),{status,...body}=r;return whopJson(body,status)
}
