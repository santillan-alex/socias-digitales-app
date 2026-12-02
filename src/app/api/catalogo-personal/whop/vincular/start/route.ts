import {iniciarOAuthOwner} from '@/lib/whop-oauth-owner-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
import {whopJson} from '@/lib/whop-connection-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=40
export async function POST(request:Request){
 const url=new URL(request.url)
 if(url.origin!=='https://app.sociasdigitales.com'||url.search||request.headers.get('origin')!==url.origin||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({error:'Solicitud no válida.'},403)
 let raw:unknown;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,256)))}catch{return whopJson({error:'Solicitud no válida.'},400)}
 const r=await iniciarOAuthOwner(raw);return r.status===200?whopJson({url:r.url}):whopJson({error:'No pudimos iniciar la conexión.'},r.status)
}
