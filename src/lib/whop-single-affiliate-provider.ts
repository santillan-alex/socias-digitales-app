import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {exactAffiliateFromProvider,esVinculacionWhop,type BoundAffiliate} from './whop-single-affiliate'
/** Supported Legacy-only account Affiliates resource; no native asset list or writes. */
export type AffiliateDiagnostic = {ok:true;binding:BoundAffiliate}|{ok:false;reason:'disabled'|'identity'|'http'|'invalid_response'|'incomplete'|'no_exact_match'|'invalid_binding'|'transport';httpStatus?:number}
async function inspectLegacyAffiliate(code:string,env:Env,transporte:typeof fetch,onFallback=()=>{}):Promise<AffiliateDiagnostic>{
 if(env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true'||!/^[A-Za-z0-9-]{1,80}$/.test(code)||!env.WHOP_API_KEY)return {ok:false,reason:'disabled'}
 transporte=boundedTransport(transporte)
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return {ok:false,reason:'identity'}
  const u=new URL('https://api.whop.com/api/v1/affiliates')
  u.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS);u.searchParams.set('query',code);u.searchParams.set('status','active');u.searchParams.set('first','20')
  const r=await transporte(u.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {ok:false,reason:'http',httpStatus:r.status}}
  let raw:unknown;try{raw=await leerAcotado(r)}catch{return {ok:false,reason:'invalid_response'}}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {ok:false,reason:'invalid_response'}
  const x=raw as {data?:unknown;page_info?:{has_next_page?:unknown}}
  if(!Array.isArray(x.data)||x.data.length>20||typeof x.page_info?.has_next_page!=='boolean')return {ok:false,reason:'invalid_response'}
  if(x.page_info.has_next_page)return {ok:false,reason:'incomplete'}
  const matches=x.data.filter(y=>!!y&&typeof y==='object'&&y.user?.username===code)
  if(matches.length===0){onFallback();return await legacyActiveByAccount(code,env,transporte)}
  if(matches.length!==1)return {ok:false,reason:'no_exact_match'}
  const binding=exactAffiliateFromProvider(raw,code)
  return binding?{ok:true,binding}:{ok:false,reason:'invalid_binding'}
 }catch{return {ok:false,reason:'transport'}}
}
export async function diagnosticarAfiliacionWhop(code:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<AffiliateDiagnostic>{return inspectLegacyAffiliate(code,env,transporte)}
export async function verificarAfiliacionWhop(code:string,env:Record<string,string|undefined>=process.env,transporte:typeof fetch=fetch):Promise<BoundAffiliate|null>{const r=await diagnosticarAfiliacionWhop(code,env,transporte);return r.ok?r.binding:null}
// Do not invent native asset URLs. Current documented APIs do not enumerate referral assets.
export async function leerManifestWhopNativoVerificado():Promise<null>{return null}

/** Read-only product enrollment evidence; never represent apaf_ as a legacy aff_ binding. */
export type ProductAffiliateDiagnostic='both'|'one'|'none'|'incomplete'|'invalid_response'|'invalid_binding'|'http'|'transport'|'disabled'
export async function diagnosticarInscripcionesProducto(code:string,expectedProducts:readonly string[],env:Record<string,string|undefined>=process.env,transporte:typeof fetch=fetch):Promise<ProductAffiliateDiagnostic>{
 if(env.SOCIAS_WHOP_SINGLE_CODE_PRODUCT_DIAGNOSTIC_ENABLED!=='true'||env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED!=='true'||!/^[A-Za-z0-9-]{1,80}$/.test(code)||!env.WHOP_API_KEY||expectedProducts.length!==2||new Set(expectedProducts).size!==2||expectedProducts.some(p=>!/^prod_[A-Za-z0-9]{1,80}$/.test(p)))return 'disabled'
 // Caller has already validated account identity via the preceding legacy GET.
 try{
  const u=new URL('https://api.whop.com/api/v1/product_affiliates');u.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS);u.searchParams.set('query',code);u.searchParams.set('status','active');u.searchParams.set('first','100')
  const response=await transporte(u.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-12-01',Accept:'application/json'}})
  if(!response.ok){void response.body?.cancel().catch(()=>{});return 'http'}
  let raw:unknown;try{raw=await leerAcotado(response)}catch{return 'invalid_response'}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return 'invalid_response'
  const x=raw as {data?:unknown;page_info?:{has_next_page?:unknown}};if(!Array.isArray(x.data)||x.data.length>100||typeof x.page_info?.has_next_page!=='boolean')return 'invalid_response'
  if(x.page_info.has_next_page)return 'incomplete'
  const matches=x.data.filter(y=>!!y&&typeof y==='object'&&y.user?.username===code)
  if(!matches.length)return 'none'
  const users=new Set<string>(),products=new Set<string>(),ids=new Set<string>()
  for(const m of matches){if(m.status!=='active'||typeof m.id!=='string'||!/^apaf_[A-Za-z0-9]{1,80}$/.test(m.id)||typeof m.user.id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(m.user.id)||typeof m.product?.id!=='string'||!/^prod_[A-Za-z0-9]{1,80}$/.test(m.product.id)||ids.has(m.id)||products.has(m.product.id))return 'invalid_binding';ids.add(m.id);users.add(m.user.id);products.add(m.product.id)}
  if(users.size!==1)return 'invalid_binding'
  const n=expectedProducts.filter(p=>products.has(p)).length;return n===2?'both':n===1?'one':'none'
 }catch{return 'transport'}
}

type Env=Record<string,string|undefined>
type DiagnosticFailure=Extract<AffiliateDiagnostic,{ok:false}>
type CurrentRead={ok:true;value:unknown}|DiagnosticFailure
type Enrollment={id:string;userId:string;username:string;productId:string;status:'active'|'archived'}
type EnrollmentRead={ok:true;rows:Enrollment[]}|DiagnosticFailure
const currentVersion='2026-12-01'
const codeOK=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x)
const productOK=(x:unknown):x is string=>typeof x==='string'&&/^prod_[A-Za-z0-9]{1,80}$/.test(x)
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const readEnabled=(code:string,env:Env)=>env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'&&codeOK(code)&&!!env.WHOP_API_KEY
const fallbackPages=4,fallbackPageSize=50
// A submit/reverify may perform two independent provider proofs; cap each
// read chain so the server operation can still finish within its 60s limit.
function boundedTransport(transport:typeof fetch):typeof fetch{
 const deadline=AbortSignal.timeout(20_000)
 return (input,init)=>transport(input,{...init,signal:init?.signal?AbortSignal.any([deadline,init.signal]):deadline})
}
function nextCursor(x:Record<string,unknown>,cursors:Set<string>):string|null{
 const next=x.end_cursor
 if(typeof next!=='string'||!next||next.length>1024||/[\x00-\x1f\x7f]/.test(next)||cursors.has(next))return null
 cursors.add(next);return next
}
/** The provider's username index may omit a fresh enrollment. Reconcile a
 * bounded, complete account-scoped active list before reporting no match.
 * No unrelated records or arbitrary provider fields leave this function. */
async function legacyActiveByAccount(code:string,env:Env,transporte:typeof fetch):Promise<AffiliateDiagnostic>{
 const ids=new Set<string>(),cursors=new Set<string>(),matches:BoundAffiliate[]=[];let after:string|undefined
 for(let pg=0;pg<fallbackPages;pg++){
  const q=new URLSearchParams({account_id:WHOP_EXPECTED_BUSINESS,status:'active',first:String(fallbackPageSize)});if(after)q.set('after',after)
  const url='https://api.whop.com/api/v1/affiliates?'+q.toString()
  const response=await transporte(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,Accept:'application/json'}})
  if(!response.ok){void response.body?.cancel().catch(()=>{});return {ok:false,reason:'http',httpStatus:response.status}}
  let x:unknown;try{x=await leerAcotado(response)}catch{return {ok:false,reason:'invalid_response'}}
  if(!object(x)||!Array.isArray(x.data)||x.data.length>fallbackPageSize||!object(x.page_info)||typeof x.page_info.has_next_page!=='boolean')return {ok:false,reason:'invalid_response'}
  for(const row of x.data){
   if(!object(row)||!object(row.user)||typeof row.id!=='string'||!/^aff_[A-Za-z0-9]{1,80}$/.test(row.id)||!object(row.company)||row.company.id!==WHOP_EXPECTED_BUSINESS||row.status!=='active'||typeof row.user.id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(row.user.id)||row.user.username!==null&&typeof row.user.username!=='string')return {ok:false,reason:'invalid_response'}
   if(ids.has(row.id))return {ok:false,reason:'incomplete'};ids.add(row.id)
   if(row.user.username===code){const binding=exactAffiliateFromProvider({data:[row],page_info:{has_next_page:false}},code);if(!binding)return {ok:false,reason:'invalid_binding'};matches.push(binding)}
  }
  if(!x.page_info.has_next_page)return matches.length===1?{ok:true,binding:matches[0]}:{ok:false,reason:matches.length?'invalid_binding':'no_exact_match'}
  const next=nextCursor(x.page_info,cursors);if(!x.data.length||!next)return {ok:false,reason:'incomplete'};after=next
 }
 return {ok:false,reason:'incomplete'}
}
async function currentGET(path:string,env:Env,transporte:typeof fetch,query?:URLSearchParams):Promise<CurrentRead>{
 try{
  const url=new URL('https://api.whop.com/api/v1/'+path);if(query)url.search=query.toString()
  const r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':currentVersion,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {ok:false,reason:'http',httpStatus:r.status}}
  try{return {ok:true,value:await leerAcotado(r)}}catch{return {ok:false,reason:'invalid_response'}}
 }catch{return {ok:false,reason:'transport'}}
}
/** Account-scoped query includes archived enrollments so an explicit withdrawal cannot
 * be mistaken for an absent enrollment eligible through the open global program.
 * The provider query is a prefix search; only exact usernames are kept. */
async function enrollments(code:string,env:Env,transporte:typeof fetch,productId?:string):Promise<EnrollmentRead>{
 if(productId!==undefined&&!productOK(productId))return {ok:false,reason:'invalid_binding'}
 const rows:Enrollment[]=[],ids=new Set<string>(),cursors=new Set<string>();let after:string|undefined
 for(let page=0;page<(productId===undefined?10:fallbackPages);page++){
  const q=new URLSearchParams({account_id:WHOP_EXPECTED_BUSINESS,first:'50'});if(productId===undefined)q.set('query',code);else q.set('product_ids',productId);if(after)q.set('after',after)
  const r=await currentGET('product_affiliates',env,transporte,q);if(!r.ok)return r
  const x=r.value
  if(!object(x)||!Array.isArray(x.data)||x.data.length>50||!object(x.page_info)||typeof x.page_info.has_next_page!=='boolean')return {ok:false,reason:'invalid_response'}
  for(const raw of x.data){
   if(!object(raw)||!object(raw.user)||typeof raw.user.username!=='string'||!object(raw.product)||typeof raw.id!=='string'||!/^apaf_[A-Za-z0-9]{1,80}$/.test(raw.id)||typeof raw.user.id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(raw.user.id)||!productOK(raw.product.id)||!['active','archived'].includes(String(raw.status)))return {ok:false,reason:'invalid_response'}
   if(productId!==undefined&&raw.product.id!==productId)return {ok:false,reason:'invalid_binding'}
   if(ids.has(raw.id))return {ok:false,reason:'incomplete'};ids.add(raw.id)
   if(raw.user.username===code)rows.push({id:raw.id,userId:raw.user.id,username:raw.user.username,productId:raw.product.id,status:raw.status as Enrollment['status']})
  }
  if(new Set(rows.map(x=>x.userId)).size>1)return {ok:false,reason:'invalid_binding'}
  if(!x.page_info.has_next_page)return {ok:true,rows}
  const next=nextCursor(x.page_info,cursors)
  if(!x.data.length||!next)return {ok:false,reason:'incomplete'};after=next
 }
 return {ok:false,reason:'incomplete'}
}
/** Exact product fallback does not use the username search index and checks
 * all matching rows, including archived, before considering permission. */
async function completeProductEvidence(enrolled:EnrollmentRead,code:string,productId:string,env:Env,transporte:typeof fetch):Promise<EnrollmentRead>{
 if(!enrolled.ok||enrolled.rows.some(row=>row.productId===productId))return enrolled
 const exact=await enrollments(code,env,transporte,productId);if(!exact.ok)return exact
 const rows=[...enrolled.rows,...exact.rows]
 if(new Set(rows.map(row=>row.id)).size!==rows.length||new Set(rows.map(row=>row.userId)).size>1)return {ok:false,reason:'invalid_binding'}
 return {ok:true,rows}
}
function ownedProduct(value:unknown,id:string):value is Record<string,unknown>{return object(value)&&value.id===id&&object(value.account)&&value.account.id===WHOP_EXPECTED_BUSINESS}
export type ProductPermissionDiagnostic={ok:boolean;reason:string}
type ReadStage='source'|'enrollment'|'product'|'program'
// Fixed stage/reason vocabulary only. Do not expose provider response bodies,
// IDs, usernames, keys or arbitrary exception messages through diagnostics.
function readFailure(stage:ReadStage,failure:DiagnosticFailure):string{
 if(failure.reason==='http')return stage+(failure.httpStatus===401||failure.httpStatus===403?'_http_denied':failure.httpStatus===429?'_http_rate_limited':typeof failure.httpStatus==='number'&&failure.httpStatus>=500?'_http_unavailable':'_http')
 if(failure.reason==='identity')return 'identity'
 if(failure.reason==='disabled')return 'disabled'
 if(failure.reason==='transport')return stage+'_transport'
 if(failure.reason==='incomplete')return stage+'_incomplete'
 if(failure.reason==='invalid_response')return stage+'_invalid_response'
 if(failure.reason==='no_exact_match')return stage+'_missing'
 return stage==='enrollment'?'enrollment_identity':stage+'_invalid_binding'
}
type Inspection={diagnostic:AffiliateDiagnostic;rows?:Enrollment[];permissionFailure?:string;fallbackUsed?:boolean}
async function inspectBinding(code:string,sourceProductId:string|undefined,env:Env,transporte:typeof fetch):Promise<Inspection>{
 if(!readEnabled(code,env))return {diagnostic:{ok:false,reason:'disabled'}}
 if(sourceProductId!==undefined&&!productOK(sourceProductId))return {diagnostic:{ok:false,reason:'invalid_binding'}}
 try{
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return {diagnostic:{ok:false,reason:'identity'}}
  // A new linkless OAuth request has no source product. An exact approved
  // account-wide affiliate is independent evidence and should win over the
  // arbitrary first product enrollment. For an explicit source (including
  // stored apaf_ proofs) preserve the original source-specific validation.
  const preferredLegacy=sourceProductId===undefined?await diagnosticarAfiliacionWhop(code,env,transporte):null
  if(preferredLegacy?.ok)return {diagnostic:preferredLegacy}
  const [searched,source]=await Promise.all([enrollments(code,env,transporte),sourceProductId?currentGET('products/'+sourceProductId,env,transporte):Promise.resolve(null)])
  if(source&&(!source.ok||!ownedProduct(source.value,sourceProductId!)))return {diagnostic:source.ok?{ok:false,reason:'invalid_binding'}:source,permissionFailure:source.ok?'source_ownership':readFailure('source',source)}
  const fallbackUsed=!!sourceProductId&&searched.ok&&!searched.rows.some(row=>row.productId===sourceProductId)
  const enrolled=sourceProductId&&fallbackUsed?await completeProductEvidence(searched,code,sourceProductId,env,transporte):searched
  // An incomplete source-specific scan cannot prove absence of withdrawal.
  if(searched.ok&&!enrolled.ok)return {diagnostic:enrolled,permissionFailure:readFailure('enrollment',enrolled)}
  if(enrolled.ok){
   const candidates=enrolled.rows.filter(x=>sourceProductId===undefined||x.productId===sourceProductId)
   if(sourceProductId!==undefined&&candidates.some(x=>x.status==='archived'))return {diagnostic:{ok:false,reason:'invalid_binding'},rows:enrolled.rows,permissionFailure:'source_archived'}
   const active=candidates.filter(x=>x.status==='active').sort((a,b)=>a.productId.localeCompare(b.productId))
   const chosen=active[0]
   if(chosen){
    if(active.some(x=>x.userId!==chosen.userId)||active.filter(x=>x.productId===chosen.productId).length!==1)return {diagnostic:{ok:false,reason:'invalid_binding'},rows:enrolled.rows}
    if(!source){const p=await currentGET('products/'+chosen.productId,env,transporte);if(!p.ok||!ownedProduct(p.value,chosen.productId))return {diagnostic:p.ok?{ok:false,reason:'invalid_binding'}:p,rows:enrolled.rows,permissionFailure:p.ok?'source_ownership':readFailure('source',p)}}
    return {diagnostic:{ok:true,binding:{sellerId:WHOP_EXPECTED_BUSINESS,affiliateId:chosen.id,userId:chosen.userId,code,proofKind:'product_affiliate',proofProductId:chosen.productId}},rows:enrolled.rows,fallbackUsed}
   }
  }
  // Existing account-wide affiliates remain valid evidence. Do not manufacture one
  // from an apaf_ record, or change its commission/approval in the provider.
  const legacy=preferredLegacy??await diagnosticarAfiliacionWhop(code,env,transporte)
  return {diagnostic:legacy.ok||enrolled.ok?legacy:enrolled,rows:enrolled.ok?enrolled.rows:undefined,permissionFailure:legacy.ok?undefined:!enrolled.ok?readFailure('enrollment',enrolled):readFailure('source',legacy)}
 }catch{return {diagnostic:{ok:false,reason:'transport'}}}
}
export async function diagnosticarVinculacionWhop(code:string,sourceProductId?:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<AffiliateDiagnostic>{
 return (await inspectBinding(code,sourceProductId,env,boundedTransport(transporte))).diagnostic
}
function sameBinding(a:BoundAffiliate,b:BoundAffiliate){return a.sellerId===b.sellerId&&a.userId===b.userId&&a.code===b.code&&a.affiliateId===b.affiliateId&&a.proofKind===b.proofKind&&a.proofProductId===b.proofProductId}
async function inspectStored(binding:BoundAffiliate,env:Env,transporte:typeof fetch):Promise<Inspection>{
 if(!esVinculacionWhop(binding))return {diagnostic:{ok:false,reason:'invalid_binding'}}
 // Legacy must keep its exact original proof; discovering a product enrollment
 // does not silently rewrite a previously reviewed account-wide association.
 if(binding.proofKind!=='product_affiliate'){
  let fallbackUsed=false;const diagnostic=await inspectLegacyAffiliate(binding.code,env,transporte,()=>{fallbackUsed=true})
  return {diagnostic,fallbackUsed}
 }
 return inspectBinding(binding.code,binding.proofProductId,env,transporte)
}
export async function verificarVinculacionWhop(binding:BoundAffiliate,env:Env=process.env,transporte:typeof fetch=fetch):Promise<BoundAffiliate|null>{
 const r=await inspectStored(binding,env,boundedTransport(transporte));return r.diagnostic.ok&&sameBinding(r.diagnostic.binding,binding)?r.diagnostic.binding:null
}
/** A current product enrollment alone does not grant access to the merchant's
 * application-only program. A later, exact account-level approval may expand
 * its reach without replacing the stored source proof or changing attribution.
 * The caller has already verified the stored/pending binding itself. */
export async function diagnosticarAlcanceCatalogoWhop(binding:BoundAffiliate,env:Env=process.env,transporte:typeof fetch=fetch):Promise<ProductPermissionDiagnostic>{
 if(!esVinculacionWhop(binding))return {ok:false,reason:'binding_invalid'}
 if(!readEnabled(binding.code,env))return {ok:false,reason:'disabled'}
 if(binding.proofKind!=='product_affiliate')return {ok:true,reason:'account_affiliate_active'}
 transporte=boundedTransport(transporte)
 try{
  const program=await currentGET('accounts/'+WHOP_EXPECTED_BUSINESS+'/affiliate_program',env,transporte)
  if(!program.ok)return {ok:false,reason:readFailure('program',program)}
  if(!object(program.value)||typeof program.value.application_required!=='boolean')return {ok:false,reason:'program_invalid_response'}
  if(!program.value.application_required)return {ok:true,reason:'global_open'}
  const general=await diagnosticarAfiliacionWhop(binding.code,env,transporte)
  if(!general.ok)return {ok:false,reason:general.reason==='no_exact_match'?'application_required':readFailure('program',general)}
  if(general.binding.sellerId!==binding.sellerId||general.binding.userId!==binding.userId||general.binding.code!==binding.code)return {ok:false,reason:'account_identity'}
  return {ok:true,reason:'account_affiliate_active'}
 }catch{return {ok:false,reason:'program_transport'}}
}
/** Checks the actual target, not an inferred all-products permission from the
 * source enrollment. An archived target always wins over an open global offer. */
export async function diagnosticarPermisoProductoWhop(binding:BoundAffiliate,productId:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<ProductPermissionDiagnostic>{
 if(!productOK(productId))return {ok:false,reason:'product_invalid'}
 if(!esVinculacionWhop(binding))return {ok:false,reason:'binding_invalid'}
 if(!readEnabled(binding.code,env))return {ok:false,reason:'disabled'}
 transporte=boundedTransport(transporte)
 try{
  const checked=await inspectStored(binding,env,transporte)
  if(!checked.diagnostic.ok)return {ok:false,reason:checked.permissionFailure??readFailure('source',checked.diagnostic)}
  if(!sameBinding(checked.diagnostic.binding,binding))return {ok:false,reason:'source_changed'}
  const [p,searched]=await Promise.all([currentGET('products/'+productId,env,transporte),checked.rows?Promise.resolve({ok:true as const,rows:checked.rows}):enrollments(binding.code,env,transporte)])
  if(!p.ok)return {ok:false,reason:readFailure('product',p)}
  if(!ownedProduct(p.value,productId))return {ok:false,reason:'product_ownership'}
  // A product-specific source can now gain separate account-level permission.
  // Independently check a missing target even when the username index returned
  // its source, so an omitted archived target cannot escape that boundary.
  // Existing exact legacy lookups keep their original path.
  const enrolled=checked.fallbackUsed||binding.proofKind==='product_affiliate'?await completeProductEvidence(searched,binding.code,productId,env,transporte):searched
  if(!enrolled.ok)return {ok:false,reason:readFailure('enrollment',enrolled)}
  const matching=enrolled.rows.filter(x=>x.productId===productId)
  if(matching.some(x=>x.userId!==binding.userId))return {ok:false,reason:'target_identity'}
  if(matching.some(x=>x.status!=='active'))return {ok:false,reason:'target_archived'}
  if(matching.length>1)return {ok:false,reason:'target_duplicate'}
  if(matching.length===1)return {ok:true,reason:'enrollment_active'}
  const rate=p.value.global_affiliate_percentage
  if(p.value.global_affiliate_status!=='enabled')return {ok:false,reason:'global_disabled'}
  if(typeof rate!=='number'||!Number.isFinite(rate)||rate<=0||rate>100)return {ok:false,reason:'global_rate'}
  // An exact active account affiliate has already passed the account's application.
  // application_required governs joining; it does not revoke an approved affiliate.
  // Product withdrawals and the current target offer were checked above.
  return await diagnosticarAlcanceCatalogoWhop(binding,env,transporte)
 }catch{return {ok:false,reason:'transport'}}
}
export async function verificarPermisoProductoWhop(binding:BoundAffiliate,productId:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<boolean>{
 return (await diagnosticarPermisoProductoWhop(binding,productId,env,transporte)).ok
}
