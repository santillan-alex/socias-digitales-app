import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {autorizarAdmin} from './admin-auth'
import {idReto,versionReto} from './reto-catalogo'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {leerMiMuestra,leerMuestraPersonalPublica,muestraPersonalHabilitada} from './catalogo-personal-server'
import {aliasCatalogoPersonal} from './catalogo-personal'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {WHOP_MIRROR_KEY,mirrorSnapshot} from './whop-public-catalog'
import {parseSingleCodeInput,parseSingleReference,validateReferenceInSnapshot,singleCodeDto,singleCodeReviewInput,esVinculacionWhop,type SingleCodeRecord} from './whop-single-affiliate'
import {verificarVinculacionWhop,diagnosticarVinculacionWhop,diagnosticarAlcanceCatalogoWhop} from './whop-single-affiliate-provider'
import {internalPilotForOwner,validateInternalPilotReference} from './whop-single-affiliate-internal'
import {soyMiembroRetoDiciembreAprobado,soyInscriptaRetoDiciembreValida} from './reto-affiliate-gate-server'
import {leerMiIdentidadWhopVerificada} from './whop-oauth-server'
import {leerEstadosAprobacionWhopRetoAdmin,usaRevisionMerchantReto} from './whop-reto-merchant-admin-server'
const schema=()=>process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY==='true'
export const singleCodeEnabled=()=>schema()&&muestraPersonalHabilitada()&&process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED==='true'
export function singleCodePilotOwner(env:Record<string,string|undefined>=process.env):string|null{const id=env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID;return env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED==='true'&&idReto(id)&&(!esCuentaPrueba(id)||permitePilotoComercialPrueba(id,env))?id:null}
export function singleCodeGeneralEnabled(){return singleCodeEnabled()&&process.env.SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT==='true'&&process.env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'}
export function singleCodeOwnerEnabled(id:string){return singleCodeEnabled()&&idReto(id)&&(!esCuentaPrueba(id)||permitePilotoComercialPrueba(id))&&(singleCodeGeneralEnabled()||singleCodePilotOwner()===id)}
type DB=ReturnType<typeof createAdminClient>
const table='whop_single_affiliate_connections',fields='owner_id,seller_id,code,reference,affiliate_id,whop_user_id,proof_kind,proof_product_id,showcase_revision,consent_version,state,revision'
// Reading or withdrawing an existing connection remains possible after rollout or
// QA authorization is disabled; only new commercial approval uses the extra gate.
async function own(){const db=await createClient(),r=await db.auth.getUser(),u=r.data.user;if(r.error||!u||u.is_anonymous||!idReto(u.id))return null;const m=await leerMiMuestra();return {id:u.id,eligible:!!((!esCuentaPrueba(u.id)||permitePilotoComercialPrueba(u.id))&&u.email&&u.email_confirmed_at&&m.elegible&&m.muestra?.publica),muestra:m.muestra}}
async function snapshot(db:DB){const r=await db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle();if(r.error)throw Error();const s=mirrorSnapshot(r.data);return s?.publico.estado==='lista'?r.data:null}
async function record(db:DB,id:string){const r=await db.from(table).select(fields).eq('owner_id',id).maybeSingle();if(r.error)throw Error();if(!r.data)return null;const d=singleCodeDto(r.data,id);if(!d)throw Error();return d}
async function admin(){const a=await autorizarAdmin();if(a.error||a.user.is_anonymous||!a.user.email_confirmed_at)return null;const r=await a.supabase.from('perfiles').select('id,estado').eq('id',a.user.id).maybeSingle();return !r.error&&r.data?.id===a.user.id&&r.data.estado==='activa'?a.user.id:null}
async function ownerAlias(db:DB,id:string){const r=await db.from('catalogo_personal_aliases').select('owner_id,slug,muestra_publica,revision_muestra,version_consentimiento_muestra').eq('owner_id',id).maybeSingle();if(r.error)throw Error();const a=r.data;return a?.owner_id===id&&aliasCatalogoPersonal(a.slug)&&a.muestra_publica===true&&a.version_consentimiento_muestra===3?{alias:a.slug,revision:a.revision_muestra}:null}
async function fuenteReferencia(db:DB,id:string,reference:string,code:string):Promise<{productId?:string}|null>{
 if(reference===code)return {}
 const pilot=internalPilotForOwner(id,code),asset=pilot?.find(p=>p.url===reference)
 if(asset&&validateInternalPilotReference(reference))return {productId:asset.productId}
 const verified=validateReferenceInSnapshot(reference,await snapshot(db))
 return verified?{productId:verified.proof.productId}:null
}
/** Operator-attested exact native test references; does not approve or publish an affiliation. */
function manualNativePilot(r:SingleCodeRecord|null,id:string,showcaseRevision:number){
 if(process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_ENABLED!=='true'||r?.state!=='pendiente'||r.ownerId!==id||r.showcaseRevision!==showcaseRevision||!r.reference||r.binding||String(r.revision)!==process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION)return null
 return internalPilotForOwner(id,r.reference.code)
}
export async function leerMiPilotoWhop(){
 if(!singleCodeEnabled())return null
 try{const a=await own();if(!a?.eligible||!a.muestra?.publica||!singleCodeOwnerEnabled(a.id))return null;const r=await record(createAdminClient(),a.id);const manual=manualNativePilot(r,a.id,a.muestra.revision);if(manual){const [again,ownerAgain]=await Promise.all([record(createAdminClient(),a.id),own()]);return ownerAgain?.id===a.id&&ownerAgain.eligible&&ownerAgain.muestra?.revision===a.muestra.revision&&JSON.stringify(manualNativePilot(again,a.id,a.muestra.revision))===JSON.stringify(manual)?manual:null}if(r?.state!=='revisada'||!r.reference||!r.binding||r.showcaseRevision!==a.muestra.revision)return null
 const binding=await verificarVinculacionWhop(r.binding);if(!binding||JSON.stringify(binding)!==JSON.stringify(r.binding))return null
 const assets=internalPilotForOwner(a.id,r.reference.code);if(!assets)return null
 const [again,ownerAgain]=await Promise.all([record(createAdminClient(),a.id),own()]);return ownerAgain?.id===a.id&&ownerAgain.eligible&&ownerAgain.muestra?.revision===r.showcaseRevision&&again?.revision===r.revision&&again.state==='revisada'?assets:null
 }catch{return null}
}
const result=(status:number,record?:SingleCodeRecord|null,diagnostic?:string)=>({status,record,diagnostic})
/** This explicit mutation completes an existing inscription only after fresh
 * ownership, merchant binding, source and consent checks. Reads never grant. */
async function activarInscripcionVerificada(a:NonNullable<Awaited<ReturnType<typeof own>>>,connection:SingleCodeRecord){
 const fail=(status:number,diagnostic:string)=>result(status,connection,diagnostic)
 const clientId=process.env.WHOP_OAUTH_CLIENT_ID
 if(process.env.SOCIAS_WHOP_OAUTH_ENABLED!=='true'||!/^app_[A-Za-z0-9]{1,80}$/.test(clientId??'')||connection.state!=='revisada'||!connection.binding||!connection.reference||!await soyInscriptaRetoDiciembreValida(a.id))return fail(403,'reto_not_eligible')
 const identity=await leerMiIdentidadWhopVerificada()
 if(identity?.ownerId!==a.id||identity.userId!==connection.binding.userId)return fail(409,'whop_identity_required')
 const db=createAdminClient(),source=await fuenteReferencia(db,a.id,connection.reference.reference,connection.reference.code)
 if(!source||connection.binding.proofKind==='product_affiliate'&&source.productId!==undefined&&source.productId!==connection.binding.proofProductId)return fail(409,'reference_stale')
 const proof=await verificarVinculacionWhop(connection.binding)
 if(!proof||JSON.stringify(proof)!==JSON.stringify(connection.binding))return fail(409,'whop_affiliation_unverified')
 const [current,actor,inscribed,identityAfter,sourceAfter]=await Promise.all([record(db,a.id),own(),soyInscriptaRetoDiciembreValida(a.id),leerMiIdentidadWhopVerificada(),fuenteReferencia(db,a.id,connection.reference.reference,connection.reference.code)])
 if(JSON.stringify(current)!==JSON.stringify(connection)||actor?.id!==a.id||!actor.eligible||!actor.muestra?.publica||actor.muestra.revision!==connection.showcaseRevision||actor.muestra.alias!==a.muestra?.alias||!inscribed||!singleCodeOwnerEnabled(a.id)||!sourceAfter||sourceAfter.productId!==source.productId)return fail(409,'stale')
 if(identityAfter?.ownerId!==a.id||identityAfter.userId!==identity.userId||process.env.WHOP_OAUTH_CLIENT_ID!==clientId||process.env.SOCIAS_WHOP_OAUTH_ENABLED!=='true')return fail(409,'whop_identity_required')
 const granted=await db.rpc('activar_reto_diciembre_con_whop_verificado',{p_owner:a.id,p_connection_revision:connection.revision,p_whop_user_id:identity.userId,p_client_id:clientId,p_issuer:'https://api.whop.com'})
 if(granted.error||granted.data!=='aprobada'||!await soyMiembroRetoDiciembreAprobado(a.id))return fail(granted.error?503:409,'reto_activation_unconfirmed')
 const final=await record(db,a.id)
 if(JSON.stringify(final)!==JSON.stringify(connection))return fail(409,'stale')
 return result(200,final,'connection_verified')
}
/** Automatic Reto review requires control of both accounts. A public referral
 * code proves provider affiliation, never ownership of the student's account. */
async function autoVerificarCodigoReto(a:NonNullable<Awaited<ReturnType<typeof own>>>,pending:SingleCodeRecord){
 const db=createAdminClient()
 const pendingResult=async(diagnostic:string)=>{
  const current=await record(db,a.id)
  return JSON.stringify(current)===JSON.stringify(pending)?result(200,current,diagnostic):result(409,undefined,'stale')
 }
 if(!singleCodeOwnerEnabled(a.id)||!a.eligible||!a.muestra?.publica||pending.ownerId!==a.id||pending.state!=='pendiente'||!pending.reference||pending.showcaseRevision!==a.muestra.revision||pending.revision>=999999998||!await soyInscriptaRetoDiciembreValida(a.id))return pendingResult('reto_not_eligible')
 const identity=await leerMiIdentidadWhopVerificada()
 if(identity?.ownerId!==a.id||!/^user_[A-Za-z0-9]{1,80}$/.test(identity.userId))return pendingResult('whop_identity_required')
 const source=await fuenteReferencia(db,a.id,pending.reference.reference,pending.reference.code)
 if(!source)return pendingResult('reference_stale')
 const proof=await diagnosticarVinculacionWhop(pending.reference.code,source.productId)
 if(!proof.ok)return pendingResult(proof.reason==='http'?'whop_http_'+proof.httpStatus:'whop_'+proof.reason)
 const binding=proof.binding
 if(!esVinculacionWhop(binding)||binding.code!==pending.reference.code||binding.userId!==identity.userId||binding.proofKind==='product_affiliate'&&source.productId!==undefined&&binding.proofProductId!==source.productId)return pendingResult('whop_identity_mismatch')
 // Preserve the exact request and pending revision when Whop approved only a
 // product under a closed merchant program. Full-catalog onboarding is not
 // complete until the independent general permission is verified. Existing
 // approved owners remain intact; designated QA pilots retain their scope.
 if(binding.proofKind==='product_affiliate'&&!(esCuentaPrueba(a.id)&&permitePilotoComercialPrueba(a.id))){
  const alcance=await diagnosticarAlcanceCatalogoWhop(binding)
  if(!alcance.ok)return pendingResult(alcance.reason==='application_required'?'whop_catalog_approval_required':alcance.reason==='account_identity'?'whop_identity_mismatch':'whop_verification_unavailable')
 }
 const [current,actor,approved,identityAfter,sourceAfter]=await Promise.all([record(db,a.id),own(),soyInscriptaRetoDiciembreValida(a.id),leerMiIdentidadWhopVerificada(),fuenteReferencia(db,a.id,pending.reference.reference,pending.reference.code)])
 if(JSON.stringify(current)!==JSON.stringify(pending))return result(409,undefined,'stale')
 if(actor?.id!==a.id||!actor.eligible||!actor.muestra?.publica||actor.muestra.revision!==pending.showcaseRevision||actor.muestra.alias!==a.muestra.alias||!approved||!singleCodeOwnerEnabled(a.id))return pendingResult('reto_not_eligible')
 if(identityAfter?.ownerId!==a.id||identityAfter.userId!==identity.userId)return pendingResult('whop_identity_required')
 if(!sourceAfter||sourceAfter.productId!==source.productId)return pendingResult('reference_stale')
 const r=await db.from(table).update({state:'revisada',affiliate_id:binding.affiliateId,whop_user_id:binding.userId,proof_kind:binding.proofKind??'legacy_affiliate',proof_product_id:binding.proofProductId??null,revision:pending.revision+1,reviewed_at:new Date().toISOString(),reviewed_by:null}).eq('owner_id',a.id).eq('state','pendiente').eq('revision',pending.revision)
 if(r.error)return pendingResult(r.error.code==='23505'?'whop_account_in_use':'whop_verification_unavailable')
 const saved=await record(db,a.id)
 return saved?.revision===pending.revision+1&&saved.state==='revisada'&&JSON.stringify(saved.reference)===JSON.stringify(pending.reference)&&JSON.stringify(saved.binding)===JSON.stringify(binding)?await activarInscripcionVerificada(a,saved):result(409,undefined,'readback')
}
/** The OAuth callback can finish the authenticated student's already consented
 * request. It cannot select an owner, code, cohort or provider identity. */
export async function revalidarMiConexionWhopReto(){
 if(!schema())return result(403)
 try{
  const a=await own()
  if(!a)return result(401)
  if(!singleCodeOwnerEnabled(a.id)||!a.eligible||!a.muestra?.publica||!await soyInscriptaRetoDiciembreValida(a.id))return result(403,undefined,'reto_not_eligible')
  const current=await record(createAdminClient(),a.id)
  if(!current)return result(404,undefined,'not_found')
  if(current.state==='revisada')return await activarInscripcionVerificada(a,current)
  if(current.state!=='pendiente')return result(409,undefined,'stale')
  return await autoVerificarCodigoReto(a,current)
 }catch{return result(503,undefined,'whop_verification_unavailable')}
}
// Renewed showcase consent requires a separate explicit owner action. Never
// perform this from OAuth callback, ordinary GET/check or admin approval.
function reconsentInput(raw:unknown):{expected:number;showcaseRevision:number}|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>
 return Object.keys(x).sort().join(',')==='confirmed,expected,showcaseRevision'&&x.confirmed===true&&versionReto(x.expected)&&versionReto(x.showcaseRevision)&&x.expected<999999999?{expected:x.expected,showcaseRevision:x.showcaseRevision}:null
}
async function ownLiveSession(id:string):Promise<string|null>{
 const c=await createClient(),a=await c.auth.getUser(),u=a.data.user
 if(a.error||u?.id!==id||u.is_anonymous||!u.email||!u.email_confirmed_at)return null
 const v=await c.auth.getClaims(),claims=v.data?.claims
 return !v.error&&claims?.sub===id&&idReto(claims.session_id)?claims.session_id:null
}
/** A fresh read proves the exact historical general affiliate (same provider
 * identity/code/affiliate/reference). Only the two local revision columns
 * change, with an append-only owner-consent audit and exact live session CAS.
 * Product-only legacy bindings are deliberately left untouched. */
export async function revalidarConsentimientoMiWhopReto(raw:unknown){
 const input=reconsentInput(raw);if(!input)return result(400,undefined,'invalid_request')
 if(!schema())return result(403)
 try{
  const a=await own();if(!a)return result(401)
  if(!a.eligible||!a.muestra?.publica||a.muestra.revision!==input.showcaseRevision||!aliasCatalogoPersonal(a.muestra.alias)||!singleCodeOwnerEnabled(a.id)||!await soyMiembroRetoDiciembreAprobado(a.id))return result(409,undefined,'showcase_stale')
  const session=await ownLiveSession(a.id);if(!session)return result(401)
  const clientId=process.env.WHOP_OAUTH_CLIENT_ID
  if(process.env.SOCIAS_WHOP_OAUTH_ENABLED!=='true'||!/^app_[A-Za-z0-9]{1,80}$/.test(clientId??''))return result(403,undefined,'whop_identity_required')
  const db=createAdminClient(),current=await record(db,a.id)
  if(!current||current.state!=='revisada'||current.revision!==input.expected||current.showcaseRevision>=input.showcaseRevision||!current.reference||!current.binding)return result(409,undefined,'stale')
  if(current.binding.proofKind!==undefined)return result(409,current,'product_binding_requires_review')
  const identity=await leerMiIdentidadWhopVerificada()
  if(identity?.ownerId!==a.id||identity.userId!==current.binding.userId)return result(409,current,'whop_identity_required')
  const source=await fuenteReferencia(db,a.id,current.reference.reference,current.reference.code)
  if(!source)return result(409,current,'reference_stale')
  const proof=await verificarVinculacionWhop(current.binding)
  if(!proof||JSON.stringify(proof)!==JSON.stringify(current.binding))return result(409,current,'whop_affiliation_unverified')
  const [again,actor,member,identityAfter,sourceAfter,sessionAfter]=await Promise.all([record(db,a.id),own(),soyMiembroRetoDiciembreAprobado(a.id),leerMiIdentidadWhopVerificada(),fuenteReferencia(db,a.id,current.reference.reference,current.reference.code),ownLiveSession(a.id)])
  if(JSON.stringify(again)!==JSON.stringify(current)||actor?.id!==a.id||!actor.eligible||!actor.muestra?.publica||actor.muestra.alias!==a.muestra.alias||actor.muestra.revision!==input.showcaseRevision||!member||sessionAfter!==session||!sourceAfter||sourceAfter.productId!==source.productId||!singleCodeOwnerEnabled(a.id))return result(409,undefined,'stale')
  if(identityAfter?.ownerId!==a.id||identityAfter.userId!==identity.userId||process.env.WHOP_OAUTH_CLIENT_ID!==clientId||process.env.SOCIAS_WHOP_OAUTH_ENABLED!=='true')return result(409,current,'whop_identity_required')
  const r=await db.rpc('revalidar_reto_whop_showcase_propio',{p_actor:a.id,p_session:session,p_expected:input.expected,p_old_showcase:current.showcaseRevision,p_new_showcase:input.showcaseRevision,p_alias:a.muestra.alias,p_client_id:clientId,p_user:proof.userId,p_code:proof.code,p_affiliate:proof.affiliateId,p_reference:current.reference.reference,p_confirmed:true})
  if(r.error||!r.data||typeof r.data!=='object'||Array.isArray(r.data))return result(503,undefined,'whop_verification_unavailable')
  if(r.data.status!=='ok')return result(r.data.status==='denied'?403:r.data.status==='invalid'?400:409,undefined,r.data.status==='blocked'?'whop_affiliation_unverified':'stale')
  if(Object.keys(r.data).sort().join(',')!=='revision,showcase_revision,status'||r.data.revision!==current.revision+1||r.data.showcase_revision!==input.showcaseRevision)return result(503,undefined,'readback')
  const [saved,ownerAfter,finalSession,finalIdentity,stillMember]=await Promise.all([record(db,a.id),own(),ownLiveSession(a.id),leerMiIdentidadWhopVerificada(),soyMiembroRetoDiciembreAprobado(a.id)])
  const exact={...current,revision:current.revision+1,showcaseRevision:input.showcaseRevision}
  return JSON.stringify(saved)===JSON.stringify(exact)&&ownerAfter?.id===a.id&&ownerAfter.eligible&&ownerAfter.muestra?.publica&&ownerAfter.muestra.revision===input.showcaseRevision&&ownerAfter.muestra.alias===a.muestra.alias&&finalSession===session&&finalIdentity?.ownerId===a.id&&finalIdentity.userId===identity.userId&&stillMember?result(200,saved,'connection_verified'):result(409,undefined,'stale')
 }catch{return result(503,undefined,'whop_verification_unavailable')}
}
export async function leerMiCodigoWhop(){if(!schema())return {status:200,enabled:false,eligible:false,record:null,products:[],pilotAvailable:false};try{const a=await own();if(!a)return {status:401,enabled:false,eligible:false,record:null,products:[],pilotAvailable:false};const db=createAdminClient(),r=await record(db,a.id),enabled=singleCodeOwnerEnabled(a.id);return {status:200,enabled,eligible:a.eligible,record:r,products:[],pilotAvailable:!!(enabled&&a.eligible&&a.muestra&&(manualNativePilot(r,a.id,a.muestra.revision)||r?.state==='revisada'&&r.binding&&r.showcaseRevision===a.muestra.revision&&internalPilotForOwner(a.id,r.binding.code)))}}catch{return {status:503,enabled:false,eligible:false,record:null,products:[],pilotAvailable:false}}}
export async function guardarMiCodigoWhop(raw:unknown){
 const e=parseSingleCodeInput(raw);if(!e)return result(400);if(!schema())return result(403)
 try{const a=await own();if(!a)return result(401);if(e.action==='submit'&&(!singleCodeOwnerEnabled(a.id)||!a.eligible||!a.muestra?.publica))return result(403)
 const db=createAdminClient(),actual=await record(db,a.id);if((actual?.revision??null)!==e.expected||actual&&actual.revision>=999999998)return result(409)
 if(e.action==='withdraw'&&!actual)return result(404);if(e.action==='withdraw'&&actual?.state==='retirada')return result(200,actual)
 const ref=e.action==='submit'?parseSingleReference(e.reference):null;if(e.action==='submit'&&(!ref||!await fuenteReferencia(db,a.id,ref.reference,ref.code)))return result(422)
 const n={code:ref?.code??null,reference:ref?.reference??null,affiliate_id:null,whop_user_id:null,proof_kind:null,proof_product_id:null,showcase_revision:e.action==='submit'?a.muestra!.revision:actual!.showcaseRevision,state:e.action==='submit'?'pendiente':'retirada',revision:(actual?.revision??0)+1,submitted_at:new Date().toISOString(),reviewed_at:null,reviewed_by:null}
 const r=actual?await db.from(table).update(n).eq('owner_id',a.id).eq('revision',actual.revision):await db.from(table).insert({...n,owner_id:a.id,seller_id:WHOP_EXPECTED_BUSINESS,consent_version:2})
 if(r.error)return result(r.error.code==='23505'?409:503);const saved=await record(db,a.id)
 if(saved?.revision!==n.revision||saved.state!==n.state||JSON.stringify(saved.reference)!==JSON.stringify(ref)||saved.binding!==null)return result(409)
 return e.action==='submit'&&await soyInscriptaRetoDiciembreValida(a.id)?await autoVerificarCodigoReto(a,saved):result(200,saved)
 }catch{return result(503)}
}
// Only called after admin() and queue filtering. Names enrich the already
// authorized rows; they never determine eligibility or change an approval.
async function conNombresDeAlumnas<T extends {ownerId:string}>(db:DB,rows:T[]):Promise<Array<T&{nombre:string|null}>>{
 const ids=[...new Set(rows.map(row=>row.ownerId))],names=new Map<string,string>()
 for(let i=0;i<ids.length;i+=100){
  const part=ids.slice(i,i+100)
  try{
   const r=await db.from('perfiles').select('id,nombre').in('id',part)
   if(r.error||!Array.isArray(r.data))continue
   for(const p of r.data)if(part.includes(p.id)&&typeof p.nombre==='string'&&p.nombre.trim())names.set(p.id,p.nombre.trim().slice(0,120))
  }catch{/* An unavailable name cannot hide a valid request. */}
 }
 return rows.map(row=>({...row,nombre:names.get(row.ownerId)??null}))
}
export async function leerCodigosWhopAdmin(){
 const owner=singleCodePilotOwner(),general=singleCodeGeneralEnabled()
 if(!singleCodeEnabled()||(!general&&!owner))return {status:403,rows:[]}
 try{
  if(!await admin())return {status:403,rows:[]}
  const db=createAdminClient(),q=db.from(table).select(fields).eq('state','pendiente')
  const r=await (general?q:q.eq('owner_id',owner!)).order('submitted_at').limit(101)
  if(r.error||!Array.isArray(r.data))return {status:503,rows:[]}
  // The list may contain an excluded registration QA or a disabled owner.
  // Omit their row, rather than failing the entire valid administrative queue.
  const pendingCandidates=r.data.slice(0,100).filter(x=>(general||x.owner_id===owner)&&singleCodeOwnerEnabled(x.owner_id))
  const pending=await Promise.all(pendingCandidates.map(async x=>{const d=singleCodeDto(x,x.owner_id);if(!d||d.state!=='pendiente')throw Error();return {...d,alias:(await ownerAlias(db,d.ownerId))?.alias??null}}))
  const states=await leerEstadosAprobacionWhopRetoAdmin(db,pending)
  const rows=pending.map(row=>({...row,merchantApproval:states.get(row.ownerId)??'unavailable'}))
  // Only list reviewed product proofs when the merchant-context RPC confirms
  // the exact original consent, current identity and availability of one claim.
  // Legacy verified, prior attempts and product-only QA are never actionable.
  if(!general)return {status:200,rows:await conNombresDeAlumnas(db,rows),limited:r.data.length>100}
  const other=await db.from(table).select(fields).eq('state','revisada').eq('proof_kind','product_affiliate').order('submitted_at').limit(101)
  if(other.error||!Array.isArray(other.data))return {status:200,rows:await conNombresDeAlumnas(db,rows),limited:true}
  const candidates=other.data.slice(0,100).flatMap(x=>{
   const d=singleCodeDto(x,x.owner_id)
   return d?.state==='revisada'&&d.binding?.proofKind==='product_affiliate'&&!esCuentaPrueba(d.ownerId)&&singleCodeOwnerEnabled(d.ownerId)?[d]:[]
  })
  const upgradeStates=await leerEstadosAprobacionWhopRetoAdmin(db,candidates)
  const upgrades=await Promise.all(candidates.filter(d=>['ready','proof_pending','read_retry_ready'].includes(upgradeStates.get(d.ownerId)??'')).map(async d=>{
   const a=await ownerAlias(db,d.ownerId),merchantApproval=upgradeStates.get(d.ownerId)
   return a&&a.revision===d.showcaseRevision&&(merchantApproval==='ready'||merchantApproval==='proof_pending'||merchantApproval==='read_retry_ready')?{...d,alias:a.alias,merchantApproval}:null
  }))
  return {status:200,rows:await conNombresDeAlumnas(db,[...rows,...upgrades.filter(row=>row!==null)]),limited:r.data.length>100||other.data.length>100}
 }catch{return {status:503,rows:[]}}
}
export async function revisarCodigoWhop(raw:unknown){const e=singleCodeReviewInput(raw);if(!e)return result(400);if(!singleCodeOwnerEnabled(e.ownerId))return result(403);try{const actor=await admin();if(!actor)return result(403);const db=createAdminClient(),actual=await record(db,e.ownerId);if(!actual)return result(404,undefined,'not_found');if(actual.state!=='pendiente'||!actual.reference||actual.revision!==e.expected||actual.revision>=999999998)return result(409,undefined,'stale')
 if(await usaRevisionMerchantReto(db,e.ownerId))return result(403,undefined,'reto_merchant_approval_required')
 let sourceProductId:string|undefined
 if(e.decision==='revisada'){const a=await ownerAlias(db,e.ownerId);if(!a||a.revision!==actual.showcaseRevision||!await leerMuestraPersonalPublica(a.alias))return result(422,undefined,'showcase_stale');const source=await fuenteReferencia(db,e.ownerId,actual.reference.reference,actual.reference.code);if(!source)return result(422,undefined,'reference_stale');sourceProductId=source.productId}
 const proof=e.decision==='revisada'?await diagnosticarVinculacionWhop(actual.reference.code,sourceProductId):null
 if(proof&&!proof.ok)return result(422,undefined,proof.reason==='http'?'whop_http_'+proof.httpStatus:'whop_'+proof.reason)
 if(proof?.ok&&(!esVinculacionWhop(proof.binding)||proof.binding.code!==actual.reference.code||proof.binding.proofKind==='product_affiliate'&&sourceProductId!==undefined&&proof.binding.proofProductId!==sourceProductId))return result(422,undefined,'whop_invalid_binding')
 const binding=proof?.ok?proof.binding:null
 if(await usaRevisionMerchantReto(db,e.ownerId))return result(403,undefined,'reto_merchant_approval_required')
 const r=await db.from(table).update({state:e.decision,affiliate_id:binding?.affiliateId??null,whop_user_id:binding?.userId??null,proof_kind:binding?(binding.proofKind??'legacy_affiliate'):null,proof_product_id:binding?.proofProductId??null,revision:actual.revision+1,reviewed_at:new Date().toISOString(),reviewed_by:actor}).eq('owner_id',e.ownerId).eq('state','pendiente').eq('revision',e.expected);if(r.error)return result(r.error.code==='23505'?409:503,undefined,r.error.code==='23505'?'duplicate_binding':'db_write');const saved=await record(db,e.ownerId);return saved?.revision===actual.revision+1&&saved.state===e.decision&&JSON.stringify(saved.reference)===JSON.stringify(actual.reference)&&JSON.stringify(saved.binding)===JSON.stringify(binding)?result(200,saved):result(409,undefined,'readback')
 }catch{return result(503,undefined,'review_error')}}

/** Separate exact operator gate requires documented explicit owner permission for public QA display.
 * This route only exposes two previously observed native links, never provider binding or purchase API. */
export async function leerPilotoWhopPublico(alias:string){
 const id=singleCodePilotOwner(),publicRevision=process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_SHOWCASE_REVISION
 if(!singleCodeEnabled()||!id||!aliasCatalogoPersonal(alias)||process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_ENABLED!=='true'||process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_ALIAS!==alias||!publicRevision)return null
 try{
  const db=createAdminClient(),a=await ownerAlias(db,id);if(!a||a.alias!==alias||String(a.revision)!==publicRevision||!await leerMuestraPersonalPublica(alias))return null
  const r=await record(db,id),assets=manualNativePilot(r,id,a.revision);if(!assets)return null
  const [again,after,publica]=await Promise.all([record(db,id),ownerAlias(db,id),leerMuestraPersonalPublica(alias)])
  if(!after||after.alias!==alias||after.revision!==a.revision||!publica||JSON.stringify(manualNativePilot(again,id,a.revision))!==JSON.stringify(assets))return null
  return assets.map((a,i)=>({id:a.productId,url:a.url,label:'Referencia '+(i+1)}))
 }catch{return null}
}
