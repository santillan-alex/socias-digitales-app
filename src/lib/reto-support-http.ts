import 'server-only'
import {consultaSoporte,mutacionSoporte} from './reto-support'
import {errorSoporte,guardarSoporteReto,leerSoporteReto,abrirSoporteAdjunto} from './reto-support-server'
import {leerImagenAcotada,ImagenDemasiadoGrande} from './class-cover-server'
import {origenMetricasPermitido} from './metrics'
const json=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
export async function rutaSoporteReto(request:Request,admin=false){
 try{
  const url=new URL(request.url)
  if(request.method==='GET'){
   const query=consultaSoporte(url,admin);if(!query)return json({error:'Consulta no válida.'},400)
   const {status,...body}=await leerSoporteReto(admin,query);return json(body,status)
  }
  if(request.method!=='POST'||url.search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return json({error:'Solicitud no válida.'},403)
  const contentType=request.headers.get('content-type')??'',kind=contentType.split(';')[0].trim().toLowerCase()
  if(kind!=='application/json'&&kind!=='multipart/form-data')return json({error:'Solicitud no válida.'},415)
  let raw:unknown,adjunto:{bytes:Uint8Array;mime:string}|undefined
  try{
   if(kind==='application/json')raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,12000)))
   else{
    const max=3*1024*1024,data=await leerImagenAcotada(request,max+32_000)
    const form=await new Request(request.url,{method:'POST',headers:{'content-type':contentType},body:Uint8Array.from(data)}).formData()
    if([...form.keys()].sort().join(',')!=='adjunto,payload')throw new Error('invalid')
    const payload=form.get('payload'),file=form.get('adjunto')
    if(typeof payload!=='string'||payload.length>12000||!file||typeof file==='string'||file.size<=0||file.size>max||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('invalid')
    raw=JSON.parse(payload);adjunto={bytes:new Uint8Array(await file.arrayBuffer()),mime:file.type}
   }
  }catch(e){return json({error:e instanceof ImagenDemasiadoGrande?'Mensaje o imagen demasiado grande.':'Solicitud no válida.'},e instanceof ImagenDemasiadoGrande?413:400)}
  const input=mutacionSoporte(raw,admin,!!adjunto);if(!input)return json({error:'Revisá el mensaje antes de enviarlo.'},400)
  const {status,...body}=await guardarSoporteReto(admin,input,adjunto);return json(body,status)
 }catch{return json({error:errorSoporte(503).error},503)}
}

export async function rutaSoporteAdjunto(request:Request,admin:boolean,params:{id:string;seq:string}){
 if(request.method!=='GET'||new URL(request.url).search||! /^[1-9][0-9]{0,8}$/.test(params.seq))return json({error:'Imagen no disponible.'},404)
 return abrirSoporteAdjunto(admin,params.id,Number(params.seq))
}
