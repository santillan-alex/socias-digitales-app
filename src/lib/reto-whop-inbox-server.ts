import 'server-only'
import {createHash,timingSafeEqual} from 'node:crypto'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {leerVentaWhopReto,type PaymentProof,type PaymentReviewReason} from './reto-whop-sales-provider'
import {idReto} from './reto-catalogo'
import {webhookEventType,webhookMessageId,webhookPaymentId,webhookSecretValida,type VerifiedWhopRetoEvent} from './reto-whop-inbox-verifier'

type Env=Record<string,string|undefined>
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const keys=(x:Record<string,unknown>,k:string)=>Object.keys(x).sort().join(',')===k
const id=(x:unknown,prefix:string)=>typeof x==='string'&&new RegExp('^'+prefix+'_[A-Za-z0-9]{1,80}$').test(x)
const cronSecret=(x:unknown):x is string=>typeof x==='string'&&/^[\x21-\x7e]{32,256}$/.test(x)
const reviewReasons=['not_paid','refund_or_dispute','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed'] as const
const reason=(x:unknown):x is PaymentReviewReason=>(reviewReasons as readonly unknown[]).includes(x)
const terminal=(r:PaymentReviewReason)=>r==='refund_or_dispute'||r==='out_of_edition'||r==='currency_mismatch'
const amount=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=100_000_000_000
const date=(x:unknown):x is string=>typeof x==='string'&&x.length<=35&&/^20\d{2}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x))
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)

export function whopInboxHabilitado(env:Env=process.env,configured=isAdminSupabaseConfigured()){
 return env.VERCEL_ENV==='production'&&(!env.WHOP_ENVIRONMENT||env.WHOP_ENVIRONMENT==='production')&&env.SOCIAS_RETO_WHOP_INBOX_ENABLED==='true'&&env.SOCIAS_RETO_WHOP_INBOX_SCHEMA_READY==='true'&&webhookSecretValida(env.WHOP_WEBHOOK_SECRET)&&configured
}
/** Separate gate from receipt: the SQL control row additionally refuses all
 * workers until a subsequent audited quarantine migration enables it. */
export function whopInboxWorkerHabilitado(env:Env=process.env,configured=isAdminSupabaseConfigured()){
 return whopInboxHabilitado(env,configured)&&env.SOCIAS_RETO_WHOP_AUTO_WORKER_ENABLED==='true'&&env.SOCIAS_RETO_WHOP_AUTO_QUARANTINE_READY==='true'
 &&env.SOCIAS_RETO_WHOP_SYNC_ENABLED==='true'&&env.SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY==='true'&&env.SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED==='true'
 &&env.SOCIAS_RETO_BUSINESS_ENABLED==='true'&&env.SOCIAS_RETO_BUSINESS_SCHEMA_READY==='true'&&env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'
 &&env.SOCIAS_WHOP_OAUTH_ENABLED==='true'&&id(env.WHOP_OAUTH_CLIENT_ID,'app')&&env.RETO_DICIEMBRE_ENABLED==='true'&&env.RETO_ENCUESTA_ENABLED==='true'&&env.RETO_ENCUESTA_SCHEMA_READY==='true'
 &&env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED==='true'&&env.SOCIAS_RETO_REVOLUTION_ENABLED==='true'
 &&cronSecret(env.CRON_SECRET)&&env.CRON_SECRET!==env.WHOP_WEBHOOK_SECRET&&env.CRON_SECRET!==env.WHOP_API_KEY
}
export function autorizarCronWhopReto(header:string|null,env:Env=process.env){
 if(!whopInboxWorkerHabilitado(env)||!cronSecret(env.CRON_SECRET)||typeof header!=='string'||header.length>270||!header.startsWith('Bearer '))return false
 const candidate=header.slice(7);if(!cronSecret(candidate))return false
 return timingSafeEqual(createHash('sha256').update(candidate,'utf8').digest(),createHash('sha256').update(env.CRON_SECRET,'utf8').digest())
}
function eventOK(x:unknown):x is VerifiedWhopRetoEvent{
 return obj(x)&&keys(x,'accountId,digest,eventAt,messageId,paymentId,type')&&x.accountId===WHOP_EXPECTED_BUSINESS&&webhookMessageId(x.messageId)&&webhookEventType(x.type)&&(x.paymentId===null||webhookPaymentId(x.paymentId))&&(x.type!=='payment.succeeded'||x.paymentId!==null)&&hash(x.digest)&&date(x.eventAt)
}
export async function guardarEventoWhopReto(event:VerifiedWhopRetoEvent):Promise<'queued'|'duplicate'|'unmatched'|'conflict'|'error'>{
 if(!whopInboxHabilitado()||!eventOK(event))return 'error'
 try{
  const r=await createAdminClient().rpc('enqueue_reto_whop_inbox_event',{p_message_id:event.messageId,p_account_id:event.accountId,p_type:event.type,p_payment_id:event.paymentId,p_digest:event.digest,p_event_at:event.eventAt})
  if(r.error||!['queued','duplicate','unmatched','conflict'].includes(r.data))return 'error'
  return r.data
 }catch{return 'error'}
}
type Job={paymentId:string;claimId:string;generation:number;attempts:number;riskReason:'refund_or_dispute'|'event_conflict'|null}
type Batch={status:'claimed';syncLease:string;jobs:Job[]}|{status:'empty'|'occupied'|'disabled'}
function batch(raw:unknown):Batch|null{
 if(!obj(raw))return null
 if(keys(raw,'status')&&(raw.status==='empty'||raw.status==='occupied'||raw.status==='disabled'))return {status:raw.status}
 if(!keys(raw,'jobs,status,syncLease')||raw.status!=='claimed'||!idReto(raw.syncLease)||!Array.isArray(raw.jobs)||raw.jobs.length<1||raw.jobs.length>3)return null
 const jobs=raw.jobs
 if(!jobs.every((x:unknown)=>obj(x)&&keys(x,'attempts,claimId,generation,paymentId,riskReason')&&webhookPaymentId(x.paymentId)&&idReto(x.claimId)&&typeof x.generation==='number'&&Number.isSafeInteger(x.generation)&&x.generation>0&&x.generation<=1_000_000_000&&typeof x.attempts==='number'&&Number.isSafeInteger(x.attempts)&&x.attempts>0&&x.attempts<=8&&(x.riskReason===null||x.riskReason==='refund_or_dispute'||x.riskReason==='event_conflict'))||new Set(jobs.map(x=>x.paymentId)).size!==jobs.length||new Set(jobs.map(x=>x.claimId)).size!==jobs.length)return null
 return {status:'claimed',syncLease:raw.syncLease,jobs:jobs as Job[]}
}
function proof(x:unknown,expected:string):x is PaymentProof{
 return obj(x)&&keys(x,'affiliateId,affiliateUserId,commissionCurrency,commissionMinor,grossCurrency,grossMinor,membershipId,merchantId,paidAt,paymentId,productId,saleDate,updatedAt,variantId')
 &&x.paymentId===expected&&x.merchantId===WHOP_EXPECTED_BUSINESS&&id(x.productId,'prod')&&id(x.variantId,'plan')&&id(x.membershipId,'mem')&&id(x.affiliateId,'aff')&&id(x.affiliateUserId,'user')&&(x.grossCurrency==='ARS'||x.grossCurrency==='USD')&&x.grossCurrency===x.commissionCurrency&&amount(x.grossMinor)&&amount(x.commissionMinor)&&x.commissionMinor<=x.grossMinor
 &&date(x.paidAt)&&date(x.updatedAt)&&Date.parse(x.updatedAt)>=Date.parse(x.paidAt)&&typeof x.saleDate==='string'&&/^2026-12-\d{2}$/.test(x.saleDate)
}
function evidence(v:PaymentProof){
 // Same stable canonical digest contract as the already-deployed manual sync.
 // Never hash/store a customer-bearing provider response as proof.
 const canonical={paymentId:v.paymentId,merchantId:v.merchantId,productId:v.productId,variantId:v.variantId,membershipId:v.membershipId,affiliateId:v.affiliateId,affiliateUserId:v.affiliateUserId,saleDate:v.saleDate,grossCurrency:v.grossCurrency,grossMinor:v.grossMinor,commissionCurrency:v.commissionCurrency,commissionMinor:v.commissionMinor,paidAt:v.paidAt,verifiedKind:'whop_paid_membership_fee'}
 return {proof:{...canonical,updatedAt:v.updatedAt},digest:createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}
}
type DB=ReturnType<typeof createAdminClient>
type WorkerCounts={status:'lista'|'error'|'ocupado'|'deshabilitado';claimed:number;imported:number;alreadyImported:number;held:number;retry:number;stale:number}
const counts=(status:WorkerCounts['status']='error'):WorkerCounts=>({status,claimed:0,imported:0,alreadyImported:0,held:0,retry:0,stale:0})
const actions=['imported','already_imported','held','retry','stale'] as const
type Action=typeof actions[number]
type NoncreditReason=PaymentReviewReason|'provider_denied'|'provider_incomplete'|'provider_error'|'invalid_proof'|'event_conflict'
function validAction(x:unknown):x is Action{return (actions as readonly unknown[]).includes(x)}
async function completeWithoutCredit(db:DB,j:Job,syncLease:string,why:NoncreditReason,retry:boolean){
 const r=await db.rpc('complete_reto_whop_inbox_noncredit',{p_claim_id:j.claimId,p_generation:j.generation,p_sync_lease:syncLease,p_reason:why,p_retry:retry})
 if(r.error||!validAction(r.data)||r.data==='imported'||r.data==='already_imported')return null
 return r.data
}
async function processJob(db:DB,j:Job,lease:string,clientId:string):Promise<Action|null>{
 let r:Awaited<ReturnType<typeof leerVentaWhopReto>>
 try{r=await leerVentaWhopReto(j.paymentId)}catch{r={estado:'error'}}
 // Recheck gates after network I/O. No provider body or request ID is returned.
 if(!whopInboxWorkerHabilitado()||process.env.WHOP_OAUTH_CLIENT_ID!==clientId)return null
 // A signed adverse event is a reason for conservative hold, NOT an
 // accounting reversal. A subsequent positive event cannot erase it.
 if(j.riskReason)return completeWithoutCredit(db,j,lease,j.riskReason,false)
 if(r.estado==='verificada'){
  if(!proof(r.venta,j.paymentId))return completeWithoutCredit(db,j,lease,'invalid_proof',false)
  const e=evidence(r.venta),call=await db.rpc('complete_reto_whop_inbox_import',{p_claim_id:j.claimId,p_generation:j.generation,p_sync_lease:lease,p_proof:e.proof,p_digest:e.digest,p_client_id:clientId})
  return call.error||!validAction(call.data)?null:call.data
 }
 if(r.estado==='revisar'){
  if(r.paymentId!==j.paymentId||!reason(r.reason))return completeWithoutCredit(db,j,lease,'invalid_proof',false)
  return completeWithoutCredit(db,j,lease,r.reason,!terminal(r.reason))
 }
 return completeWithoutCredit(db,j,lease,r.estado==='denegado'?'provider_denied':r.estado==='incompleto'?'provider_incomplete':'provider_error',true)
}
/** Process only durable exact pay IDs; never list every merchant payment.
 * The SQL claim and atomic import wrapper enforce generation, both leases,
 * readiness, live cohort/product authorization and existing idempotency RPC.
 * A crash leaves an expiring claim, not an acknowledged lost job. */
export async function procesarInboxWhopReto():Promise<WorkerCounts>{
 if(!whopInboxWorkerHabilitado())return counts('deshabilitado')
 const db=createAdminClient(),clientId=process.env.WHOP_OAUTH_CLIENT_ID!
 let syncLease:string|undefined
 const result=counts()
 try{
  const raw=await db.rpc('claim_reto_whop_inbox_batch',{p_limit:3})
  if(raw.error)return result
  const claimed=batch(raw.data);if(!claimed)return result
  if(claimed.status!=='claimed')return counts(claimed.status==='disabled'?'deshabilitado':claimed.status==='occupied'?'ocupado':'lista')
  syncLease=claimed.syncLease;result.claimed=claimed.jobs.length
  const outcomes=await Promise.allSettled(claimed.jobs.map(j=>processJob(db,j,claimed.syncLease,clientId)))
  let complete=true
  for(const settled of outcomes){
   if(settled.status!=='fulfilled'||!settled.value){complete=false;continue}
   switch(settled.value){case'imported':result.imported++;break;case'already_imported':result.alreadyImported++;break;case'held':result.held++;break;case'retry':result.retry++;break;case'stale':result.stale++;break}
  }
  result.status=complete?'lista':'error'
  return result
 }catch{return result}
 finally{
  if(syncLease)try{
   const r=await db.rpc('finish_reto_whop_sales_sync',{p_lease:syncLease,p_counts:{status:result.status==='lista'?'lista':'error',dryRun:false,mode:'live',seen:result.claimed,imported:result.imported,wouldImport:0,alreadyImported:result.alreadyImported,reviewRequired:result.held,manualCollision:0,skipped:result.retry+result.stale}})
   if(r.error||r.data!==true)result.status='error'
  }catch{result.status='error'}
 }
}
