import {consultarFormularioCliente,enviarFormularioCliente,envioClienteJson,reservarIngresoFormularioCliente} from '@/lib/reto-envio-cliente-link-server'
import {leerImagenAcotada,ImagenDemasiadoGrande} from '@/lib/class-cover-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
const invalid=(status=400)=>envioClienteJson({error:'Revisá la solicitud.'},status)
export async function POST(request:Request){
 const url=new URL(request.url);if(url.search||request.headers.get('origin')!==url.origin)return invalid(403)
 const type=request.headers.get('content-type')??'',json=type.split(';')[0].trim()==='application/json',multipart=type.startsWith('multipart/form-data;')
 if(!json&&!multipart)return invalid(415)
 const length=request.headers.get('content-length');if(length!==null&&(!/^[0-9]{1,9}$/.test(length)||Number(length)<1))return invalid()
 if(length!==null&&Number(length)>(json?256:3*1024*1024+32_000))return invalid(413)
 const admitted=await reservarIngresoFormularioCliente(request);if(admitted!==200)return envioClienteJson({error:admitted===429?'Intentá nuevamente en unos minutos.':'No pudimos abrir este formulario.'},admitted)
 try{
  if(json){
   const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,256)))
   if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!=='action,token'||x.action!=='consultar')return invalid()
   const {status,...body}=await consultarFormularioCliente(x.token);return envioClienteJson(body,status)
  }
  const bytes=await leerImagenAcotada(request,3*1024*1024+32_000),form=await new Request(request.url,{method:'POST',headers:{'content-type':type},body:Uint8Array.from(bytes)}).formData()
  const keys=[...form.keys()].sort().join(',');if(keys!=='datos,revision,token'&&keys!=='comprobante,datos,revision,token')return invalid()
  const token=form.get('token'),revision=form.get('revision'),datos=form.get('datos'),proof=form.get('comprobante')
  if(typeof token!=='string'||typeof revision!=='string'||! /^[012]$/.test(revision)||typeof datos!=='string'||datos.length>12_000||proof!==null&&(typeof proof==='string'||proof.size<=0||proof.size>3*1024*1024))return invalid()
  const {status,...body}=await enviarFormularioCliente({token,revision:Number(revision),datos:JSON.parse(datos)},proof?{bytes:new Uint8Array(await proof.arrayBuffer()),mime:proof.type}:undefined);return envioClienteJson(body,status)
 }catch(e){return invalid(e instanceof ImagenDemasiadoGrande?413:400)}
}
