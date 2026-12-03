import { autorizarChequeoWhop, whopJson } from '@/lib/whop-connection-server'
import { leerPedidosWhop } from '@/lib/whop-orders-server'
import { agregarSeguimientoPedidosAdmin } from '@/lib/whop-pedidos-seguimiento-server'
import { origenMetricasPermitido } from '@/lib/metrics'
import { leerImagenAcotada } from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
export async function POST(request:Request){
 if(new URL(request.url).search||Number(request.headers.get('content-length')||0)!==0||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 try{if((await leerImagenAcotada(request,0)).byteLength!==0)return whopJson({error:'Solicitud no válida.'},403)}catch{return whopJson({error:'Solicitud no válida.'},403)}
 const auth=await autorizarChequeoWhop()
 if(auth.status!==200)return whopJson({error:'No pudimos comprobar tu acceso.'},auth.status)
 const result=await leerPedidosWhop()
 if(result.estado!=='lista')return whopJson(result)
 const tracked=await agregarSeguimientoPedidosAdmin(result.pedidos)
 return whopJson({...result,pedidos:tracked.pedidos,seguimientoEstado:tracked.estado})
}
