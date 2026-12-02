import 'server-only'
import { createHash } from 'node:crypto'
import { comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'

type Env=Record<string,string|undefined>
const BASE='https://api.whop.com/api/v1'
const VERSION='2026-12-01'
export const MAX_WHOP_PHOTO_BYTES=3*1024*1024
type Binding={product:string;variant:string;sku:string;sha:string}
type Result={estado:'deshabilitado'|'bloqueado'|'imagen_invalida'|'cuenta_no_verificada'|'producto_no_verificado'|'galeria_existente'|'archivo_no_confirmado'|'adjunto_no_confirmado'|'confirmado'}
const answer=(estado:Result['estado']):Result=>({estado})
const rec=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null
const exact=(v:unknown,prefix:string)=>typeof v==='string'&&new RegExp('^'+prefix+'_[A-Za-z0-9]{8,40}$').test(v)
export function bindingWhopFoto(env:Env=process.env):Binding|null{
 // Public media is cached and cannot be revoked. Do not set these flags until the
 // operator has approved the exact source hash and all other gallery writers
 // are stopped. No automatic schedule, batch, or general-purpose upload route.
 if(env.SOCIAS_WHOP_MEDIA_PILOT_ENABLED!=='true'||env.SOCIAS_WHOP_MEDIA_PUBLIC_APPROVED!=='true'||env.SOCIAS_WHOP_MEDIA_EXCLUSIVE_WRITER!=='true')return null
 const product=env.SOCIAS_WHOP_MEDIA_PRODUCT_ID,variant=env.SOCIAS_WHOP_MEDIA_VARIANT_ID,sku=env.SOCIAS_WHOP_MEDIA_SKU,sha=env.SOCIAS_WHOP_MEDIA_SHA256
 if(!exact(product,'prod')||!exact(variant,'plan')||typeof sku!=='string'||!/^\d{8,15}$/.test(sku)||typeof sha!=='string'||!(/^[a-f0-9]{64}$/).test(sha))return null
 return {product:product!,variant:variant!,sku,sha}
}
export function galeriaVerificada(raw:unknown,b:Binding):string[]|null{
 const p=rec(raw),account=rec(p?.account)
 if(!p||p.id!==b.product||account?.id!==WHOP_EXPECTED_BUSINESS||!Array.isArray(p.variants)||!p.variants.some(v=>{const row=rec(v);return row?.id===b.variant&&row.sku===b.sku})||!Array.isArray(p.gallery_images)||p.gallery_images.length>8)return null
 const gallery=p.gallery_images.map(v=>rec(v)?.id)
 if(!gallery.every(v=>exact(v,'file'))||new Set(gallery).size!==gallery.length)return null
 return gallery as string[]
}
export function destinoSubida(raw:unknown,mime:string){
 const x=rec(raw),headers=rec(x?.upload_headers)
 if(!x||!exact(x.id,'file')||x.upload_status!=='pending'||x.visibility!=='public'||x.content_type!==mime||typeof x.upload_url!=='string'||!headers)return null
 let u:URL
 try{u=new URL(x.upload_url)}catch{return null}
 // Official direct-upload guide uses this exact host. Never broaden to an
 // unknown S3 hostname or forward credentials to the presigned destination.
 if(u.protocol!=='https:'||u.hostname!=='upload.whop.com'||u.port||u.username||u.password||!u.pathname.startsWith('/uploads/')||u.hash||!u.search)return null
 const entries=Object.entries(headers)
 if(entries.length!==1||entries[0][0].toLowerCase()!=='content-type'||entries[0][1]!==mime)return null
 return {id:x.id as string,url:u.toString(),headers:{'Content-Type':mime}}
}
async function imagenExacta(bytes:Uint8Array,mime:string,b:Binding){
 if(bytes.length===0||bytes.length>MAX_WHOP_PHOTO_BYTES||!['image/jpeg','image/png'].includes(mime)||createHash('sha256').update(bytes).digest('hex')!==b.sha)return null
 const {default:sharp}=await import('sharp')
 const im=sharp(Buffer.from(bytes),{failOn:'warning',limitInputPixels:10_000_000}),m=await im.metadata()
 if(m.format!==(mime==='image/jpeg'?'jpeg':'png')||!m.width||!m.height||m.width<640||m.width>2560||m.height<360||m.height>1440||m.width*9!==m.height*16||(m.pages??1)!==1||m.exif||m.iptc||m.xmp)return null
 // Decode the complete image before upload to catch malformed/truncated bytes.
 await im.raw().toBuffer()
 return {width:m.width,height:m.height}
}
export async function adjuntarFotoWhopPiloto(bytes:Uint8Array,mime:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<Result>{
 const b=bindingWhopFoto(env)
 if(!b)return answer('deshabilitado')
 let size:{width:number;height:number}|null
 try{size=await imagenExacta(bytes,mime,b)}catch{return answer('imagen_invalida')}
 if(!size)return answer('imagen_invalida')
 const token=env.WHOP_API_KEY
 if(!token)return answer('cuenta_no_verificada')
 const total=AbortSignal.timeout(30_000)
 const request=async(path:string,version=VERSION,init:RequestInit={})=>{
  const response=await transporte(BASE+path,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.any([total,AbortSignal.timeout(6000)]),headers:{Authorization:'Bearer '+token,'Api-Version-Date':version,Accept:'application/json',...(init.headers??{})}})
  if(!response.ok){void response.body?.cancel().catch(()=>{});throw Error('provider')}
  return leerAcotado(response)
 }
 const product=()=>request('/products/'+b.product)
 try{
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return answer('cuenta_no_verificada')
  const before=galeriaVerificada(await product(),b)
  if(before===null)return answer('producto_no_verificado')
  // Narrow first-image pilot only. Never rewrite or erase an existing gallery.
  // Whop doesn't document conditional PATCH; exclusive writer is operational
  // prerequisite, not a concurrency guarantee offered by this code.
  if(before.length)return answer('galeria_existente')
  const ext=mime==='image/jpeg'?'jpg':'png'
  const created=destinoSubida(await request('/files','2026-08-21-1',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'socias-photo-'+b.product+'-'+b.sha},body:JSON.stringify({filename:b.sku+'-'+b.sha.slice(0,12)+'.'+ext,visibility:'public',multipart:false,byte_size:bytes.length})}),mime)
  if(!created)return answer('archivo_no_confirmado')
  const uploaded=await transporte(created.url,{method:'PUT',body:Buffer.from(bytes),headers:created.headers,redirect:'error',cache:'no-store',signal:AbortSignal.any([total,AbortSignal.timeout(8000)])})
  if(!uploaded.ok){void uploaded.body?.cancel().catch(()=>{});return answer('archivo_no_confirmado')}
  void uploaded.body?.cancel().catch(()=>{})
  let ready=false
  for(let i=0;i<4;i++){
   const f=rec(await request('/files/'+created.id,'2026-08-21-1'))
   if(!f||f.id!==created.id||f.content_type!==mime||f.visibility!=='public'||f.removed_by_moderation!==false||f.upload_status==='failed')return answer('archivo_no_confirmado')
   if(f.upload_status==='ready'){ready=f.size===bytes.length&&f.width===size.width&&f.height===size.height;break}
   if(f.upload_status!=='pending'&&f.upload_status!=='processing')return answer('archivo_no_confirmado')
   if(i<3)await new Promise(resolve=>setTimeout(resolve,750))
  }
  if(!ready)return answer('archivo_no_confirmado')
  const current=galeriaVerificada(await product(),b)
  if(current===null)return answer('producto_no_verificado')
  if(current.length)return answer('galeria_existente')
  const result=galeriaVerificada(await request('/products/'+b.product,VERSION,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({gallery_images:[{id:created.id}]})}),b)
  if(result?.length!==1||result[0]!==created.id)return answer('adjunto_no_confirmado')
  const after=galeriaVerificada(await product(),b)
  return answer(after?.length===1&&after[0]===created.id?'confirmado':'adjunto_no_confirmado')
 }catch{return answer('bloqueado')}
}
