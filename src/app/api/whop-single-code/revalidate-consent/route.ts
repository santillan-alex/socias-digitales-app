import {revalidarConsentimientoMiWhopReto} from '@/lib/whop-single-affiliate-server'
import {whopJson} from '@/lib/whop-connection-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return whopJson({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return whopJson({error:'Solicitud no válida.'},400)}
 const r=await revalidarConsentimientoMiWhopReto(raw)
 return r.status===200?whopJson({record:r.record,diagnostic:r.diagnostic}):whopJson({error:'No pudimos comprobar la vinculación.',...(r.diagnostic?{diagnostic:r.diagnostic}:{})},r.status)
}
