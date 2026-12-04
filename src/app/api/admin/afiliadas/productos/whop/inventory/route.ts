import { autorizarChequeoWhop,whopJson } from '@/lib/whop-connection-server'
import { inventarioWhopHabilitado } from '@/lib/whop-inventory-server'
import { leerInventarioWhopParaEspejo } from '@/lib/whop-public-catalog-server'
import { origenMetricasPermitido } from '@/lib/metrics'
import { leerImagenAcotada } from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=40
export async function POST(request:Request){
 if(new URL(request.url).search||Number(request.headers.get('content-length')||0)!==0||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 try{const bytes=await leerImagenAcotada(request,0);if(bytes.byteLength!==0)return whopJson({error:'Solicitud no válida.'},403)}catch{return whopJson({error:'Solicitud no válida.'},403)}
 const auth=await autorizarChequeoWhop()
 if(auth.status!==200)return whopJson({error:'No pudimos comprobar tu acceso.'},auth.status)
 if(!inventarioWhopHabilitado())return whopJson({error:'La vista previa todavía no está habilitada.'},404)
 return whopJson(await leerInventarioWhopParaEspejo())
}
