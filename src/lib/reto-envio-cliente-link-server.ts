import 'server-only'
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto'
import {isIP} from 'node:net'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {createClient} from './supabase/server'
import {autorizarVentasReto,type AuthVentasReto} from './reto-business-sales-server'
import {datosEnvioHabilitados} from './whop-pedidos-seguimiento-server'
import {leerPedidoWhopPorId} from './whop-orders-server'
import {esProductoInternoWhop,type OrderDto} from './whop-orders'
import {validarDatosEnvio} from './whop-envio-datos'
import {normalizarComprobanteEnvio,keyEnvioV3,MAX_COMPROBANTE_ENVIO,type ArchivoEnvio,type ComprobanteNormalizado} from './whop-envio-proof-server'
import {idReto} from './reto-catalogo'

const bucket='reto-envio-comprobantes',origin='https://app.sociasdigitales.com'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const hash=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex')
const digest=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const payment=(x:unknown):x is string=>typeof x==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x)
const rev=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=999999998
const stamp=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))
const tokenDigest=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x)&&Buffer.from(x,'base64url').length===32&&Buffer.from(x,'base64url').toString('base64url')===x?hash(x):null
const err=(status:number)=>({status,error:status===400?'Revisá los campos del formulario.':status===401?'Iniciá sesión nuevamente.':status===409?'El pedido pudo haber cambiado. Contactá a tu vendedora para coordinar con Flor antes de volver a enviar información.':status===429?'Intentá nuevamente en unos minutos.':status===503?'El formulario no está disponible en este momento.':'No pudimos abrir este formulario.'})
export const envioClienteLinkHabilitado=()=>datosEnvioHabilitados()&&process.env.SOCIAS_RETO_ENVIO_CLIENTE_LINK_SCHEMA_READY==='true'&&process.env.SOCIAS_RETO_ENVIO_CLIENTE_LINK_ENABLED==='true'
export const envioClienteJson=(x:unknown,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}})
const estado=(n:number)=>n===0?'datos':n===1?'comprobante':'recibido'
type ErrorEntrega={status:number;error:string}
type DB=ReturnType<typeof createAdminClient>
type A={auth:AuthVentasReto;session:string}
async function authorize(role:'admin'|'own'):Promise<A|null>{
 if(!envioClienteLinkHabilitado())return null
 const a=await autorizarVentasReto(role);if(a.error||a.test)return null
 try{const c=await createClient(),q=await c.auth.getClaims(),claims=q.data?.claims;if(q.error||claims?.sub!==a.user.id||!idReto(claims.session_id))return null;return {auth:a,session:claims.session_id}}catch{return null}
}
async function sameAuth(a:A,role:'admin'|'own'){const b=await authorize(role);return !!b&&a.auth.user.id===b.auth.user.id&&a.session===b.session}
/** All amount/quantity/plan fields come from current exact physical provider
 * reader, never from caller. A changed provider snapshot fails closed. */
export function tuplaEntregaCliente(p:OrderDto){
 if(!payment(p.paymentId)||p.paymentStatus!=='pagado'||!stamp(p.paidAt)||!stamp(p.updatedAt)||Date.parse(p.updatedAt)<Date.parse(p.paidAt)||!p.charged||p.charged.currency!=='ars'||p.charged.decimals!==2||! /^(0|[1-9]\d{0,10})(?:\.\d{1,2})?$/.test(p.charged.amount)||Number(p.charged.amount)<=0||!p.lines.length||p.lines.length>100||p.blocks.some(b=>['payment_review','refund_review','items_review'].includes(b)))return null
 const lines:string[]=[],pairs=new Set<string>()
 for(const l of p.lines){if(!/^prod_[A-Za-z0-9]{1,80}$/.test(l.productId)||!/^plan_[A-Za-z0-9]{1,80}$/.test(l.variantId)||esProductoInternoWhop(l.productId)||typeof l.quantity!=='number'||!Number.isSafeInteger(l.quantity)||l.quantity<1||l.quantity>10000)return null;const k=l.productId+':'+l.variantId;if(pairs.has(k))return null;pairs.add(k);lines.push(k+':'+l.quantity)}
 const paidAt=new Date(p.paidAt).toISOString(),updatedAt=new Date(p.updatedAt).toISOString(),ordered=[...pairs].sort()
 return {paymentId:p.paymentId,paidAt,pairs:ordered,providerDigest:hash(JSON.stringify([p.paymentId,paidAt,updatedAt,lines.sort(),p.charged.amount,p.charged.currency,p.charged.decimals]))}
}
type Context={id:string;paymentId:string;revision:number;orderRevision:number;paidAt:string;pairs:string[];providerDigest:string;proofDigest:string|null}
function contexto(x:unknown):Context|null{
 if(!obj(x)||x.status!=='ready'||!idReto(x.id)||!payment(x.paymentId)||!rev(x.revision)||x.revision>2||!rev(x.orderRevision)||x.orderRevision<1||!stamp(x.paidAt)||!digest(x.providerDigest)||(x.revision===2?!digest(x.proofDigest):x.proofDigest!==null&&x.proofDigest!==undefined)||!Array.isArray(x.pairs)||!x.pairs.length||x.pairs.length>100||x.pairs.some(v=>typeof v!=='string'||!/^prod_[A-Za-z0-9]{1,80}:plan_[A-Za-z0-9]{1,80}$/.test(v)))return null
 return {id:x.id,paymentId:x.paymentId,revision:x.revision,orderRevision:x.orderRevision,paidAt:x.paidAt,pairs:x.pairs,providerDigest:x.providerDigest,proofDigest:digest(x.proofDigest)?x.proofDigest:null}
}
const sameTuple=(p:NonNullable<ReturnType<typeof tuplaEntregaCliente>>,c:Context)=>p.paymentId===c.paymentId&&Date.parse(p.paidAt)===Date.parse(c.paidAt)&&p.providerDigest===c.providerDigest&&JSON.stringify(p.pairs)===JSON.stringify(c.pairs)
async function provider(pay:string){const r=await leerPedidoWhopPorId(pay);return r.estado==='lista'&&r.pedido.paymentId===pay?tuplaEntregaCliente(r.pedido):null}
// Vercel supplies x-vercel-forwarded-for as the trusted public source IP.
// Normalize the single IP locally; never use arbitrary forwarding headers.
// HMAC rotates hourly and only the digest reaches SQL; never log IP or key.
function fuenteIngreso(request:Request){
 if(process.env.VERCEL_ENV!=='production')return null
 const secret=process.env.CRON_SECRET
 if(typeof secret!=='string'||!/^[\x21-\x7e]{32,256}$/.test(secret)||secret===process.env.WHOP_WEBHOOK_SECRET||secret===process.env.WHOP_API_KEY)return null
 const raw=request.headers.get('x-vercel-forwarded-for')
 if(!raw||raw.length>45||raw!==raw.trim()||!/^[:.0-9A-Fa-f]+$/.test(raw))return null
 const ver=isIP(raw);if(!ver)return null
 let ip=raw
 if(ver===6){
  try{ip=new URL('http://['+raw+']/').hostname.slice(1,-1).toLowerCase()}catch{return null}
  const mapped=ip.match(/^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/);if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);ip=[a>>8,a&255,b>>8,b&255].join('.')}
 }
 return createHmac('sha256',secret).update('socias-reto-entrega-ingress:v1:'+Math.floor(Date.now()/3600000)+':'+ip).digest('hex')
}
export async function reservarIngresoFormularioCliente(request:Request):Promise<number>{
 if(!envioClienteLinkHabilitado()||!isAdminSupabaseConfigured())return 404
 const source=fuenteIngreso(request);if(!source)return 503
 try{const r=await createAdminClient().rpc('reservar_reto_envio_cliente_ingreso_v1',{p_fuente:source});return r.error?503:r.data===true?200:429}catch{return 503}
}
async function contextoPublico(token:unknown):Promise<{error:ErrorEntrega}|{db:DB;d:string;c:Context}>{
 if(!envioClienteLinkHabilitado()||!isAdminSupabaseConfigured())return {error:err(404)}
 const d=tokenDigest(token);if(!d)return {error:err(404)}
 try{const db=createAdminClient(),quota=await db.rpc('reservar_reto_envio_cliente_rate_v1',{p_digest:d});if(quota.error)return {error:err(503)};if(quota.data!==true)return {error:err(404)}
  const r=await db.rpc('leer_reto_envio_cliente_contexto_v1',{p_digest:d}),c=contexto(r.data);return r.error?{error:err(503)}:!c?{error:err(404)}:{db,d,c}
 }catch{return {error:err(503)}}
}
export async function consultarFormularioCliente(token:unknown){const q=await contextoPublico(token);if('error' in q)return q.error;return {status:200,estado:estado(q.c.revision),revision:q.c.revision}}
const proofPath=(id:string,p:ComprobanteNormalizado)=>'cliente-link/'+id+'/'+p.digest+(p.mime==='application/pdf'?'.pdf':'.webp')
async function upload(db:DB,key:string,p:ComprobanteNormalizado){
 const b=db.storage.from(bucket),r=await b.upload(key,p.bytes,{contentType:p.mime,cacheControl:'0',upsert:false});if(!r.error)return true
 if(String((r.error as {statusCode?:string}).statusCode)!=='409')return false
 const old=await b.download(key);return !old.error&&!!old.data&&old.data.type===p.mime&&old.data.size===p.bytes.length&&Buffer.from(await old.data.arrayBuffer()).equals(p.bytes)
}
async function download(db:DB,key:string,d:string,m:'image/webp'|'application/pdf'):Promise<ComprobanteNormalizado|null>{const r=await db.storage.from(bucket).download(key),f=r.data;if(r.error||!f||f.type!==m||f.size<=0||f.size>MAX_COMPROBANTE_ENVIO)return null;const bytes=Buffer.from(await f.arrayBuffer());return bytes.length===f.size&&hash(bytes)===d?{bytes,digest:d,mime:m}:null}
export async function enviarFormularioCliente(raw:unknown,proof?:ArchivoEnvio){
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='datos,revision,token'||!rev(raw.revision)||raw.revision>2||raw.datos===null&&!proof)return err(400)
 const datos=raw.datos===null?null:validarDatosEnvio(raw.datos);if(raw.datos!==null&&!datos)return err(400)
 const q=await contextoPublico(raw.token);if('error' in q)return q.error
 try{
  if(raw.revision>q.c.revision||q.c.revision===0&&datos===null||q.c.revision===2&&!proof||q.c.revision===1&&(raw.revision===0?!!proof:datos!==null||!proof))return err(409)
  const p=await provider(q.c.paymentId);if(!p||!sameTuple(p,q.c))return err(409)
  let normalized:ComprobanteNormalizado|null=null,key:string|null=null
  if(proof){normalized=await normalizarComprobanteEnvio(proof);if(!normalized)return err(400);key=proofPath(q.c.id,normalized);if(q.c.revision===2){if(q.c.proofDigest!==normalized.digest)return err(409)}else if(!await upload(q.db,key,normalized))return err(503)}
  const r=await q.db.rpc('guardar_reto_envio_cliente_v1',{p_digest:q.d,p_revision:raw.revision,p_paid_at:p.paidAt,p_pairs:p.pairs,p_provider_digest:p.providerDigest,p_datos:datos,p_key:key,p_proof_digest:normalized?.digest??null,p_mime:normalized?.mime??null})
  if(r.error||!obj(r.data))return err(503);if(r.data.status!=='ready'||!rev(r.data.revision)||r.data.revision>2)return err(409)
  return {status:200,estado:estado(r.data.revision),revision:r.data.revision}
 }catch{return err(503)}
}
export async function emitirFormularioCliente(sale:unknown,raw:unknown){
 if(!idReto(sale)||!obj(raw)||Object.keys(raw).sort().join(',')!=='revision'||!rev(raw.revision)||raw.revision<1)return err(400)
 const a=await authorize('own');if(!a)return err(403)
 try{const {auth,session}=a,who=auth.user.id,q=await auth.db.from('reto_whop_sales_imports').select('payment_id,sale_id,owner_id,is_test').eq('sale_id',sale).eq('owner_id',who).eq('is_test',false).maybeSingle(),row=q.data
  if(q.error||row?.owner_id!==who||row.sale_id!==sale||row.is_test!==false||!payment(row.payment_id))return err(403)
  const p=await provider(row.payment_id);if(!p||!await sameAuth(a,'own'))return err(409)
  const token=randomBytes(32).toString('base64url'),r=await auth.db.rpc('emitir_reto_envio_cliente_link_v1',{p_actor:who,p_session:session,p_sale:sale,p_expected:raw.revision,p_paid_at:p.paidAt,p_pairs:p.pairs,p_provider_digest:p.providerDigest,p_token_digest:hash(token),p_solicitud:randomUUID(),p_invite:randomUUID()})
  if(r.error||!obj(r.data))return err(503);if(r.data.status!=='ready'||!stamp(r.data.expiresAt)||!rev(r.data.revision)||r.data.revision>1)return err(409)
  return {status:200,url:origin+'/envio/confirmar#t='+token,expiresAt:r.data.expiresAt,estado:estado(r.data.revision)}
 }catch{return err(503)}
}
export async function revocarFormularioCliente(sale:unknown){if(!idReto(sale))return err(400);const a=await authorize('own');if(!a)return err(403);try{const r=await a.auth.db.rpc('revocar_reto_envio_cliente_link_v1',{p_actor:a.auth.user.id,p_session:a.session,p_sale:sale});return !r.error&&r.data?.status==='revoked'?{status:200,revocado:true}:err(409)}catch{return err(503)}}
async function privateRead(a:A,role:'admin'|'own',id:string){const r=await a.auth.db.rpc('leer_reto_envio_cliente_privado_v1',{p_actor:a.auth.user.id,p_session:a.session,p_role:role==='admin'?'admin':'alumna',p_id:id});return r.error||!obj(r.data)?null:r.data}
export async function estadoFormularioCliente(role:'admin'|'own',id:unknown){
 if(role==='admin'?!payment(id):!idReto(id))return err(400);const a=await authorize(role);if(!a)return err(403)
 try{const r=await privateRead(a,role,id as string);if(!r)return err(503);if(r.status==='empty')return {status:200,estado:'sin_formulario'};if(r.status!=='ready'||!rev(r.revision)||r.revision>2||typeof r.adopted!=='boolean'||r.expiresAt!==null&&!stamp(r.expiresAt))return err(409)
  const base={status:200,estado:r.adopted?'adoptado':estado(r.revision),revision:r.revision,expiresAt:r.expiresAt}
  if(role==='own')return base
  const c=contexto(r),datos=r.datos===null?null:validarDatosEnvio(r.datos);if(!c||c.paymentId!==id||r.datos!==null&&!datos)return err(503)
  return {...base,id:c.id,orderRevision:c.orderRevision,datos,comprobanteDisponible:r.revision===2}
 }catch{return err(503)}
}
function stageProof(r:Record<string,unknown>,c:Context){if(!digest(r.proofDigest)||r.proofMime!=='image/webp'&&r.proofMime!=='application/pdf'||r.proofKey!=='cliente-link/'+c.id+'/'+r.proofDigest+(r.proofMime==='application/pdf'?'.pdf':'.webp'))return null;return {key:r.proofKey as string,digest:r.proofDigest,mime:r.proofMime as 'image/webp'|'application/pdf'}}
export async function descargarFormularioClienteAdmin(id:unknown){
 if(!payment(id))return envioClienteJson({error:'No disponible.'},404);const a=await authorize('admin');if(!a)return envioClienteJson({error:'Acceso no disponible.'},403)
 try{const r=await privateRead(a,'admin',id),c=contexto(r);if(!r||!c||c.paymentId!==id||r.adopted===true||c.revision!==2)return envioClienteJson({error:'No disponible.'},404)
  const m=stageProof(r,c),f=m?await download(a.auth.db,m.key,m.digest,m.mime):null;if(!f||!await sameAuth(a,'admin'))return envioClienteJson({error:'No disponible.'},404)
  const re=await privateRead(a,'admin',id),again=contexto(re),st=re&&again&&stageProof(re,again);if(!again||again.id!==c.id||again.revision!==c.revision||re?.adopted===true||st?.digest!==m?.digest)return envioClienteJson({error:'No disponible.'},409)
  return new Response(Uint8Array.from(f.bytes),{headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Type':f.mime,'Content-Disposition':'attachment; filename="comprobante-envio.'+(f.mime==='application/pdf'?'pdf':'webp')+'"','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }catch{return envioClienteJson({error:'No disponible.'},503)}
}
export async function adoptarFormularioClienteAdmin(id:unknown,raw:unknown){
 if(!payment(id)||!obj(raw)||Object.keys(raw).sort().join(',')!=='confirmado,cubierto,id,orderRevision,revision'||raw.confirmado!==true||typeof raw.cubierto!=='boolean'||!idReto(raw.id)||!rev(raw.orderRevision)||!rev(raw.revision)||raw.revision<1||raw.revision>2)return err(400)
 const a=await authorize('admin');if(!a)return err(403)
 try{const r=await privateRead(a,'admin',id),c=contexto(r);if(!r||!c||c.id!==raw.id||c.paymentId!==id||c.orderRevision!==raw.orderRevision||c.revision!==raw.revision||!validarDatosEnvio(r.datos))return err(409)
  if(r.adopted===true)return {status:200,estado:'adoptado'}
  if(raw.cubierto?c.revision!==1:c.revision!==2)return err(409)
  const p=await provider(id);if(!p||!sameTuple(p,c))return err(409)
  let canonical:string|null=null
  if(!raw.cubierto){const m=stageProof(r,c),f=m?await download(a.auth.db,m.key,m.digest,m.mime):null;if(!f)return err(409);canonical=keyEnvioV3(id,c.orderRevision+1,f.digest,f.mime);if(!await upload(a.auth.db,canonical,f))return err(503)}
  if(!await sameAuth(a,'admin'))return err(403)
  const saved=await a.auth.db.rpc('adoptar_reto_envio_cliente_admin_v1',{p_actor:a.auth.user.id,p_session:a.session,p_payment:id,p_id:c.id,p_expected_order:c.orderRevision,p_expected_submission:c.revision,p_paid_at:p.paidAt,p_pairs:p.pairs,p_provider_digest:p.providerDigest,p_confirmado:true,p_cubierto:raw.cubierto,p_canonical_key:canonical})
  return !saved.error&&obj(saved.data)&&['adopted','already_adopted'].includes(String(saved.data.status))?{status:200,estado:'adoptado'}:err(409)
 }catch{return err(503)}
}

// Daily authenticated retention: only a bounded number of expired provisional
// objects; never touches canonical keys. The provider and SQL risk checks
// are re-run before removal, and SQL finalization verifies object absence.
export const retencionFormularioClienteHabilitada=()=>process.env.VERCEL_ENV==='production'&&process.env.SOCIAS_RETO_ENVIO_CLIENTE_LINK_SCHEMA_READY==='true'&&isAdminSupabaseConfigured()
type RetentionCandidate={id:string;claim:string;paymentId:string;paidAt:string;pairs:string[];stageObjects:string[];proofKey:string|null;proofDigest:string|null;proofMime:'image/webp'|'application/pdf'|null;canonicalKey:string|null;reason:'adopted'|'expired'}
function retentionCandidate(x:unknown,claim:string):RetentionCandidate|null{
 if(!obj(x)||x.status!=='ready'||!idReto(x.id)||x.claim!==claim||!payment(x.paymentId)||!stamp(x.paidAt)||!Array.isArray(x.pairs)||!x.pairs.length||x.pairs.length>100||new Set(x.pairs).size!==x.pairs.length||x.pairs.some(v=>typeof v!=='string'||!/^prod_[A-Za-z0-9]{1,80}:plan_[A-Za-z0-9]{1,80}$/.test(v))||x.reason!=='expired'&&x.reason!=='adopted')return null
 const prefix='cliente-link/'+x.id+'/';if(!Array.isArray(x.stageObjects)||x.stageObjects.length>20||new Set(x.stageObjects).size!==x.stageObjects.length||x.stageObjects.some(v=>typeof v!=='string'||!v.startsWith(prefix)||!/^[a-f0-9]{64}\.(pdf|webp)$/.test(v.slice(prefix.length))))return null
 const stageObjects=x.stageObjects as string[]
 if(x.proofKey===null){if(x.proofDigest!==null||x.proofMime!==null||x.canonicalKey!==null)return null;return {id:x.id,claim,paymentId:x.paymentId,paidAt:x.paidAt,pairs:x.pairs,stageObjects,proofKey:null,proofDigest:null,proofMime:null,canonicalKey:null,reason:x.reason}}
 if(!digest(x.proofDigest)||x.proofMime!=='image/webp'&&x.proofMime!=='application/pdf')return null
 const ext=x.proofMime==='application/pdf'?'.pdf':'.webp',expected='cliente-link/'+x.id+'/'+x.proofDigest+ext
 if(x.proofKey!==expected)return null
 if(x.reason==='expired'&&x.canonicalKey!==null||x.reason==='adopted'&&(typeof x.canonicalKey!=='string'||!x.canonicalKey.startsWith('v3/'+x.paymentId+'/')||!x.canonicalKey.endsWith('/'+x.proofDigest+ext)||!/^v3\/pay_[A-Za-z0-9]{1,80}\/[1-9][0-9]{0,8}\/[a-f0-9]{64}\.(pdf|webp)$/.test(x.canonicalKey)))return null
 return {id:x.id,claim,paymentId:x.paymentId,paidAt:x.paidAt,pairs:x.pairs,stageObjects,proofKey:expected,proofDigest:x.proofDigest,proofMime:x.proofMime,canonicalKey:typeof x.canonicalKey==='string'?x.canonicalKey:null,reason:x.reason}
}
export async function ejecutarRetencionFormularioCliente(){
 if(!retencionFormularioClienteHabilitada())return {status:'disabled',cleaned:0,retained:0,tokens:0}
 let cleaned=0,retained=0,tokens=0
 try{
  const db=createAdminClient()
  const until=Date.now()+85_000
  for(let j=0;j<6&&Date.now()<until;j++){
   const claim=randomUUID(),c=await db.rpc('reclamar_reto_envio_cliente_retention_v1',{p_claim:claim})
   if(c.error)return {status:'error',cleaned,retained,tokens}
   if(c.data?.status==='empty')break
   const candidate=retentionCandidate(c.data,claim);if(!candidate){retained++;continue}
   const before=await provider(candidate.paymentId);if(!before||Date.parse(before.paidAt)!==Date.parse(candidate.paidAt)||JSON.stringify(before.pairs)!==JSON.stringify(candidate.pairs)){retained++;continue}
   if(candidate.canonicalKey&&candidate.proofDigest&&candidate.proofMime&&!await download(db,candidate.canonicalKey,candidate.proofDigest,candidate.proofMime)){retained++;continue}
   const check=await db.rpc('comprobar_reto_envio_cliente_retention_v1',{p_id:candidate.id,p_claim:claim,p_complete:false}),again=retentionCandidate(check.data,claim)
   if(check.error||!again||JSON.stringify(again)!==JSON.stringify(candidate)){retained++;continue}
   if(candidate.stageObjects.length){const removed=await db.storage.from(bucket).remove(candidate.stageObjects);if(removed.error){retained++;continue}}
   const saved=await db.rpc('comprobar_reto_envio_cliente_retention_v1',{p_id:candidate.id,p_claim:claim,p_complete:true})
   if(saved.error||saved.data?.status!=='cleaned'){retained++;continue}cleaned++
  }
  const old=await db.rpc('limpiar_reto_envio_cliente_tokens_v1');if(old.error||typeof old.data!=='number'||!Number.isInteger(old.data)||old.data<0||old.data>100)return {status:'error',cleaned,retained,tokens}
  tokens=old.data;return {status:'ok',cleaned,retained,tokens}
 }catch{return {status:'error',cleaned,retained,tokens}}
}
