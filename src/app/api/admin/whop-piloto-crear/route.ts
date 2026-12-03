import {ejecutarCrearWhopPiloto} from '@/lib/whop-explicit-affiliate-pilot-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
import {whopJson} from '@/lib/whop-connection-server'
export const runtime='nodejs'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(url.origin!=='https://app.sociasdigitales.com'||url.pathname!=='/api/admin/whop-piloto-crear'||request.headers.get('origin')!==url.origin||url.search||url.hash)return whopJson({status:'invalid_request'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({status:'invalid_request'},415)
 try{
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,64))
  const body:unknown=JSON.parse(raw)
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('confirm' in body)||body.confirm!==true)return whopJson({status:'invalid_request'},400)
 }catch{return whopJson({status:'invalid_request'},400)}
 const status=await ejecutarCrearWhopPiloto(request)
 return whopJson({status},status==='denied'?403:status==='disabled'?404:status==='unavailable'?503:200)
}
