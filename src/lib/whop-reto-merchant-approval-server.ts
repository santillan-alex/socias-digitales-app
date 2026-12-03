import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { parseSingleReference } from './whop-single-affiliate'

type Env=Record<string,string|undefined>
export type EntradaAprobacionWhopReto={
 ownerId:string;userId:string;code:string;reference:string
 source:'verified_oauth'|'native_link';sourceProductId?:string
}
export type EstadoAprobacionWhopReto='created'|'already_active'|'blocked'|'identity_unconfirmed'|'read_unavailable'|'write_denied'|'write_unconfirmed'
type Status='active'|'archived'|'deleted'|null
type Enrollment={id:string;userId:string;code:string|null;status:Status;productId?:string}
type Resource='affiliates'|'product_affiliates'
type Scan={ok:true;matches:Enrollment[]}|{ok:false}

const api='https://api.whop.com/api/v1/',version='2026-12-01'
const pageSize=50,maxPages=8
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const uuid=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
const userOk=(id:unknown):id is string=>typeof id==='string'&&/^user_[A-Za-z0-9]{1,80}$/.test(id)
const codeOk=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(id)
const productOk=(id:unknown):id is string=>typeof id==='string'&&/^prod_[A-Za-z0-9]{1,80}$/.test(id)
const affOk=(id:unknown):id is string=>typeof id==='string'&&/^aff_[A-Za-z0-9]{1,80}$/.test(id)
const apafOk=(id:unknown):id is string=>typeof id==='string'&&/^apaf_[A-Za-z0-9]{1,80}$/.test(id)
function configured(env:Env):env is Env&{WHOP_API_KEY:string}{
 const key=env.WHOP_API_KEY
 return env.VERCEL_ENV==='production'&&(!env.WHOP_ENVIRONMENT||env.WHOP_ENVIRONMENT==='production')
  &&env.SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED==='true'&&env.SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY==='true'
  &&env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'&&typeof key==='string'&&key.length>0&&key.length<=4096&&!/[\s\x00-\x1f\x7f]/.test(key)
}
function valid(input:EntradaAprobacionWhopReto):boolean{
 if(!input||!uuid(input.ownerId)||!userOk(input.userId)||!codeOk(input.code))return false
 const ref=parseSingleReference(input.reference)
 if(!ref||ref.code!==input.code||ref.reference!==input.reference)return false
 if(input.source==='verified_oauth')return input.reference===input.code&&input.sourceProductId===undefined
 return input.source==='native_link'&&input.reference!==input.code&&productOk(input.sourceProductId)
}
function client(key:string,transport:typeof fetch,deadline:AbortSignal){
 return (path:string,method:'GET'|'POST'='GET',body?:string)=>transport(api+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),
  headers:{Authorization:'Bearer '+key,Accept:'application/json','Api-Version-Date':version,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(body===undefined?{}:{body})})
}
type RequestProvider=ReturnType<typeof client>
async function json(response:Response):Promise<unknown>{
 if(!response.ok){void response.body?.cancel().catch(()=>{});return null}
 try{return await leerAcotado(response)}catch{return null}
}
const bounded=(transport:typeof fetch,deadline:AbortSignal):typeof fetch=>(resource,init)=>transport(resource,{...init,signal:init?.signal?AbortSignal.any([init.signal,deadline]):deadline})
async function merchant(env:Env,transport:typeof fetch):Promise<boolean>{
 const r=await comprobarConexionWhop(env,transport)
 return r.estado==='verificado'&&r.cuenta?.id===WHOP_EXPECTED_BUSINESS
}
async function profile(userId:string,request:RequestProvider):Promise<string|null>{
 const p=await json(await request('users/'+userId+'?include_balance=false'))
 return object(p)&&p.id===userId&&codeOk(p.username)?p.username:null
}
/** Called only with the student's freshly verified OAuth subject. The returned
 * public username is the student's code, not evidence of an affiliate grant. */
export async function leerCodigoWhopVerificado(userId:string,env:Env=process.env,transport:typeof fetch=fetch):Promise<string|null>{
 if(!configured(env)||!userOk(userId))return null
 try{
  const deadline=AbortSignal.timeout(18_000),limited=bounded(transport,deadline)
  if(!await merchant(env,limited))return null
  return await profile(userId,client(env.WHOP_API_KEY,limited,deadline))
 }catch{return null}
}

function project(value:unknown,resource:Resource):Enrollment|null{
 if(!object(value)||!object(value.user)||!userOk(value.user.id)||(value.user.username!==null&&!codeOk(value.user.username)))return null
 if(value.status!=='active'&&value.status!=='archived'&&value.status!=='deleted'&&value.status!==null)return null
 const base={userId:value.user.id,code:value.user.username as string|null,status:value.status as Status}
 if(resource==='affiliates')return affOk(value.id)&&object(value.company)&&value.company.id===WHOP_EXPECTED_BUSINESS?{id:value.id,...base}:null
 return apafOk(value.id)&&object(value.product)&&productOk(value.product.id)?{id:value.id,...base,productId:value.product.id}:null
}
const relevant=(r:Enrollment,i:EntradaAprobacionWhopReto)=>r.userId===i.userId||r.code?.toLowerCase()===i.code.toLowerCase()
const exact=(r:Enrollment|null,i:EntradaAprobacionWhopReto):r is Enrollment=>r!==null&&r.userId===i.userId&&r.code===i.code&&r.status==='active'
function equal(a:Enrollment,b:Enrollment){return a.id===b.id&&a.userId===b.userId&&a.code===b.code&&a.status===b.status&&a.productId===b.productId}
async function scan(input:EntradaAprobacionWhopReto,resource:Resource,request:RequestProvider,options:{query?:true;status?:Exclude<Status,null>;productId?:string}={}):Promise<Scan>{
 const seen=new Set<string>(),cursors=new Set<string>(),matches:Enrollment[]=[]
 let after:string|undefined,total:number|undefined
 for(let page=0;page<maxPages;page++){
  const q=new URLSearchParams({account_id:WHOP_EXPECTED_BUSINESS,first:String(pageSize)})
  if(options.query)q.set('query',input.code)
  if(options.status)q.set('status',options.status)
  if(options.productId)q.set('product_ids',options.productId)
  if(after)q.set('after',after)
  const x=await json(await request(resource+'?'+q.toString()))
  if(!object(x)||!Array.isArray(x.data)||x.data.length>pageSize||!object(x.page_info)||typeof x.page_info.has_next_page!=='boolean')return {ok:false}
  if(resource==='product_affiliates'&&x.total_count!==undefined&&x.total_count!==null){
   if(typeof x.total_count!=='number'||!Number.isSafeInteger(x.total_count)||x.total_count<0||total!==undefined&&x.total_count!==total)return {ok:false}
   total=x.total_count
  }
  for(const value of x.data){
   const r=project(value,resource)
   if(!r||seen.has(r.id)||(options.status&&r.status!==options.status)||(options.productId&&r.productId!==options.productId))return {ok:false}
   seen.add(r.id)
   if(relevant(r,input))matches.push(r)
  }
  if(!x.page_info.has_next_page)return total===undefined||total===seen.size?{ok:true,matches}:{ok:false}
  const next=x.page_info.end_cursor
  if(!x.data.length||typeof next!=='string'||!next||next.length>1024||/[\x00-\x1f\x7f]/.test(next)||cursors.has(next))return {ok:false}
  cursors.add(next);after=next
 }
 return {ok:false}
}
async function ownsProduct(id:string,request:RequestProvider):Promise<boolean>{
 if(!productOk(id))return false
 const product=await json(await request('products/'+id))
 return object(product)&&product.id===id&&object(product.account)&&product.account.id===WHOP_EXPECTED_BUSINESS
}
type Reconciliation={status:'empty'|'active';rows:Enrollment[]}|{status:'blocked'|'read_unavailable'}
function reconcile(scans:Scan[],input:EntradaAprobacionWhopReto,product:boolean):Reconciliation{
 const rows=new Map<string,Enrollment>()
 for(const result of scans){
  if(!result.ok)return {status:'read_unavailable'}
  for(const row of result.matches){
   if(!exact(row,input))return {status:'blocked'}
   const prior=rows.get(row.id);if(prior&&!equal(prior,row))return {status:'blocked'}
   rows.set(row.id,row)
  }
 }
 const values=[...rows.values()]
 if(product?new Set(values.map(x=>x.productId)).size!==values.length:values.length>1)return {status:'blocked'}
 return {status:values.length?'active':'empty',rows:values}
}
async function confirmProduct(rows:Enrollment[],input:EntradaAprobacionWhopReto,request:RequestProvider):Promise<EstadoAprobacionWhopReto>{
 const matching=rows.filter(x=>input.sourceProductId===undefined||x.productId===input.sourceProductId)
 if(!matching.length)return 'blocked'
 return await ownsProduct(matching[0].productId!,request)?'already_active':'read_unavailable'
}
async function applicationRequired(request:RequestProvider):Promise<boolean|null>{
 const result=await json(await request('accounts/'+WHOP_EXPECTED_BUSINESS+'/affiliate_program'))
 return object(result)&&typeof result.application_required==='boolean'?result.application_required:null
}
/** One merchant write after a durable, explicit admin claim for a particular
 * active Reto inscription. Caller supplies the DB-verified owner, OAuth subject
 * and consented reference; no client-supplied seller/commission/product writes.
 * A complete bounded scan is deliberate: absence in a username search alone
 * cannot prove that an account hasn't already been enrolled or archived.
 * No automatic retry, override, reactivation or broad commercial permissions. */
export async function aprobarAfiliacionWhopReto(input:EntradaAprobacionWhopReto,beforeWrite:()=>Promise<boolean>,env:Env=process.env,transport:typeof fetch=fetch):Promise<EstadoAprobacionWhopReto>{
 if(!configured(env)||!valid(input)||typeof beforeWrite!=='function')return 'blocked'
 let attempted=false
 try{
  const deadline=AbortSignal.timeout(42_000),limited=bounded(transport,deadline),request=client(env.WHOP_API_KEY,limited,deadline)
  if(!await merchant(env,limited)||await profile(input.userId,request)!==input.code)return 'identity_unconfirmed'
  // For references resolved from a verified catalog, recheck the product is
  // still owned by MujerBlack. Code-only requires an independently verified
  // OAuth subject and exact fresh username, never a guessed URL.
  if(input.sourceProductId&&!await ownsProduct(input.sourceProductId,request))return 'read_unavailable'
  // Legacy public API documents active and archived filters. Deleted/null
  // evidence from the default/all-status listing still vetoes a write, but
  // do not depend on the generic enum's untested deleted filter.
  const legacyOpts=[{}, {query:true}, {status:'active'}, {status:'archived'}] as const
  const legacyRead=await Promise.all(legacyOpts.map(o=>scan(input,'affiliates',request,o)))
  const legacy=reconcile(legacyRead,input,false)
  if(legacy.status==='blocked'||legacy.status==='read_unavailable')return legacy.status
  if(legacy.status==='active'){
   // Positive exact proof is read-only: it does not require a complete
   // merchant-wide product list. The normal student reverify still checks
   // each product's current permission. For a native source, respect an
   // archived source-specific enrollment before reporting existing approval.
   const record=legacy.rows[0],again=project(await json(await request('affiliates/'+record.id)),'affiliates')
   if(!exact(again,input)||!equal(record,again))return 'read_unavailable'
   if(input.sourceProductId){
    const source=reconcile([await scan(input,'product_affiliates',request,{productId:input.sourceProductId})],input,true)
    if(source.status==='blocked'||source.status==='read_unavailable')return source.status
   }
   return 'already_active'
  }
  // First consult the indexed and exact-source product scopes. An exact product
  // enrollment suffices in an open global program; in an application-only
  // program it is partial and cannot complete a consented full-catalog request.
  const narrow=await Promise.all([
   scan(input,'product_affiliates',request,{query:true}),
   ...(input.sourceProductId?[scan(input,'product_affiliates',request,{productId:input.sourceProductId})]:[])
  ])
  const narrowResult=reconcile(narrow,input,true)
  if(narrowResult.status==='blocked'||narrowResult.status==='read_unavailable')return narrowResult.status
  if(narrowResult.status==='active'){
   const confirmed=await confirmProduct(narrowResult.rows,input,request)
   if(confirmed!=='already_active')return confirmed
   const required=await applicationRequired(request)
   if(required===null)return 'read_unavailable'
   if(!required)return 'already_active'
  }
  // Only a prospective write needs the complete unindexed product scans,
  // including archived. Bounds, malformed or inaccessible data fail closed.
  const productOpts=[{}, {status:'active'}, {status:'archived'}] as const
  const broad=await Promise.all(productOpts.map(o=>scan(input,'product_affiliates',request,o)))
  const products=reconcile([...narrow,...broad],input,true)
  if(products.status==='blocked'||products.status==='read_unavailable')return products.status
  if(products.status==='active'){
   const confirmed=await confirmProduct(products.rows,input,request)
   if(confirmed!=='already_active')return confirmed
   const required=await applicationRequired(request)
   if(required===null)return 'read_unavailable'
   if(!required)return 'already_active'
   // Product-only enrollment still is not an approved account affiliate.
   // A closed program deliberately needs the one explicit merchant approval
   // below, after all-scope reconciliation and final durable consent claim.
   // No overrides, rates, product grants or reversals are written by this path.
   const latestLegacy=reconcile(await Promise.all(legacyOpts.map(o=>scan(input,'affiliates',request,o))),input,false)
   if(latestLegacy.status==='blocked'||latestLegacy.status==='read_unavailable')return latestLegacy.status
   if(latestLegacy.status==='active'){
    const record=latestLegacy.rows[0],again=project(await json(await request('affiliates/'+record.id)),'affiliates')
    return exact(again,input)&&equal(record,again)?'already_active':'read_unavailable'
   }
  }
  if(deadline.aborted)return 'read_unavailable'
  // Reconfirm durable DB claim and consent after provider reads and just before
  // dispatching. The API has no server-side CAS; ambiguity must never retry.
  let allowed=false
  try{allowed=await beforeWrite()===true}catch{return 'blocked'}
  if(!allowed||!configured(env)||deadline.aborted)return 'blocked'
  attempted=true
  const response=await request('affiliates','POST',JSON.stringify({account_id:WHOP_EXPECTED_BUSINESS,user_identifier:input.userId}))
  if(response.status!==200){void response.body?.cancel().catch(()=>{});return [400,401,403,404,422].includes(response.status)?'write_denied':'write_unconfirmed'}
  const created=project(await json(response),'affiliates')
  if(!exact(created,input))return 'write_unconfirmed'
  const confirmed=project(await json(await request('affiliates/'+created.id)),'affiliates')
  return exact(confirmed,input)&&equal(created,confirmed)?'created':'write_unconfirmed'
 }catch{return attempted?'write_unconfirmed':'read_unavailable'}
}
