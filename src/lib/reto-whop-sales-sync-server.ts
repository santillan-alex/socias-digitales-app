import 'server-only'
import {createHash} from 'node:crypto'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {CUENTAS_PRUEBA_COMERCIALES_IDS} from './test-accounts'
import {encuestaRetoHabilitada} from './reto-encuesta-access'
import {retoExperienciaNuevaPara} from './reto-experience'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {mirrorSnapshot,WHOP_MIRROR_KEY} from './whop-public-catalog'
import {idReto} from './reto-catalogo'
import {leerVentasWhopReto,leerVentaWhopReto,type PaymentProof,type PaymentReviewReason} from './reto-whop-sales-provider'

type Mode='pilot'|'live'
type Status='lista'|'denegado'|'incompleto'|'error'
export type SyncCounts={status:Status;dryRun:boolean;mode:Mode;seen:number;imported:number;wouldImport:number;alreadyImported:number;reviewRequired:number;manualCollision:number;skipped:number}
type SyncResultCounts=SyncCounts&{motivos:Partial<Record<PaymentReviewReason,number>>}
type DB=ReturnType<typeof createAdminClient>
const fixedPilot=[
 {productId:'prod_ufavRQrOYmJtU',variantId:'plan_PBNsRiBM6CtHw'},
 {productId:'prod_ocZucfjy5TLeg',variantId:'plan_WfXisau6HybsW'},
] as const
const reviewReasons=['not_paid','refund_or_dispute','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed'] as const
const payId=(x:unknown):x is string=>typeof x==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x)
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const id=(x:unknown,prefix:string)=>typeof x==='string'&&new RegExp('^'+prefix+'_[A-Za-z0-9]{1,80}$').test(x)
const amount=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=100_000_000_000
const money=(x:unknown)=>x==='ARS'||x==='USD'
const date=(x:unknown)=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x))
function proof(x:unknown):x is PaymentProof{
 return obj(x)&&Object.keys(x).sort().join(',')==='affiliateId,affiliateUserId,commissionCurrency,commissionMinor,grossCurrency,grossMinor,membershipId,merchantId,paidAt,paymentId,productId,saleDate,updatedAt,variantId'
 &&x.merchantId===WHOP_EXPECTED_BUSINESS&&payId(x.paymentId)&&id(x.productId,'prod')&&id(x.variantId,'plan')&&id(x.membershipId,'mem')&&id(x.affiliateId,'aff')&&id(x.affiliateUserId,'user')
 &&money(x.grossCurrency)&&amount(x.grossMinor)&&money(x.commissionCurrency)&&amount(x.commissionMinor)&&date(x.paidAt)&&date(x.updatedAt)&&typeof x.saleDate==='string'&&/^2026-12-\d{2}$/.test(x.saleDate)
}
function reason(x:unknown):x is PaymentReviewReason{return (reviewReasons as readonly unknown[]).includes(x)}
function review(x:unknown):x is {paymentId:string;reason:PaymentReviewReason}{return obj(x)&&Object.keys(x).sort().join(',')==='paymentId,reason'&&payId(x.paymentId)&&reason(x.reason)}
function pilotPaymentIds():string[]|null{
 const raw=process.env.SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS
 if(typeof raw!=='string'||raw.length>170)return null
 const ids=raw.split(',');return ids.length===2&&ids.every(payId)&&new Set(ids).size===2?ids:null
}
const mode=():Mode=>process.env.SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED==='true'?'live':'pilot'
const result=(dryRun:boolean,m:Mode,status:Status='error'):SyncResultCounts=>({status,dryRun,mode:m,seen:0,imported:0,wouldImport:0,alreadyImported:0,reviewRequired:0,manualCollision:0,skipped:0,motivos:{}})
function habilitado(m:Mode){
 const e=process.env
 return e.VERCEL_ENV==='production'&&e.SOCIAS_RETO_WHOP_SYNC_ENABLED==='true'&&e.SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY==='true'
 &&e.SOCIAS_RETO_BUSINESS_ENABLED==='true'&&e.SOCIAS_RETO_BUSINESS_SCHEMA_READY==='true'&&e.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'
 &&e.SOCIAS_WHOP_OAUTH_ENABLED==='true'&&id(e.WHOP_OAUTH_CLIENT_ID,'app')&&encuestaRetoHabilitada()&&isAdminSupabaseConfigured()
 &&(m==='live'?e.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED==='true'&&e.SOCIAS_RETO_REVOLUTION_ENABLED==='true':
 !!pilotPaymentIds()&&CUENTAS_PRUEBA_COMERCIALES_IDS.every(owner=>permitePilotoComercialPrueba(owner)&&retoExperienciaNuevaPara(owner)))
}
function validCounts(raw:unknown):raw is SyncCounts{
 return obj(raw)&&Object.keys(raw).sort().join(',')==='alreadyImported,dryRun,imported,manualCollision,mode,reviewRequired,seen,skipped,status,wouldImport'
 &&['lista','denegado','incompleto','error'].includes(String(raw.status))&&typeof raw.dryRun==='boolean'&&['pilot','live'].includes(String(raw.mode))
 &&['alreadyImported','imported','manualCollision','reviewRequired','seen','skipped','wouldImport'].every(k=>typeof raw[k]==='number'&&Number.isSafeInteger(raw[k])&&raw[k]>=0&&raw[k]<=10000)
}
const snapshot=async(db:DB)=>{
 const r=await db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
 if(r.error||mirrorSnapshot(r.data)?.publico.estado!=='lista'||!Array.isArray(r.data?.items))return null
 return new Set<string>(r.data.items.map((p:{productId:string;variantId:string})=>p.productId+':'+p.variantId))
}
function evidence(v:PaymentProof){
 // updatedAt may change on fulfilment or other non-financial edits. Hash only
 // stable provider facts; do not store an entire response or any customer data.
 const canonical={paymentId:v.paymentId,merchantId:v.merchantId,productId:v.productId,variantId:v.variantId,membershipId:v.membershipId,affiliateId:v.affiliateId,affiliateUserId:v.affiliateUserId,saleDate:v.saleDate,grossCurrency:v.grossCurrency,grossMinor:v.grossMinor,commissionCurrency:v.commissionCurrency,commissionMinor:v.commissionMinor,paidAt:v.paidAt,verifiedKind:'whop_paid_membership_fee'}
 return {proof:{...canonical,updatedAt:v.updatedAt},digest:createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}
}
async function leerPagosPiloto(ids:readonly string[]):Promise<{estado:'lista'|Status;ventas:PaymentProof[];revisar:{paymentId:string;reason:PaymentReviewReason}[]}>{
 const ventas:PaymentProof[]=[],revisar:{paymentId:string;reason:PaymentReviewReason}[]=[]
 // Do not import a partial result, even if one of the exact authorized payments
 // is valid; both lookups must return a verified candidate or an explicit hold.
 const responses=await Promise.all(ids.map(id=>leerVentaWhopReto(id)))
 for(let i=0;i<ids.length;i++){
  const r=responses[i],id=ids[i]
  if(r.estado==='verificada'&&proof(r.venta)&&r.venta.paymentId===id)ventas.push(r.venta)
  else if(r.estado==='revisar'&&r.paymentId===id&&reason(r.reason))revisar.push({paymentId:r.paymentId,reason:r.reason})
  else return {estado:r.estado==='denegado'?'denegado':r.estado==='error'?'error':'incompleto',ventas:[],revisar:[]}
 }
 return {estado:'lista',ventas,revisar}
}
/** Admin or separately authenticated cron may enter here. All provider calls
 * are GET-only. Lease globally bounds concurrency and frequency; each credit
 * and provider receipt is one atomic service-only transaction. */
export async function sincronizarVentasWhopReto(dryRun:boolean):Promise<SyncResultCounts|{status:'ocupado'|'deshabilitado';dryRun:boolean;mode:Mode}>{
 const m=mode(),counts=result(dryRun,m)
 if(typeof dryRun!=='boolean'||!habilitado(m))return {status:'deshabilitado',mode:m,dryRun}
 const db=createAdminClient(),client=process.env.WHOP_OAUTH_CLIENT_ID!,pilot=m==='pilot'?pilotPaymentIds():null
 if(m==='pilot'&&!pilot)return {status:'deshabilitado',mode:m,dryRun}
 let lease:string|undefined
 try{
  const c=await db.rpc('claim_reto_whop_sales_sync',{p_mode:m,p_dry_run:dryRun})
  if(c.error)return counts
  if(c.data===null)return {status:'ocupado',mode:m,dryRun}
  if(!idReto(c.data))return counts
  lease=c.data
  // The QA pilot is an exact payment allowlist; never scan all prior test
  // purchases or make an extra provider read outside the two authorized IDs.
  // The separate live mode is still gated, and cannot import internal products.
  const tuples=m==='pilot'?new Set(fixedPilot.map(x=>x.productId+':'+x.variantId)):await snapshot(db)
  const p=pilot?await leerPagosPiloto(pilot):await leerVentasWhopReto()
  if(!p||!['lista','denegado','incompleto','error'].includes(p.estado))return counts
  if(p.estado!=='lista'){counts.status=p.estado;return counts}
  if(!Array.isArray(p.ventas)||!Array.isArray(p.revisar)||p.ventas.length+p.revisar.length>200||!p.ventas.every(proof)||!p.revisar.every(review)){counts.status='incompleto';return counts}
  const ids=new Set([...p.ventas.map(x=>x.paymentId),...p.revisar.map(x=>x.paymentId)])
  if(ids.size!==p.ventas.length+p.revisar.length){counts.status='incompleto';return counts}
  // A recent listing may omit previously imported sales. Recheck explicitly
  // by payment ID, with a bounded backlog; never infer a refund from absence.
  const trackedQuery=db.from('reto_whop_sales_imports').select('payment_id,sale_id,review_reason,is_test',{count:'exact'}).not('sale_id','is',null).eq('is_test',m==='pilot')
  const tracked=await (pilot?trackedQuery.in('payment_id',pilot):trackedQuery).limit(201)
  if(tracked.error||!Array.isArray(tracked.data)||tracked.count!==tracked.data.length||tracked.data.length>200||tracked.data.some(x=>!payId(x.payment_id)||!idReto(x.sale_id)||x.is_test!==(m==='pilot')||pilot&&!pilot.includes(x.payment_id))){counts.status='incompleto';return counts}
  const missing=tracked.data.filter(x=>!ids.has(x.payment_id))
  if(pilot&&missing.length!==0||missing.length>6){counts.status='incompleto';return counts}
  const ventas=[...p.ventas],revisar=[...p.revisar]
  for(let i=0;i<missing.length;i+=3){
   const part=missing.slice(i,i+3),qs=await Promise.all(part.map(x=>leerVentaWhopReto(x.payment_id)))
   for(let j=0;j<part.length;j++){const x=part[j],q=qs[j]
    if(q.estado==='verificada'&&proof(q.venta)&&q.venta.paymentId===x.payment_id)ventas.push(q.venta)
    else if(q.estado==='revisar'&&q.paymentId===x.payment_id&&reason(q.reason))revisar.push({paymentId:q.paymentId,reason:q.reason})
    else {counts.status='incompleto';return counts}
   }
  }
  counts.seen=ventas.length+revisar.length
  const still=()=>habilitado(m)&&mode()===m&&process.env.WHOP_OAUTH_CLIENT_ID===client&&(!pilot||JSON.stringify(pilotPaymentIds())===JSON.stringify(pilot))
  for(const x of revisar){
   if(!still())return counts
   counts.motivos[x.reason]=(counts.motivos[x.reason]??0)+1
   const r=await db.rpc('review_reto_whop_sales_payment',{p_lease:lease,p_payment:x.paymentId,p_reason:x.reason})
   if(r.error)return counts
   if(r.data==='review_required')counts.reviewRequired++
   else if(r.data==='skipped')counts.skipped++
   else return counts
  }
  if(!tuples){counts.status='incompleto';return counts}
  const importedIds=new Set(tracked.data.map(x=>x.payment_id))
  for(const v of ventas){
   if(!still())return counts
   // The DB makes the final exact snapshot/owner check atomically; JS avoids
   // sending unrelated merchant payments into the import transaction.
   const tuple=v.productId+':'+v.variantId
   if(!tuples.has(tuple)){
    if(importedIds.has(v.paymentId)){const r=await db.rpc('review_reto_whop_sales_payment',{p_lease:lease,p_payment:v.paymentId,p_reason:'provider_changed'});if(r.error||r.data!=='review_required')return counts;counts.reviewRequired++}
    else counts.skipped++
    continue
   }
   const e=evidence(v),r=await db.rpc('import_reto_whop_sales_payment',{p_lease:lease,p_proof:e.proof,p_digest:e.digest,p_client_id:client})
   if(r.error)return counts
   if(r.data==='imported'&&!dryRun)counts.imported++
   else if(r.data==='would_import'&&dryRun)counts.wouldImport++
   else if(r.data==='already_imported')counts.alreadyImported++
   else if(r.data==='review_required')counts.reviewRequired++
   else if(r.data==='manual_collision')counts.manualCollision++
   else if(r.data==='skipped')counts.skipped++
   else return counts
  }
  counts.status='lista'
  return counts
 }catch{return counts}
 finally{
  if(lease)try{const persisted:SyncCounts={status:counts.status,dryRun:counts.dryRun,mode:counts.mode,seen:counts.seen,imported:counts.imported,wouldImport:counts.wouldImport,alreadyImported:counts.alreadyImported,reviewRequired:counts.reviewRequired,manualCollision:counts.manualCollision,skipped:counts.skipped};const f=await db.rpc('finish_reto_whop_sales_sync',{p_lease:lease,p_counts:persisted});if(f.error||f.data!==true)counts.status='error'}catch{counts.status='error'}
 }
}
/** Only an authorized administrator should receive aggregated diagnostics. */
export async function leerEstadoSyncWhopReto(){
 const m=mode()
 if(!habilitado(m))return {status:'deshabilitado' as const,mode:m}
 try{
  const db=createAdminClient(),[last,review]=await Promise.all([
   db.from('reto_whop_sales_sync_state').select('last_counts,last_finished_at,started_at,expires_at').limit(1).maybeSingle(),
   db.rpc('reto_whop_sales_review_count',{p_test:m==='pilot'})])
  const reviewCount=typeof review.data==='number'||typeof review.data==='string'&&/^\d{1,5}$/.test(review.data)?Number(review.data):NaN
  if(last.error||!last.data||last.data.last_counts!==null&&!validCounts(last.data.last_counts)||review.error||!Number.isSafeInteger(reviewCount)||reviewCount<0||reviewCount>10000)return {status:'error' as const,mode:m}
  return {status:'lista' as const,mode:m,ultimo:last.data.last_counts?.mode===m?last.data.last_counts:null,terminado:last.data.last_finished_at,requierenRevision:reviewCount,enCurso:typeof last.data.expires_at==='string'&&Date.parse(last.data.expires_at)>Date.now()}
 }catch{return {status:'error' as const,mode:m}}
}
