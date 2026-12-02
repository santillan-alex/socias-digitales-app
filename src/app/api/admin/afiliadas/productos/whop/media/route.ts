import { autorizarChequeoWhop, whopJson } from '@/lib/whop-connection-server'
import { origenMetricasPermitido } from '@/lib/metrics'
import { leerImagenAcotada } from '@/lib/class-cover-server'
import { adjuntarFotoWhopPiloto, bindingWhopFoto, MAX_WHOP_PHOTO_BYTES } from '@/lib/whop-media-pilot-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=40
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host'))||request.headers.get('x-confirmar-foto-publica')!=='publicar-solo-foto-aprobada')return whopJson({error:'Solicitud no válida.'},403)
 const auth=await autorizarChequeoWhop()
 if(auth.status!==200)return whopJson({error:'No pudimos comprobar tu acceso.'},auth.status)
 if(!bindingWhopFoto())return whopJson({estado:'deshabilitado'},404)
 const mime=request.headers.get('content-type')
 if(mime!=='image/jpeg'&&mime!=='image/png')return whopJson({estado:'imagen_invalida'},415)
 try{
  const bytes=await leerImagenAcotada(request,MAX_WHOP_PHOTO_BYTES)
  const result=await adjuntarFotoWhopPiloto(bytes,mime)
  return whopJson(result,result.estado==='confirmado'?200:409)
 }catch{return whopJson({estado:'imagen_invalida'},413)}
}
