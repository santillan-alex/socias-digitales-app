import {whopJson} from '@/lib/whop-connection-server'
import {leerHistorialSeguimientoAdmin,guardarSeguimientoPedidoAdmin,leerDetalleEnvioAdmin,datosEnvioHabilitados} from '@/lib/whop-pedidos-seguimiento-server'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request){
 const q=new URL(request.url).searchParams
 if(q.size!==0&&(q.size!==1||q.getAll('id').length!==1||!q.get('id')))return whopJson({error:'Solicitud no válida.'},400)
 const r=q.size===1?await leerDetalleEnvioAdmin(q.get('id')!):await leerHistorialSeguimientoAdmin(),{status,...body}=r;return whopJson(body,status)
}
export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 let raw:unknown,proof:{bytes:Uint8Array;mime:string}|undefined
 const contentType=request.headers.get('content-type')??'',max=3*1024*1024
 try{
  if(contentType.startsWith('multipart/form-data;')&&datosEnvioHabilitados()){
   const data=await leerImagenAcotada(request,max+32_000)
   const form=await new Request(request.url,{method:'POST',headers:{'content-type':contentType},body:Uint8Array.from(data)}).formData()
   if([...form.keys()].sort().join(',')!=='comprobante,payload')throw new Error('invalid')
   const payload=form.get('payload'),file=form.get('comprobante')
   if(typeof payload!=='string'||payload.length>12_000||!file||typeof file==='string'||file.size<=0||file.size>max)throw new Error('invalid')
   raw=JSON.parse(payload)
   proof={bytes:new Uint8Array(await file.arrayBuffer()),mime:file.type}
  }else {if(!contentType.startsWith('application/json'))throw new Error('invalid');raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,datosEnvioHabilitados()?16_000:1024)))}
 }catch{return whopJson({error:'Solicitud no válida.'},400)}
 const r=await guardarSeguimientoPedidoAdmin(raw,proof),{status,...body}=r;return whopJson(body,status)
}
