import {whopJson} from '@/lib/whop-connection-server'
import {leerMisPedidosSeguimiento,informarPagoEnvioAfiliada} from '@/lib/whop-pedidos-seguimiento-server'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
export async function GET(request:Request){
 if(new URL(request.url).search)return whopJson({error:'Solicitud no válida.'},400)
 const r=await leerMisPedidosSeguimiento(),{status,...body}=r;return whopJson(body,status)
}

export async function POST(request:Request){
 if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return whopJson({error:'Solicitud no válida.'},403)
 const contentType=request.headers.get('content-type'),max=3*1024*1024
 if(!contentType?.startsWith('multipart/form-data;'))return whopJson({error:'Adjuntá el comprobante del envío.'},415)
 let form:FormData
 try{
  const bytes=await leerImagenAcotada(request,max+32_000)
  form=await new Request(request.url,{method:'POST',headers:{'content-type':contentType},body:Uint8Array.from(bytes)}).formData()
 }catch(e){return whopJson({error:'Revisá el tamaño y formato del comprobante.'},e instanceof ImagenDemasiadoGrande?413:400)}
 if([...form.keys()].sort().join(',')!=='comprobante,id,revision')return whopJson({error:'Revisá los campos del envío.'},400)
 const id=form.get('id'),rev=form.get('revision'),proof=form.get('comprobante')
 if(typeof id!=='string'||typeof rev!=='string'||! /^(0|[1-9][0-9]{0,8})$/.test(rev)||!proof||typeof proof==='string'||proof.size<=0||proof.size>max)return whopJson({error:'Adjuntá el comprobante de hasta 3 MB.'},400)
 const r=await informarPagoEnvioAfiliada({id,revision:Number(rev)},{bytes:new Uint8Array(await proof.arrayBuffer()),mime:proof.type}),{status,...body}=r
 return whopJson(body,status)
}
