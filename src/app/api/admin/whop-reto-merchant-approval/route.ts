import {ejecutarAprobacionWhopReto} from '@/lib/whop-reto-merchant-admin-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
import {whopJson} from '@/lib/whop-connection-server'
export const runtime='nodejs'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({estado:'denied'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({estado:'invalid_request'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return whopJson({estado:'invalid_request'},400)}
 const estado=await ejecutarAprobacionWhopReto(request,raw)
 return whopJson({estado},estado==='denied'?403:estado==='invalid_request'?400:estado==='disabled'?404:estado==='unavailable'?503:200)
}
