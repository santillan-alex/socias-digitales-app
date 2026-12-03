import 'server-only'
import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'

/** Whop's current v1 Standard Webhooks contract, pinned to the dated schema:
 * https://docs.whop.com/developer/guides/webhooks.md
 * Unlike a general whsec_ key, Whop uses its complete ws_ secret as the
 * HMAC key. Sign the bytes received; do not parse/re-serialize first. */
export const WHOP_RETO_WEBHOOK_DATE='2026-12-01'
export const WHOP_RETO_WEBHOOK_URL='https://app.sociasdigitales.com/api/whop/reto-events'
export const WHOP_RETO_WEBHOOK_TYPES=['payment.succeeded','refund.created','refund.updated','dispute_alert.created','dispute.created','dispute.updated','resolution_center_case.created','resolution_center_case.updated','resolution_center_case.decided'] as const
export type WhopRetoWebhookType=typeof WHOP_RETO_WEBHOOK_TYPES[number]
export type VerifiedWhopRetoEvent={messageId:string;accountId:typeof WHOP_EXPECTED_BUSINESS;type:WhopRetoWebhookType;paymentId:string|null;digest:string;eventAt:string}
export type WebhookVerification={status:'verified';event:VerifiedWhopRetoEvent}|{status:'invalid_signature'|'invalid_event'|'wrong_merchant'|'unsupported'}
export const MAX_WHOP_WEBHOOK_BYTES=512*1024
const MSG=/^msg_[A-Za-z0-9]{1,100}$/,PAY=/^pay_[A-Za-z0-9]{1,80}$/
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export const webhookMessageId=(x:unknown):x is string=>typeof x==='string'&&MSG.test(x)
export const webhookPaymentId=(x:unknown):x is string=>typeof x==='string'&&PAY.test(x)
export const webhookEventType=(x:unknown):x is WhopRetoWebhookType=>(WHOP_RETO_WEBHOOK_TYPES as readonly unknown[]).includes(x)
export const webhookSecretValida=(x:unknown):x is string=>typeof x==='string'&&/^ws_[A-Za-z0-9_-]{32,256}$/.test(x)
export const webhookRiskType=(x:WhopRetoWebhookType)=>x!=='payment.succeeded'
function timestamp(raw:unknown,nowMs:number):string|null{
 if(typeof raw!=='string'||raw.length>35||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw))return null
 const date=Date.parse(raw)
 return Number.isFinite(date)&&date<=nowMs+300_000?new Date(date).toISOString():null
}
export function verificarEventoWhopReto(raw:Uint8Array,headers:Headers,secret:unknown,nowMs=Date.now()):WebhookVerification{
 if(!webhookSecretValida(secret)||!Number.isFinite(nowMs)||raw.byteLength===0||raw.byteLength>MAX_WHOP_WEBHOOK_BYTES)return {status:'invalid_signature'}
 const messageId=headers.get('webhook-id'),sent=headers.get('webhook-timestamp'),signature=headers.get('webhook-signature')
 if(!webhookMessageId(messageId)||typeof sent!=='string'||!/^\d{10}$/.test(sent)||typeof signature!=='string'||!signature||signature.length>512||Math.abs(nowMs/1000-Number(sent))>300)return {status:'invalid_signature'}
 const tokens=signature.split(' ')
 if(!tokens.length||tokens.length>8||tokens.some(s=>!/^v[1-9][0-9]*,[A-Za-z0-9+/]+={0,2}$/.test(s)))return {status:'invalid_signature'}
 const expected=createHmac('sha256',Buffer.from(secret,'utf8')).update(messageId+'.'+sent+'.','utf8').update(raw).digest()
 let match=false
 for(const token of tokens){
  if(!/^v1,[A-Za-z0-9+/]{43}=$/.test(token))continue
  const given=Buffer.from(token.slice(3),'base64')
  if(given.length===expected.length&&given.toString('base64')===token.slice(3))match=timingSafeEqual(expected,given)||match
 }
 if(!match)return {status:'invalid_signature'}
 let parsed:unknown
 try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return {status:'invalid_event'}}
 if(!obj(parsed)||parsed.id!==messageId||parsed.api_version!=='v1'||parsed.api_version_date!==WHOP_RETO_WEBHOOK_DATE||!obj(parsed.data))return {status:'invalid_event'}
 if(parsed.account_id!==WHOP_EXPECTED_BUSINESS)return {status:'wrong_merchant'}
 if(!webhookEventType(parsed.type))return {status:'unsupported'}
 const eventAt=timestamp(parsed.timestamp,nowMs);if(!eventAt)return {status:'invalid_event'}
 const data=parsed.data
 // Account-level envelopes are authoritative scope. Reject a conflicting
 // resource account if present: never try a secondary merchant or child.
 if('account_id' in data&&data.account_id!==null&&data.account_id!==WHOP_EXPECTED_BUSINESS||obj(data.account)&&'id' in data.account&&data.account.id!==WHOP_EXPECTED_BUSINESS)return {status:'wrong_merchant'}
 let candidate:unknown
 if(parsed.type==='payment.succeeded'){
  if(data.account_id!==WHOP_EXPECTED_BUSINESS||!webhookPaymentId(data.id))return {status:'invalid_event'}
  candidate=data.id
 }else if(parsed.type==='dispute_alert.created'){
  // The official schema permits an unmatched alert (payment_id=null).
  candidate=data.payment_id
 }else{
  if(obj(data.payment)&&'account_id' in data.payment&&data.payment.account_id!==null&&data.payment.account_id!==WHOP_EXPECTED_BUSINESS)return {status:'wrong_merchant'}
  candidate=obj(data.payment)?data.payment.id:null
 }
 if(candidate!==null&&!webhookPaymentId(candidate))return {status:'invalid_event'}
 return {status:'verified',event:{messageId,accountId:WHOP_EXPECTED_BUSINESS,type:parsed.type,paymentId:candidate,digest:createHash('sha256').update(raw).digest('hex'),eventAt}}
}

/** Bounds the untrusted body before decoding or signature verification. */
export async function leerCuerpoWebhookWhop(request:Request):Promise<Uint8Array|null>{
 const ct=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase(),encoding=request.headers.get('content-encoding'),length=request.headers.get('content-length')
 if(ct!=='application/json'||encoding&&encoding!=='identity'||length!==null&&(!/^\d{1,9}$/.test(length)||Number(length)>MAX_WHOP_WEBHOOK_BYTES)||!request.body)return null
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let bytes=0
 try{
  for(;;){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>MAX_WHOP_WEBHOOK_BYTES){void reader.cancel().catch(()=>{});return null}chunks.push(chunk.value)}
  if(bytes===0||length!==null&&Number(length)!==bytes)return null
  const raw=new Uint8Array(bytes);let offset=0
  for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength}
  return raw
 }catch{return null}finally{reader.releaseLock()}
}
