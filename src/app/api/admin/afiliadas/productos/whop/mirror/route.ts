import {autorizarChequeoWhop,whopJson} from '@/lib/whop-connection-server'
import {leerEstadoEspejoWhop,publicarEspejoWhop} from '@/lib/whop-public-catalog-server'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=40
export async function GET(request:Request){
 if(new URL(request.url).search)return whopJson({error:'Solicitud no válida.'},400)
 const auth=await autorizarChequeoWhop();if(auth.status!==200)return whopJson({error:'No pudimos comprobar tu acceso.'},auth.status)
 const r=await leerEstadoEspejoWhop();return whopJson(r,r.status)
}
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host'))||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({error:'Solicitud no válida.'},403)
 const auth=await autorizarChequeoWhop();if(auth.status!==200)return whopJson({error:'No pudimos comprobar tu acceso.'},auth.status)
 let body:unknown;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,16000)))}catch{return whopJson({error:'Solicitud no válida.'},400)}
 const r=await publicarEspejoWhop(body);return whopJson(r,r.status)
}
