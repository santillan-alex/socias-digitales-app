import {leerContactoPedidoAfiliada} from '@/lib/whop-pedidos-seguimiento-server'
import {whopJson} from '@/lib/whop-connection-server'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
/** On-demand read only; POST prevents accidental link prefetch or cross-origin requests. */
export async function POST(request:Request,ctx:{params:Promise<{id:string}>}){
 const url=new URL(request.url);if(url.search||request.headers.get('origin')!==url.origin)return whopJson({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return whopJson({error:'Solicitud no válida.'},415)
 try{const body:unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,16)));if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==0)return whopJson({error:'Solicitud no válida.'},400)}catch(e){return whopJson({error:'Solicitud no válida.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const {status,...body}=await leerContactoPedidoAfiliada((await ctx.params).id)
 return whopJson(body,status)
}
