import {solicitarAfiliacionWhopReto} from '@/lib/whop-reto-merchant-admin-server'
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
 const r=await solicitarAfiliacionWhopReto(raw)
 return r.status===200?whopJson({record:r.record,diagnostic:r.diagnostic,merchantRequested:true},200):whopJson({estado:r.estado??'unavailable'},r.status)
}
