import {comprobarPendienteWhopRetoAdmin} from '@/lib/whop-reto-merchant-admin-server'
import {whopJson} from '@/lib/whop-connection-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({estado:'blocked',diagnostico:'invalid_request'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return whopJson({estado:'blocked',diagnostico:'invalid_request'},415)
 let raw:unknown
 // Preserve a readable body for the existing admin authorization helper.
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request.clone(),1024)))}catch{return whopJson({estado:'blocked',diagnostico:'invalid_request'},400)}
 const {status,...body}=await comprobarPendienteWhopRetoAdmin(request,raw)
 return whopJson(body,status)
}
