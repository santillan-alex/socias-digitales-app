import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'

// One explicitly approved QA registration, not a general merchant-write flow.
// The admin caller must consume its separate, durable one-time authorization
// before invoking this helper, with the verified OAuth subject from the DB.
export const WHOP_AFFILIATE_CREATE_PILOT_OWNER='7113b596-5e18-4a72-822e-21b85d8c611c'
export const WHOP_AFFILIATE_CREATE_PILOT_CODE='surecombine9b'
type Env=Record<string,string|undefined>
type Input={ownerId:string;userId:string;code:string}
export type EstadoCreacionAfiliacionWhopPiloto='created'|'already_active'|'blocked'|'identity_unconfirmed'|'read_unavailable'|'write_denied'|'write_unconfirmed'
type Affiliate={id:string;userId:string;code:string|null;status:'active'|'archived'|'deleted'|null}
type Scan={ok:true;matches:Affiliate[]}|{ok:false}
const api='https://api.whop.com/api/v1/'
const version='2026-12-01'
const MAX_PAGES=4,PAGE_SIZE=50
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const userIdOk=(id:unknown):id is string=>typeof id==='string'&&/^user_[A-Za-z0-9]{1,80}$/.test(id)
const affiliateIdOk=(id:unknown):id is string=>typeof id==='string'&&/^aff_[A-Za-z0-9]{1,80}$/.test(id)
function projectedAffiliate(value:unknown):Affiliate|null{
 if(!object(value)||!affiliateIdOk(value.id)||!object(value.company)||value.company.id!==WHOP_EXPECTED_BUSINESS||!object(value.user)||!userIdOk(value.user.id)||value.user.username!==null&&typeof value.user.username!=='string'||value.status!==null&&value.status!=='active'&&value.status!=='archived'&&value.status!=='deleted')return null
 return {id:value.id,userId:value.user.id,code:value.user.username as string|null,status:value.status}
}
const exactActive=(a:Affiliate|null,input:Input):a is Affiliate=>!!a&&a.status==='active'&&a.userId===input.userId&&a.code===input.code
const relevant=(a:Affiliate,input:Input)=>a.userId===input.userId||a.code===input.code
function provider(token:string,transport:typeof fetch,deadline:AbortSignal){
 return (path:string,method:'GET'|'POST',body?:string)=>transport(api+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+token,Accept:'application/json','Api-Version-Date':version,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(body===undefined?{}:{body})})
}
type RequestProvider=ReturnType<typeof provider>
async function read(r:Response):Promise<unknown>{
 if(!r.ok){void r.body?.cancel().catch(()=>{});return null}
 try{return await leerAcotado(r)}catch{return null}
}
/** Listing all statuses as well as explicit active/archived views avoids
 * interpreting an omitted index result (or a default active list) as absence.
 * Never return or log unrelated Whop account records. */
async function scan(input:Input,request:RequestProvider,options:{query?:boolean;status?:'active'|'archived'}={}):Promise<Scan>{
 const seen=new Set<string>(),cursors=new Set<string>(),matches:Affiliate[]=[];let after:string|undefined
 for(let page=0;page<MAX_PAGES;page++){
  const q=new URLSearchParams({account_id:WHOP_EXPECTED_BUSINESS,first:String(PAGE_SIZE)})
  if(options.query)q.set('query',input.code)
  if(options.status)q.set('status',options.status)
  if(after)q.set('after',after)
  const x=await read(await request('affiliates?'+q.toString(),'GET'))
  if(!object(x)||!Array.isArray(x.data)||x.data.length>PAGE_SIZE||!object(x.page_info)||typeof x.page_info.has_next_page!=='boolean')return {ok:false}
  for(const row of x.data){
   const a=projectedAffiliate(row)
   if(!a||options.status&&a.status!==options.status||seen.has(a.id))return {ok:false}
   seen.add(a.id);if(relevant(a,input))matches.push(a)
  }
  if(!x.page_info.has_next_page)return {ok:true,matches}
  const next=x.page_info.end_cursor
  if(!x.data.length||typeof next!=='string'||!next||next.length>1024||/[\x00-\x1f\x7f]/.test(next)||cursors.has(next))return {ok:false}
  cursors.add(next);after=next
 }
 return {ok:false}
}

/** Official Current API POST /affiliates creates one affiliate record. Do not
 * use it to reactivate archived records, change commissions, or infer identity
 * from the public referral code. The provider has no conditional-create CAS;
 * this preflight must be followed by the single permitted request immediately. */
export async function crearAfiliacionWhopPiloto(input:Input,env:Env=process.env,transport:typeof fetch=fetch):Promise<EstadoCreacionAfiliacionWhopPiloto>{
 const key=env.WHOP_API_KEY
 if(input?.ownerId!==WHOP_AFFILIATE_CREATE_PILOT_OWNER||input?.code!==WHOP_AFFILIATE_CREATE_PILOT_CODE||!userIdOk(input?.userId)||env.SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED!=='true'||env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true'||env.VERCEL_ENV!=='production'||env.WHOP_ENVIRONMENT&&env.WHOP_ENVIRONMENT!=='production'||typeof key!=='string'||!key||key.length>4096||/[\s\x00-\x1f\x7f]/.test(key))return 'blocked'
 let attempted=false
 try{
  const deadline=AbortSignal.timeout(35_000)
  const boundedTransport:typeof fetch=(resource,init)=>transport(resource,{...init,signal:init?.signal?AbortSignal.any([init.signal,deadline]):deadline})
  const connection=await comprobarConexionWhop(env,boundedTransport)
  if(connection.estado!=='verificado'||connection.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return 'identity_unconfirmed'
  const request=provider(key,boundedTransport,deadline)
  const profile=await read(await request('users/'+input.userId+'?include_balance=false','GET'))
  if(!object(profile)||profile.id!==input.userId||profile.username!==input.code)return 'identity_unconfirmed'
  const scans=await Promise.all([scan(input,request),scan(input,request,{query:true}),scan(input,request,{status:'active'}),scan(input,request,{status:'archived'})])
  if(scans.some(s=>!s.ok))return 'read_unavailable'
  const matches=new Map<string,Affiliate>()
  for(const s of scans){if(!s.ok)return 'read_unavailable';for(const row of s.matches){
   // An exact ID or exact code with changed ownership/status is a veto. Never
   // use the idempotent provider POST to repair an archived affiliate.
   if(!exactActive(row,input))return 'blocked'
   matches.set(row.id,row)
  }}
  if(matches.size>1)return 'blocked'
  if(matches.size===1)return 'already_active'
  if(deadline.aborted)return 'read_unavailable'
  attempted=true
  // This is the only mutation; no override, plan, product, price or commission
  // payload. Do not retry after any response or ambiguous transport failure.
  const response=await request('affiliates','POST',JSON.stringify({account_id:WHOP_EXPECTED_BUSINESS,user_identifier:input.userId}))
  if(response.status!==200){void response.body?.cancel().catch(()=>{});return [400,401,403,404,422].includes(response.status)?'write_denied':'write_unconfirmed'}
  const created=projectedAffiliate(await read(response))
  if(!exactActive(created,input))return 'write_unconfirmed'
  const confirmed=projectedAffiliate(await read(await request('affiliates/'+created.id,'GET')))
  return exactActive(confirmed,input)&&confirmed.id===created.id?'created':'write_unconfirmed'
 }catch{return attempted?'write_unconfirmed':'read_unavailable'}
}
