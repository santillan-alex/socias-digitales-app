import { autorizarChequeoWhop,whopJson } from '@/lib/whop-connection-server'
import { comprobarAfiliacionPilotoWhop } from '@/lib/whop-affiliate-pilot-server'
import { origenMetricasPermitido } from '@/lib/metrics'
import { leerImagenAcotada } from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=25
export async function POST(request:Request){
 // One explicit, same-origin, bodyless action. No external requests on page
 // load, link prefetch, requests with data, or unauthorized sessions.
 if(new URL(request.url).search||Number(request.headers.get('content-length')||0)!==0||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 // Next Node can present an empty stream even for a bodyless browser POST.
 // Reject any actual byte, accepting only genuinely empty bodies.
 try{const bytes=await leerImagenAcotada(request,0);if(bytes.byteLength!==0)return whopJson({error:'Solicitud no válida.'},403)}catch{return whopJson({error:'Solicitud no válida.'},403)}
 const auth=await autorizarChequeoWhop()
 if(auth.status!==200)return whopJson({error:auth.status===401?'Iniciá sesión.':auth.status===403?'Solo administradores activos.':'No pudimos comprobar tu acceso.'},auth.status)
 return whopJson(await comprobarAfiliacionPilotoWhop())
}
