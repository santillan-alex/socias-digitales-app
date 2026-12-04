import {emitirFormularioCliente,revocarFormularioCliente,estadoFormularioCliente,envioClienteJson} from '@/lib/reto-envio-cliente-link-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
const invalid=(status=400)=>envioClienteJson({error:'Solicitud no válida.'},status)
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){if(new URL(request.url).search)return invalid();const {status,...body}=await estadoFormularioCliente('own',(await params).id);return envioClienteJson(body,status)}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const url=new URL(request.url);if(url.search||request.headers.get('origin')!==url.origin)return invalid(403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return invalid(415)
 try{const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,256))),id=(await params).id;if(!x||typeof x!=='object'||Array.isArray(x))return invalid()
  const k=Object.keys(x).sort().join(','),r=x.action==='emitir'&&k==='action,revision'?await emitirFormularioCliente(id,{revision:x.revision}):x.action==='revocar'&&k==='action'?await revocarFormularioCliente(id):null
  if(!r)return invalid();const {status,...body}=r;return envioClienteJson(body,status)
 }catch{return invalid()}
}
