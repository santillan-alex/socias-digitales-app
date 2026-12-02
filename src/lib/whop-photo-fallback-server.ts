import 'server-only'
import {createHash} from 'node:crypto'
import {createAdminClient} from './supabase/admin'
import {pedirR2,r2Configurado} from './r2-upload'
import {leerImagenAcotada,esWebpPortada} from './class-cover-server'
import {fotoSociasPath,seleccionarFotosSocias,claveFotoSocias} from './whop-photo-fallback'
import {WHOP_MIRROR_KEY,mirrorSnapshot,type MirrorPublic} from './whop-public-catalog'
const FIELDS='account_id,product_id,variant_id,sku,source_sha256,asset_sha256,state,revision,approved_at'
const MAX_BYTES=3*1024*1024
type Env=Record<string,string|undefined>
export const fotosSociasHabilitadas=(env:Env=process.env)=>env.SOCIAS_WHOP_ESPEJO_HABILITADO==='true'&&env.SOCIAS_WHOP_FOTO_FALLBACK_SCHEMA_READY==='true'&&env.SOCIAS_WHOP_FOTO_FALLBACK_ENABLED==='true'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"}
const missing=()=>new Response(null,{status:404,headers})
async function bindings(db:ReturnType<typeof createAdminClient>,items:unknown,productId?:string){
 let q=db.from('whop_catalogo_photo_bindings').select(FIELDS,{count:'exact'}).eq('state','publicada').limit(60)
 if(productId)q=q.eq('product_id',productId)
 const r=await q
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return new Map()
 return seleccionarFotosSocias(items,r.data)
}
export async function agregarFotosSocias(publico:MirrorPublic,items:unknown,db?:ReturnType<typeof createAdminClient>):Promise<MirrorPublic>{
 if(!fotosSociasHabilitadas()||publico.estado!=='lista'||!publico.productos.length)return publico
 try{
  const fotos=await bindings(db??createAdminClient(),items)
  return {...publico,productos:publico.productos.map(p=>{const url=fotos.has(p.id)?fotoSociasPath(p.id):null;return url?{...p,foto:'disponible',fotoSociasUrl:url}:p})}
 }catch{return publico}
}
export async function servirFotoSocias(productId:string):Promise<Response>{
 if(!fotosSociasHabilitadas()||!fotoSociasPath(productId)||!r2Configurado())return missing()
 try{
  const db=createAdminClient()
  const r=await db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
  if(r.error||!r.data)return missing()
  const s=mirrorSnapshot(r.data)
  if(!s||s.publico.estado!=='lista'||!s.ids.includes(productId))return missing()
  const fotos=await bindings(db,r.data.items,productId),b=fotos.get(productId)
  if(!b)return missing()
  const media=await pedirR2('GET',claveFotoSocias(b),{},'',undefined,undefined,{timeoutMs:7000})
  const len=Number(media.headers.get('content-length'))
  if(!media.ok||media.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='image/webp'||!Number.isSafeInteger(len)||len<=0||len>MAX_BYTES||media.headers.get('x-amz-meta-sha256')!==b.assetHash){void media.body?.cancel().catch(()=>{});return missing()}
  const bytes=await leerImagenAcotada(media,MAX_BYTES)
  if(bytes.byteLength!==len||!esWebpPortada(bytes)||createHash('sha256').update(bytes).digest('hex')!==b.assetHash)return missing()
  // Recheck both publication and exact binding revision after media retrieval.
  const current=await db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
  if(current.error||!current.data)return missing()
  const now=mirrorSnapshot(current.data)
  if(!now||now.revision!==s.revision||now.publico.estado!=='lista'||!now.ids.includes(productId))return missing()
  const latest=(await bindings(db,current.data.items,productId)).get(productId)
  if(!latest||latest.revision!==b.revision||latest.assetHash!==b.assetHash||latest.sourceHash!==b.sourceHash||latest.variantId!==b.variantId||latest.sku!==b.sku)return missing()
  return new Response(Buffer.from(bytes),{headers:{...headers,'Content-Type':'image/webp','Content-Length':String(len)}})
 }catch{return missing()}
}
