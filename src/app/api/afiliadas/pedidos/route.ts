import {whopJson} from '@/lib/whop-connection-server'
import {leerMisPedidosSeguimiento,informarPagoEnvioAfiliada,leerDetalleEnvioAfiliada,datosEnvioHabilitados} from '@/lib/whop-pedidos-seguimiento-server'
import {origenMetricasPermitido} from '@/lib/metrics'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
export async function GET(request:Request){
 const q=new URL(request.url).searchParams
 if(q.size!==0&&(q.size!==1||q.getAll('id').length!==1||!q.get('id')))return whopJson({error:'Solicitud no válida.'},400)
 const r=q.size===1?await leerDetalleEnvioAfiliada(q.get('id')!):await leerMisPedidosSeguimiento(),{status,...body}=r;return whopJson(body,status)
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
 const keys=[...form.keys()].sort().join(','),v3=datosEnvioHabilitados(),seleccion=v3&&keys==='id,modalidad,revision'
 if(v3?!seleccion&&keys!=='comprobante,datosEnvio,id,revision'&&keys!=='datosEnvio,id,revision':keys!=='comprobante,id,revision')return whopJson({error:'Revisá los campos del envío.'},400)
 const id=form.get('id'),rev=form.get('revision'),proof=form.get('comprobante'),datos=form.get('datosEnvio')
 if(typeof id!=='string'||typeof rev!=='string'||! /^(0|[1-9][0-9]{0,8})$/.test(rev)||proof!==null&&(typeof proof==='string'||proof.size<=0||proof.size>max))return whopJson({error:'Revisá el comprobante de hasta 3 MB.'},400)
 let parsed:unknown
 if(v3&&!seleccion){try{if(typeof datos!=='string'||datos.length>12_000)throw new Error('invalid');parsed=JSON.parse(datos)}catch{return whopJson({error:'Revisá los datos del envío.'},400)}}
 const r=await informarPagoEnvioAfiliada({id,revision:Number(rev),...(seleccion?{modalidad:form.get('modalidad')}:v3?{datosEnvio:parsed}:{})},proof?{bytes:new Uint8Array(await proof.arrayBuffer()),mime:proof.type}:undefined),{status,...body}=r
 return whopJson(body,status)
}
