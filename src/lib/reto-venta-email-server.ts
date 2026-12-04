import 'server-only'
import {createHash,randomUUID} from 'node:crypto'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {leerVentaWhopReto,type PaymentProof} from './reto-whop-sales-provider'
import {leerPedidoWhopPorId} from './whop-orders-server'
import {esProductoInternoWhop} from './whop-orders'
import {whopInboxWorkerHabilitado} from './reto-whop-inbox-server'
import {idReto} from './reto-catalogo'
import {EMAIL_HEADER} from './email-brand'

type Env=Record<string,string|undefined>
type Job={paymentId:string;saleId:string;ownerId:string;affiliateId:string;affiliateUserId:string;productId:string;variantId:string;proofDigest:string;grossCurrency:'ARS'|'USD';grossMinor:number;commissionCurrency:'ARS'|'USD';commissionMinor:number;saleDate:string;claimId:string}
type Counts={status:'disabled'|'empty'|'sent'|'retry'|'held'|'budget'|'error'}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const sha=(v:string)=>createHash('sha256').update(v,'utf8').digest('hex')
const id=(v:unknown,kind:string):v is string=>typeof v==='string'&&new RegExp('^'+kind+'_[A-Za-z0-9]{1,80}$').test(v)
const minor=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=100_000_000_000
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const email=(v:unknown):v is string=>typeof v==='string'&&v.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)
const sender=(v:unknown):v is string=>typeof v==='string'&&v.length<=180&&v.trim()===v&&!/[\r\n\u0000-\u001f\u007f]/.test(v)
const cap=(v:unknown,max:number)=>typeof v==='string'&&/^[1-9]\d{0,3}$/.test(v)&&Number(v)<=max?Number(v):null
const money=(v:number,c:'ARS'|'USD')=>new Intl.NumberFormat('es-AR',{style:'currency',currency:c,currencyDisplay:'code',minimumFractionDigits:2,maximumFractionDigits:2}).format(v/100)
const esc=(x:string)=>x.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!))
const title=(x:unknown):x is string=>typeof x==='string'&&x.length>=1&&x.length<=240&&x===x.trim()&&!/[\u0000-\u001f\u007f-\u009f]/.test(x)
const receiptId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)
function validJob(raw:unknown,claim:string):Job|null{
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='affiliateId,affiliateUserId,claimId,commissionCurrency,commissionMinor,grossCurrency,grossMinor,ownerId,paymentId,productId,proofDigest,saleDate,saleId,variantId'||!id(raw.paymentId,'pay')||!idReto(raw.saleId)||!idReto(raw.ownerId)||!id(raw.affiliateId,'aff')||!id(raw.affiliateUserId,'user')||!id(raw.productId,'prod')||esProductoInternoWhop(raw.productId)||!id(raw.variantId,'plan')||!digest(raw.proofDigest)||!(raw.grossCurrency==='ARS'||raw.grossCurrency==='USD')||raw.commissionCurrency!==raw.grossCurrency||!minor(raw.grossMinor)||!minor(raw.commissionMinor)||raw.commissionMinor>raw.grossMinor||typeof raw.saleDate!=='string'||!/^2026-12-\d{2}$/.test(raw.saleDate)||raw.claimId!==claim)return null
 return raw as Job
}
export function digestVentaEmail(p:PaymentProof){
 // Same canonical evidence order as both existing native importer paths.
 return sha(JSON.stringify({paymentId:p.paymentId,merchantId:p.merchantId,productId:p.productId,variantId:p.variantId,membershipId:p.membershipId,affiliateId:p.affiliateId,affiliateUserId:p.affiliateUserId,saleDate:p.saleDate,grossCurrency:p.grossCurrency,grossMinor:p.grossMinor,commissionCurrency:p.commissionCurrency,commissionMinor:p.commissionMinor,paidAt:p.paidAt,verifiedKind:'whop_paid_membership_fee'}))
}
function currentProof(p:PaymentProof,j:Job){
 return p.merchantId===WHOP_EXPECTED_BUSINESS&&p.paymentId===j.paymentId&&p.productId===j.productId&&p.variantId===j.variantId&&p.affiliateId===j.affiliateId&&p.affiliateUserId===j.affiliateUserId&&p.grossCurrency===j.grossCurrency&&p.grossMinor===j.grossMinor&&p.commissionCurrency===j.commissionCurrency&&p.commissionMinor===j.commissionMinor&&p.saleDate===j.saleDate&&digestVentaEmail(p)===j.proofDigest
}
export function configuracionVentaEmail(env:Env=process.env,configured=isAdminSupabaseConfigured()){
 const day=cap(env.SOCIAS_RETO_VENTA_EMAIL_DAILY_CAP,100),month=cap(env.SOCIAS_RETO_VENTA_EMAIL_MONTHLY_CAP,3000),usageRead=env.SOCIAS_RETO_VENTA_EMAIL_USAGE_READ_ENABLED,dailyReserve=cap(env.SOCIAS_RETO_VENTA_EMAIL_SHARED_DAILY_RESERVE,100),monthlyReserve=cap(env.SOCIAS_RETO_VENTA_EMAIL_SHARED_MONTHLY_RESERVE,3000),from=env.RESEND_FROM||'Flor · Socias Digitales <no-reply@sociasdigitales.com>'
 // Never enable until owner verifies actual shared-account sending capacity and
 // overage prevention. Feature caps alone cannot promise account-wide budget.
 if(!configured||env.VERCEL_ENV!=='production'||env.SOCIAS_RETO_VENTA_EMAIL_ENABLED!=='true'||env.SOCIAS_RETO_VENTA_EMAIL_SCHEMA_READY!=='true'||env.SOCIAS_RETO_VENTA_EMAIL_BUDGET_VERIFIED!=='true'||env.SOCIAS_RETO_VENTA_EMAIL_OVERAGES_OFF_VERIFIED!=='true'||!day||!month||month<day||(usageRead!=='true'&&usageRead!=='false')||(usageRead==='true'&&(!dailyReserve||!monthlyReserve||monthlyReserve<dailyReserve))||!sender(from)||typeof env.RESEND_API_KEY!=='string'||!env.RESEND_API_KEY||!/^\S{12,4096}$/.test(env.RESEND_API_KEY))return null
 return {day,month,usageRead:usageRead==='true',dailyReserve:dailyReserve??0,monthlyReserve:monthlyReserve??0,from,apiKey:env.RESEND_API_KEY}
}
// Resend GET /usage is documented to require a full-access key; never
// broaden the existing send key. An inaccessible/unknown account quota is
// not permission to send. Provider overages must separately be verified OFF.
async function accountHeadroom(config:NonNullable<ReturnType<typeof configuracionVentaEmail>>):Promise<'ok'|'budget'|'unknown'>{
 try{
  const r=await fetch('https://api.resend.com/usage',{method:'GET',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+config.apiKey,Accept:'application/json'},signal:AbortSignal.timeout(8000)})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return 'unknown'}
  const x:unknown=await r.json()
  if(!obj(x)||x.object!=='usage'||!obj(x.emails)||!obj(x.emails.daily)||!obj(x.emails.monthly))return 'unknown'
  const window=(v:Record<string,unknown>,reserve:number,unlimitedAllowed:boolean)=>{
   if(typeof v.used!=='number'||!Number.isSafeInteger(v.used)||v.used<0)return 'unknown'
   if(v.limit===null)return unlimitedAllowed?'ok':'unknown'
   if(typeof v.limit!=='number'||!Number.isSafeInteger(v.limit)||v.limit<=0||typeof v.resets_at!=='string'||!Number.isFinite(Date.parse(v.resets_at))||Date.parse(v.resets_at)<=Date.now())return 'unknown'
   return v.used+1+reserve<=v.limit?'ok':'budget'
  }
  const d=window(x.emails.daily,config.dailyReserve,true),m=window(x.emails.monthly,config.monthlyReserve,false)
  return d==='unknown'||m==='unknown'?'unknown':d==='budget'||m==='budget'?'budget':'ok'
 }catch{return 'unknown'}
}
const importeMinor=(x:unknown)=>typeof x==='string'&&/^(0|[1-9]\d{0,10})(\.\d{1,2})?$/.test(x)?Number(x.split('.')[0])*100+Number((x.split('.')[1]??'').padEnd(2,'0')):null
async function productosVerificados(j:Job,p:PaymentProof){
 const r=await leerPedidoWhopPorId(j.paymentId)
 if(r.estado!=='lista')return null
 const order=r.pedido
 if(order.paymentId!==j.paymentId||order.paymentStatus!=='pagado'||Date.parse(order.paidAt)!==Date.parse(p.paidAt)||!order.charged||order.charged.currency.toUpperCase()!==j.grossCurrency||order.charged.decimals!==2||importeMinor(order.charged.amount)!==j.grossMinor||order.blocks.some(b=>['payment_review','refund_review','items_review'].includes(b))||!order.lines.length||order.lines.length>100)return null
 // Current native importer certifies a single product/plan. A genuinely
 // multi-product order needs its own per-item native attribution proof;
 // never imply all cart products earned commission.
 if(order.lines.some(l=>l.productId!==j.productId||l.variantId!==j.variantId||esProductoInternoWhop(l.productId)||!title(l.title)||typeof l.quantity!=='number'||!Number.isSafeInteger(l.quantity)||l.quantity<1||l.quantity>10000))return null
 return order.lines.map(l=>({title:l.title,quantity:l.quantity!}))
}
export function contenidoVentaEmail(j:Pick<Job,'grossMinor'|'grossCurrency'|'commissionMinor'|'commissionCurrency'>,items:readonly {title:string;quantity:number}[]){
 const gross=money(j.grossMinor,j.grossCurrency),commission=money(j.commissionMinor,j.commissionCurrency),url='https://app.sociasdigitales.com/reto-diciembre?paso=negocio'
 const list=items.map(x=>x.quantity+' × '+x.title)
 const subject='¡Nueva venta confirmada! · Socias Digitales'
 const text=['¡Nueva venta confirmada!','Tenemos una nueva venta verificada en tu cuenta.',...list,'Facturación: '+gross,'Comisión acreditada por Whop: '+commission,'Revisá el pedido y tu progreso en Mi negocio: '+url,'Flor · Socias Digitales'].join('\n')
 const html='<div style="margin:0 auto;padding:24px;background:#FAF7F3;color:#294A38;font-family:Arial,sans-serif;max-width:560px">'+EMAIL_HEADER+'<h1 style="font-size:28px;margin:0 0 12px;">¡Nueva venta confirmada!</h1><p>Tenemos una nueva venta verificada en tu cuenta.</p><ul style="padding-left:20px">'+list.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div style="background:#F4CAD8;padding:16px;border-radius:16px"><p style="margin:0 0 10px">Facturación: <strong>'+esc(gross)+'</strong></p><p style="margin:0">Comisión acreditada por Whop: <strong>'+esc(commission)+'</strong></p></div><p><a href="'+url+'" style="display:inline-block;background:#294A38;color:white;padding:13px 22px;border-radius:22px;text-decoration:none">Ver Mi negocio</a></p><p style="font-size:13px">Flor · Socias Digitales</p></div>'
 return {subject,text,html}
}
type DB=ReturnType<typeof createAdminClient>
async function finish(db:DB,j:Job,outcome:'sent'|'retry'|'held',reason:string|null,providerId:string|null=null):Promise<Counts>{
 try{const r=await db.rpc('finalizar_reto_whop_venta_email_v1',{p_payment:j.paymentId,p_claim:j.claimId,p_result:outcome,p_reason:reason,p_message_id:providerId})
  return !r.error&&['sent','retry','held'].includes(r.data)?{status:r.data}:{status:'error'}
 }catch{return {status:'error'}}
}
/** Only callable by the exact already-authenticated native inbox cron.
 * No live email in preview, QA, historical backfill or unchecked flags. */
export async function procesarVentaEmailReto():Promise<Counts>{
 const config=configuracionVentaEmail();if(!config||!whopInboxWorkerHabilitado())return {status:'disabled'}
 const db=createAdminClient(),claim=randomUUID()
 let job:Job|null=null
 try{
  const q=await db.rpc('tomar_reto_whop_venta_email_v1',{p_claim:claim});if(q.error||!obj(q.data))return {status:'error'}
  if(q.data.status==='empty')return {status:'empty'}
  if(q.data.status!=='claimed'||!(job=validJob(q.data.job,claim)))return {status:'error'}
  const j=job
  const proof=await leerVentaWhopReto(j.paymentId)
  if(proof.estado==='revisar')return finish(db,j,'held','eligible_changed')
  if(proof.estado!=='verificada')return finish(db,j,'retry','provider_unknown')
  if(!currentProof(proof.venta,j))return finish(db,j,'held','eligible_changed')
  const items=await productosVerificados(j,proof.venta)
  if(!items)return finish(db,j,'retry','provider_unknown')
  const u=await db.auth.admin.getUserById(j.ownerId),user=u.data?.user
  if(u.error)return finish(db,j,'retry','provider_unknown')
  if(user?.id!==j.ownerId||!user.email_confirmed_at||user.is_anonymous===true||!email(user.email)||user.banned_until&&Date.parse(user.banned_until)>Date.now())return finish(db,j,'held','address_unverified')
  const now=configuracionVentaEmail();if(!now||now.apiKey!==config.apiKey||now.day!==config.day||now.month!==config.month||now.usageRead!==config.usageRead||now.dailyReserve!==config.dailyReserve||now.monthlyReserve!==config.monthlyReserve||now.from!==config.from||!whopInboxWorkerHabilitado())return finish(db,j,'held','eligible_changed')
  // Current Resend keys are sending-only. The explicitly verified no-overage
  // provider hard cap still applies. Read /usage only when existing scope
  // permits it; never add or broaden a key for these notices.
  if(config.usageRead){const quota=await accountHeadroom(config)
   if(quota!=='ok')return finish(db,j,'retry',quota==='budget'?'budget_hold':'provider_unknown')}
  const mail={from:config.from,to:[user.email],...contenidoVentaEmail(j,items)}
  const body=JSON.stringify(mail),payloadDigest=sha(body),key='sd-reto-native-sale/'+sha(j.paymentId+'\n'+j.ownerId+'\n'+j.affiliateId+'\n'+j.proofDigest)
  const reservation=await db.rpc('reservar_reto_whop_venta_email_v1',{p_payment:j.paymentId,p_claim:j.claimId,p_proof_digest:j.proofDigest,p_email_digest:sha(user.email.trim().toLowerCase()),p_payload_digest:payloadDigest,p_daily:config.day,p_monthly:config.month})
  if(reservation.error)return {status:'error'}
  if(reservation.data==='budget')return {status:'budget'}
  if(reservation.data==='held')return {status:'held'}
  if(reservation.data!=='reserved')return {status:'error'}
  // Same immutable body and idempotency key on any uncertain retry.
  let response:Response
  try{response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+config.apiKey,'Content-Type':'application/json','Idempotency-Key':key},body,signal:AbortSignal.timeout(10000)})}catch{return finish(db,j,'retry','dispatch_unknown')}
  if(!response.ok){void response.body?.cancel().catch(()=>{});return response.status===429?finish(db,j,'retry','budget_hold'):response.status===409||response.status>=500?finish(db,j,'retry','dispatch_unknown'):finish(db,j,'held','provider_rejected')}
  let sent:unknown
  try{sent=await response.json()}catch{return finish(db,j,'retry','dispatch_unknown')}
  return obj(sent)&&receiptId(sent.id)?finish(db,j,'sent',null,sent.id):finish(db,j,'retry','dispatch_unknown')
 }catch{return job?finish(db,job,'retry','dispatch_unknown'):{status:'error'}}
}
