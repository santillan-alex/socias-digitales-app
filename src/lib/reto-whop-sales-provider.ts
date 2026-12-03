import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {RETO_BUSINESS_MAX_MINOR,type MonedaReto} from './reto-business'

// Only documented, merchant-scoped read endpoints; no buyer or raw provider
// payload is returned. The orchestration layer must additionally prove Reto
// eligibility, product/variant authorization and a unique affiliate identity.
const API='https://api.whop.com/api/v1'
const VERSION='2026-11-30'
const PAY=/^pay_[A-Za-z0-9]{1,80}$/,MEM=/^mem_[A-Za-z0-9]{1,80}$/,PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/,USER=/^user_[A-Za-z0-9]{1,80}$/,AFF=/^aff_[A-Za-z0-9]{1,80}$/
const MAX_PAYMENT_PAGES=8,PER_PAGE=5,MAX_PAID_DETAILS=24,MAX_FEES=64
const START=Date.parse('2026-12-01T03:00:00.000Z'),END=Date.parse('2027-01-01T03:00:00.000Z'),WEEK=7*24*60*60*1000
type Env=Record<string,string|undefined>
type Failure='denegado'|'incompleto'|'error'
export type PaymentReviewReason='not_paid'|'refund_or_dispute'|'out_of_edition'|'payment_incomplete'|'membership_unverified'|'affiliate_unverified'|'commission_unverified'|'currency_mismatch'|'provider_changed'
export type PaymentProof={paymentId:string;merchantId:string;productId:string;variantId:string;membershipId:string;affiliateId:string;affiliateUserId:string;saleDate:string;grossCurrency:MonedaReto;grossMinor:number;commissionCurrency:MonedaReto;commissionMinor:number;paidAt:string;updatedAt:string}
type Review={paymentId:string;reason:PaymentReviewReason}
export type PaymentProofResult={estado:'verificada';venta:PaymentProof}|({estado:'revisar'}&Review)|{estado:Failure}
export type PaymentsProofResult={estado:'lista'|Failure;ventas:PaymentProof[];revisar:Review[]}
type Base={paymentId:string;productId:string;variantId:string;membershipId:string;buyerId:string;saleDate:string;grossCurrency:MonedaReto;grossMinor:number;paidAt:string;updatedAt:string}
type Read={estado:'lista';raw:unknown}|{estado:'missing'|Failure}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const id=(value:unknown,pattern:RegExp):value is string=>typeof value==='string'&&pattern.test(value)
const review=(paymentId:string,reason:PaymentReviewReason):PaymentProofResult=>({estado:'revisar',paymentId,reason})
const empty=(estado:Failure):PaymentsProofResult=>({estado,ventas:[],revisar:[]})
const currency=(x:unknown):MonedaReto|null=>x==='ars'?'ARS':x==='usd'?'USD':null

/** Whop Money is a decimal string in major units, never a JS number.
 * Reject unsupported precision, exponent, negative, locale-formatted or overlarge
 * amounts. All conversion uses integer cents and never guesses an exchange rate. */
function money(raw:unknown,zeroAllowed=false):{currency:MonedaReto;minor:number}|null{
 if(!obj(raw)||raw.decimals!==2||typeof raw.amount!=='string'||raw.amount.length>20)return null
 const curr=currency(raw.currency),m=/^(0|[1-9]\d{0,10})(?:\.(\d{1,2}))?$/.exec(raw.amount)
 if(!curr||!m)return null
 const cents=BigInt(m[1])*BigInt(100)+BigInt((m[2]??'').padEnd(2,'0')||'0')
 return cents<=(BigInt(RETO_BUSINESS_MAX_MINOR))&&(zeroAllowed?cents>=BigInt(0):cents>BigInt(0))?{currency:curr,minor:Number(cents)}:null
}
function stamp(raw:unknown,now:Date):string|null{
 if(typeof raw!=='string'||raw.length>35)return null
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(raw)
 if(!m)return null
 const localDate=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6])))
 if(localDate.getUTCFullYear()!==Number(m[1])||localDate.getUTCMonth()!==Number(m[2])-1||localDate.getUTCDate()!==Number(m[3])||localDate.getUTCHours()!==Number(m[4])||localDate.getUTCMinutes()!==Number(m[5])||localDate.getUTCSeconds()!==Number(m[6]))return null
 const time=Date.parse(raw)
 return Number.isFinite(time)&&time<=now.getTime()?new Date(time).toISOString():null
}
const argentinaDate=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value))
function isRefundOrDispute(r:Record<string,unknown>){
 return r.auto_refunded===true||typeof r.refunded_at==='string'||typeof r.dispute_alerted_at==='string'||typeof r.dispute_created_at==='string'||typeof r.substatus==='string'&&(/refund/.test(r.substatus)||/^(dispute|resolution)_/.test(r.substatus))
}

function paymentBase(raw:unknown,expectedId:string,now:Date):{base:Base}|{reason:PaymentReviewReason}|null{
 if(!obj(raw)||raw.id!==expectedId||raw.account_id!==WHOP_EXPECTED_BUSINESS)return null
 if(isRefundOrDispute(raw))return {reason:'refund_or_dispute'}
 if(typeof raw.status!=='string'||typeof raw.substatus!=='string')return {reason:'payment_incomplete'}
 if(raw.status!=='paid'||raw.substatus!=='succeeded')return {reason:'not_paid'}
 if(raw.auto_refunded!==false||raw.refunded_at!==null||raw.dispute_alerted_at!==null||raw.dispute_created_at!==null)return {reason:'payment_incomplete'}
 if(!id(raw.product_id,PROD)||!id(raw.variant_id,PLAN)||!obj(raw.user)||!id(raw.user.id,USER))return {reason:'payment_incomplete'}
 if(!id(raw.membership_id,MEM))return {reason:'membership_unverified'}
 const gross=money(raw.presentment_total),settled=currency(raw.currency),refund=money(raw.refunded_amount,true),presentmentRefund=money(raw.presentment_refunded_amount,true),taxRefund=money(raw.tax_refunded_amount,true)
 if(!gross||!settled||!refund||!presentmentRefund||!taxRefund)return {reason:'payment_incomplete'}
 if(refund.minor!==0||presentmentRefund.minor!==0||taxRefund.minor!==0)return {reason:'refund_or_dispute'}
 if(settled!==gross.currency||refund.currency!==settled||presentmentRefund.currency!==gross.currency||taxRefund.currency!==settled)return {reason:'currency_mismatch'}
 const paidAt=stamp(raw.paid_at,now),updatedAt=stamp(raw.updated_at,now),createdAt=stamp(raw.created_at,now)
 if(!paidAt||!updatedAt||!createdAt||updatedAt<paidAt||createdAt>paidAt)return {reason:'payment_incomplete'}
 const saleDate=argentinaDate(paidAt)
 if(!/^2026-12-\d{2}$/.test(saleDate))return {reason:'out_of_edition'}
 return {base:{paymentId:expectedId,productId:raw.product_id,variantId:raw.variant_id,membershipId:raw.membership_id,buyerId:raw.user.id,saleDate,grossCurrency:gross.currency,grossMinor:gross.minor,paidAt,updatedAt}}
}
function membershipIdentity(raw:unknown,base:Base):{affiliateId:string;affiliateUserId:string}|{reason:PaymentReviewReason}{
 if(!obj(raw)||raw.id!==base.membershipId||!obj(raw.account)||raw.account.id!==WHOP_EXPECTED_BUSINESS||raw.product_id!==base.productId||raw.variant_id!==base.variantId||raw.user_id!==base.buyerId)return {reason:'membership_unverified'}
 const a=raw.affiliate
 if(!obj(a)||!id(a.id,AFF)||!id(a.user_id,USER)||a.user_id===base.buyerId||a.enabled!==true||!['custom','member','global'].includes(String(a.commission_source)))return {reason:'affiliate_unverified'}
 return {affiliateId:a.id,affiliateUserId:a.user_id}
}
function collectedCommission(raw:unknown,base:Base,now:Date):{commissionCurrency:MonedaReto;commissionMinor:number}|{reason:PaymentReviewReason}{
 if(!obj(raw)||!Array.isArray(raw.data)||raw.data.length>MAX_FEES||!obj(raw.page_info)||raw.page_info.has_next_page!==false||raw.page_info.has_previous_page!==false||raw.data.some(f=>!obj(f)||typeof f.type!=='string'||typeof f.origin!=='string'))return {reason:'commission_unverified'}
 // Multiple or discordant affiliate fee lines are ambiguous. Never sum them
 // or infer a commission from rates, margin, settlement or product prices.
 const affiliates=raw.data.filter(f=>f.type==='affiliate_program_fee'||f.origin==='affiliate_fee'||f.origin==='marketplace_affiliate_fee')
 if(affiliates.length!==1)return {reason:'commission_unverified'}
 const fee=affiliates[0]
 if(fee.type!=='affiliate_program_fee'||fee.origin!=='affiliate_fee')return {reason:'commission_unverified'}
 const collected=stamp(fee.collected_at,now),amount=money(fee.amount),settled=money(fee.settlement_amount)
 if(!collected||collected<base.paidAt||!amount||!settled)return {reason:'commission_unverified'}
 if(amount.currency!==base.grossCurrency||settled.currency!==amount.currency)return {reason:'currency_mismatch'}
 if(amount.minor!==settled.minor||amount.minor>base.grossMinor)return {reason:'commission_unverified'}
 return {commissionCurrency:amount.currency,commissionMinor:amount.minor}
}
async function reader(env:Env,transport:typeof fetch):Promise<{get:(path:string)=>Promise<Read>}|null>{
 if(env.VERCEL_ENV!=='production'||env.WHOP_ENVIRONMENT&&env.WHOP_ENVIRONMENT!=='production'||typeof env.WHOP_API_KEY!=='string'||!env.WHOP_API_KEY||env.WHOP_API_KEY.length>4096||/[\s\u0000-\u001f\u007f]/.test(env.WHOP_API_KEY))return null
 const identity=await comprobarConexionWhop(env,transport)
 if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return null
 const deadline=AbortSignal.timeout(40000)
 const get=async(path:string):Promise<Read>=>{
  try{
   const r=await transport(API+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':VERSION,Accept:'application/json'}})
   if(!r.ok){void r.body?.cancel().catch(()=>{});return {estado:r.status===401||r.status===403?'denegado':r.status===404?'missing':r.status===429?'incompleto':'error'}}
   try{return {estado:'lista',raw:await leerAcotado(r)}}catch{return {estado:'incompleto'}}
  }catch{return {estado:'error'}}
 }
 return {get}
}
type Getter=NonNullable<Awaited<ReturnType<typeof reader>>>['get']
const sameBase=(a:Base,b:Base)=>Object.entries(a).every(([k,v])=>b[k as keyof Base]===v)

async function prove(base:Base,get:Getter,now:Date):Promise<PaymentProofResult>{
 const [membership,fees]=await Promise.all([get('/memberships/'+base.membershipId),get('/payments/'+base.paymentId+'/fees')])
 if(membership.estado!=='lista')return membership.estado==='missing'?review(base.paymentId,'membership_unverified'):{estado:membership.estado}
 if(fees.estado!=='lista')return fees.estado==='missing'?review(base.paymentId,'commission_unverified'):{estado:fees.estado}
 const a=membershipIdentity(membership.raw,base)
 if('reason' in a)return review(base.paymentId,a.reason)
 const c=collectedCommission(fees.raw,base,now)
 if('reason' in c)return review(base.paymentId,c.reason)
 // Bracket affiliation/fee reads with an exact, fresh payment lookup so an
 // observed refund/dispute or movement of the paid evidence cannot be credited.
 const again=await get('/payments/'+base.paymentId)
 if(again.estado!=='lista')return {estado:again.estado==='missing'?'incompleto':again.estado}
 const verified=paymentBase(again.raw,base.paymentId,now)
 if(!verified)return {estado:'incompleto'}
 if('reason' in verified)return review(base.paymentId,verified.reason)
 if(!sameBase(base,verified.base))return review(base.paymentId,'provider_changed')
 const {paymentId,productId,variantId,membershipId,saleDate,grossCurrency,grossMinor,paidAt,updatedAt}=base
 return {estado:'verificada',venta:{paymentId,merchantId:WHOP_EXPECTED_BUSINESS,productId,variantId,membershipId,...a,saleDate,grossCurrency,grossMinor,...c,paidAt,updatedAt}}
}

/** Exact ID lookup also works for already-tracked payments outside today's scan
 * window. A review result is a hold, NOT authorization for a ledger reversal. */
export async function leerVentaWhopReto(paymentId:string,env:Env=process.env,transport:typeof fetch=fetch,now=new Date()):Promise<PaymentProofResult>{
 if(!id(paymentId,PAY)||!Number.isFinite(now.getTime()))return {estado:'incompleto'}
 try{
  const client=await reader(env,transport);if(!client)return {estado:'denegado'}
  const payment=await client.get('/payments/'+paymentId)
  if(payment.estado!=='lista')return {estado:payment.estado==='missing'?'incompleto':payment.estado}
  const base=paymentBase(payment.raw,paymentId,now)
  if(!base)return {estado:'incompleto'}
  return 'reason' in base?review(paymentId,base.reason):await prove(base.base,client.get,now)
 }catch{return {estado:'error'}}
}

/** Complete bounded recent scan by merchant, optionally filtered to an explicit
 * small product allowlist (the orchestrator/DB independently check variants).
 * All payment statuses are read so refunded/disputed payments are not silently
 * filtered away. This is not an exhaustive lifetime history: older tracked
 * payments must be verified separately by exact ID. No partial result on
 * transport, pagination, account, budget or malformed response failures. */
export async function leerVentasWhopReto(env:Env=process.env,transport:typeof fetch=fetch,now=new Date(),productIds?:readonly string[]):Promise<PaymentsProofResult>{
 if(!Number.isFinite(now.getTime())||productIds&&(productIds.length<1||productIds.length>10||new Set(productIds).size!==productIds.length||productIds.some(x=>!id(x,PROD))))return empty('incompleto')
 const upper=Math.min(now.getTime(),END-1),lower=Math.max(START-1,upper-WEEK)
 if(upper<START)return empty('incompleto')
 try{
  const client=await reader(env,transport);if(!client)return empty('denegado')
  const ids=new Set<string>(),cursors=new Set<string>(),bases:Base[]=[],holds:Review[]=[]
  let cursor:string|null=null,total:number|null=null,complete=false,previousTime=Infinity
  for(let n=0;n<MAX_PAYMENT_PAGES;n++){
   const query=new URLSearchParams({account_id:WHOP_EXPECTED_BUSINESS,mode:'account_sales',created_after:new Date(lower).toISOString(),created_before:new Date(upper+1).toISOString(),order:'created_at',direction:'desc',first:String(PER_PAGE),include_total_count:'true'})
   if(cursor)query.set('after',cursor)
   for(const productId of productIds??[])query.append('product_ids',productId)
   const page=await client.get('/payments?'+query)
   if(page.estado!=='lista')return empty(page.estado==='missing'?'incompleto':page.estado)
   const r=page.raw
   if(!obj(r)||!Array.isArray(r.data)||r.data.length>PER_PAGE||!obj(r.page_info)||typeof r.page_info.has_next_page!=='boolean'||r.page_info.total_count_capped!==false||typeof r.page_info.total_count!=='number'||!Number.isSafeInteger(r.page_info.total_count)||r.page_info.total_count<0||r.page_info.total_count>MAX_PAYMENT_PAGES*PER_PAGE)return empty('incompleto')
   if(total!==null&&r.page_info.total_count!==total)return empty('incompleto')
   total=r.page_info.total_count
   for(const row of r.data){
    if(!obj(row)||!id(row.id,PAY)||row.account_id!==WHOP_EXPECTED_BUSINESS||ids.has(row.id)||productIds&&(!id(row.product_id,PROD)||!productIds.includes(row.product_id)))return empty('incompleto')
    const createdAt=stamp(row.created_at,now)
    if(!createdAt)return empty('incompleto')
    const time=Date.parse(createdAt)
    if(time<=lower||time>upper||time>previousTime)return empty('incompleto')
    previousTime=time;ids.add(row.id)
    const result=paymentBase(row,row.id,now)
    if(!result)return empty('incompleto')
    if('reason' in result)holds.push({paymentId:row.id,reason:result.reason});else bases.push(result.base)
    if(bases.length>MAX_PAID_DETAILS)return empty('incompleto')
   }
   if(!r.page_info.has_next_page){complete=true;break}
   if(!r.data.length||typeof r.page_info.end_cursor!=='string'||!r.page_info.end_cursor||r.page_info.end_cursor.length>512||/[\u0000-\u001f\u007f]/.test(r.page_info.end_cursor)||cursors.has(r.page_info.end_cursor))return empty('incompleto')
   cursor=r.page_info.end_cursor;cursors.add(cursor)
  }
  if(!complete||total!==ids.size)return empty('incompleto')
  const ventas:PaymentProof[]=[]
  // Bounded parallel detail reads with a single overall deadline.
  for(let i=0;i<bases.length;i+=3){
   for(const result of await Promise.all(bases.slice(i,i+3).map(base=>prove(base,client.get,now)))){
    if(result.estado==='verificada')ventas.push(result.venta)
    else if(result.estado==='revisar')holds.push({paymentId:result.paymentId,reason:result.reason})
    else return empty(result.estado)
   }
  }
  return {estado:'lista',ventas,revisar:holds}
 }catch{return empty('error')}
}
