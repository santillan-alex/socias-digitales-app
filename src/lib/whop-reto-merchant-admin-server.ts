import 'server-only'
import {autorizarAdmin} from './admin-auth'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {encuestaRetoPara} from './reto-encuesta-access'
import {retoExperienciaNuevaPara,whopOAuthPropietarioPermitido} from './reto-experience'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {leerMiIdentidadWhopVerificada} from './whop-oauth-server'
import {leerMiMuestra} from './catalogo-personal-server'
import {soyInscriptaRetoDiciembreValida} from './reto-affiliate-gate-server'
import {idReto,versionReto} from './reto-catalogo'
import {parseSingleReference,singleCodeDto,validateReferenceInSnapshot,type SingleCodeRecord} from './whop-single-affiliate'
import {WHOP_MIRROR_KEY} from './whop-public-catalog'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {aprobarAfiliacionWhopReto,leerCodigoWhopVerificado,type EstadoAprobacionWhopReto} from './whop-reto-merchant-approval-server'

const connectionTable='whop_single_affiliate_connections',connectionFields='owner_id,seller_id,code,reference,affiliate_id,whop_user_id,proof_kind,proof_product_id,showcase_revision,consent_version,state,revision'
const requestTable='whop_reto_merchant_requests',attemptTable='whop_reto_merchant_approval_attempts'
const outcomes=['created','already_active','blocked','identity_unconfirmed','read_unavailable','write_denied','write_unconfirmed'] as const
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const userId=(x:unknown):x is string=>typeof x==='string'&&/^user_[A-Za-z0-9]{1,80}$/.test(x)
const clientId=(x:unknown):x is string=>typeof x==='string'&&/^app_[A-Za-z0-9]{1,80}$/.test(x)
const code=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x)
const outcome=(x:unknown):x is EstadoAprobacionWhopReto=>typeof x==='string'&&(outcomes as readonly string[]).includes(x)
export type EstadoMerchantAdmin='legacy'|'ready'|'read_retry_ready'|'waiting'|'proof_pending'|'attempt_exists'|'disabled'|'claimed'|'unavailable'|EstadoAprobacionWhopReto
export type ResultadoMerchantAdmin=EstadoAprobacionWhopReto|'proof_pending'|'attempt_exists'|'disabled'|'denied'|'unavailable'|'invalid_request'
type DB=ReturnType<typeof createAdminClient>
type Session={actor:string;session:string}
type AdminClaimArgs={p_actor:string;p_session:string;p_owner:string;p_expected:number;p_client_id:string}
function enabled(owner:string){
 return process.env.VERCEL_ENV==='production'&&process.env.SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED==='true'&&process.env.SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY==='true'
  &&process.env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'&&process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY==='true'&&process.env.SOCIAS_WHOP_OAUTH_ENABLED==='true'
  &&clientId(process.env.WHOP_OAUTH_CLIENT_ID)&&retoExperienciaNuevaPara(owner)&&encuestaRetoPara(owner)&&whopOAuthPropietarioPermitido(owner)
  &&(!esCuentaPrueba(owner)||permitePilotoComercialPrueba(owner))
}
async function adminSession(request?:Request):Promise<Session|null>{
 const a=await autorizarAdmin(request,1024)
 if(a.error||!a.user.email||!a.user.email_confirmed_at||a.user.is_anonymous||!idReto(a.user.id))return null
 const claims=await a.supabase.auth.getClaims(),c=claims.data?.claims
 return !claims.error&&c?.sub===a.user.id&&idReto(c.session_id)?{actor:a.user.id,session:c.session_id}:null
}
async function userSession():Promise<Session|null>{
 const db=await createClient(),auth=await db.auth.getUser(),u=auth.data.user
 if(auth.error||!u||u.is_anonymous||!u.email||!u.email_confirmed_at||!idReto(u.id))return null
 const claims=await db.auth.getClaims(),c=claims.data?.claims
 return !claims.error&&c?.sub===u.id&&idReto(c.session_id)?{actor:u.id,session:c.session_id}:null
}
async function readRecord(db:DB,owner:string):Promise<SingleCodeRecord|null>{
 const r=await db.from(connectionTable).select(connectionFields).eq('owner_id',owner).maybeSingle()
 if(r.error)throw Error();if(!r.data)return null;const d=singleCodeDto(r.data,owner);if(!d)throw Error();return d
}
async function readSource(db:DB,reference:string,username:string):Promise<{source:'verified_oauth'|'native_link';sourceProductId?:string}|null>{
 const parsed=parseSingleReference(reference)
 if(!parsed||parsed.reference!==reference||parsed.code!==username)return null
 if(reference===username)return {source:'verified_oauth'}
 const r=await db.from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
 if(r.error)return null;const proof=validateReferenceInSnapshot(reference,r.data)
 return proof?{source:'native_link',sourceProductId:proof.proof.productId}:null
}
/** Preserve non-Reto legacy merchant review; referrals in the new active Reto
 * never take the old manual review route instead of verified OAuth. */
export async function usaRevisionMerchantReto(db:DB,ownerId:string):Promise<boolean>{
 if(!retoExperienciaNuevaPara(ownerId)||!encuestaRetoPara(ownerId))return false
 const r=await db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',ownerId).maybeSingle()
 if(r.error||r.data&&r.data.usuaria_id!==ownerId)throw Error()
 if(!r.data)return false
 if(!['pendiente','aprobada','revocada'].includes(r.data.estado))throw Error()
 return true
}
export async function leerEstadosAprobacionWhopRetoAdmin(db:DB,rows:readonly Pick<SingleCodeRecord,'ownerId'|'revision'>[]):Promise<Map<string,EstadoMerchantAdmin>>{
 const m=new Map<string,EstadoMerchantAdmin>(),a=await adminSession().catch(()=>null)
 for(let i=0;i<rows.length;i+=10)await Promise.all(rows.slice(i,i+10).map(async row=>{
  let status:EstadoMerchantAdmin='unavailable'
  try{
   if(!await usaRevisionMerchantReto(db,row.ownerId))status='legacy'
   else if(!enabled(row.ownerId))status='disabled'
   else if(a){
    const args={p_actor:a.actor,p_session:a.session,p_owner:row.ownerId,p_expected:row.revision,p_client_id:process.env.WHOP_OAUTH_CLIENT_ID!}
    const r=await db.rpc('read_whop_reto_merchant_approval',args);if(!r.error&&(r.data==='ready'||r.data==='read_retry_ready'||r.data==='waiting'||r.data==='claimed'||outcome(r.data)))status=r.data
    if(status==='created'||status==='already_active'){
     const current=await readRecord(db,row.ownerId)
     if(current?.revision===row.revision&&current.state==='revisada'&&current.binding?.proofKind==='product_affiliate'){
      const proof=await db.rpc('read_whop_reto_merchant_general_proof_status',args)
      if(!proof.error&&object(proof.data)&&proof.data.status==='pending')status='proof_pending'
      else if(proof.error||!object(proof.data)||!['recorded','not_applicable'].includes(String(proof.data.status)))status='unavailable'
     }
    }
   }
  }catch{/* fail closed, never fall back to legacy */}
  m.set(row.ownerId,status)
 }))
 return m
}
function adminInput(raw:unknown):{ownerId:string;expected:number;retry:boolean}|null{
 if(!object(raw)||raw.confirmed!==true||!idReto(raw.ownerId)||!versionReto(raw.expected))return null
 const keys=Object.keys(raw).sort().join(',');if(keys!=='confirmed,expected,ownerId'&&!(keys==='confirmed,expected,ownerId,retry'&&raw.retry===true))return null
 return {ownerId:raw.ownerId,expected:raw.expected,retry:raw.retry===true}
}
/** The general proof is additive: retain the source product binding for all
 * historical sales. A successful durable attempt (not a UI assertion) is
 * required by the read and recording RPCs. Recovery never repeats the POST. */
async function recoverGeneralProof(db:DB,args:AdminClaimArgs,startedAt:number,success?:'created'|'already_active'):Promise<ResultadoMerchantAdmin>{
 const current=await readRecord(db,args.p_owner)
 if(current?.revision!==args.p_expected||current.state!=='revisada'||current.binding?.proofKind!=='product_affiliate'||!current.reference)return success??'attempt_exists'
 if(!enabled(args.p_owner)||esCuentaPrueba(args.p_owner)||process.env.WHOP_OAUTH_CLIENT_ID!==args.p_client_id)return success?'proof_pending':'attempt_exists'
 const status=await db.rpc('read_whop_reto_merchant_general_proof_status',args),ctx=status.data
 if(status.error||!object(ctx))return 'proof_pending'
 if(ctx.status==='not_applicable')return success?'proof_pending':'attempt_exists'
 if(ctx.status==='recorded')return success??'already_active'
 if(ctx.status!=='pending'||!idReto(ctx.attempt_id)||ctx.user_id!==current.binding.userId||ctx.code!==current.reference.code
   ||ctx.reference!==current.reference.reference||ctx.showcase_revision!==current.showcaseRevision
   ||ctx.source_affiliate_id!==current.binding.affiliateId||ctx.source_product_id!==current.binding.proofProductId)return 'proof_pending'
 // Initial provider approval can use most of the function time budget. Leave
 // final persistence and recovery to a later explicit read-only click if so.
 const budget=Math.min(9_000,48_000-(Date.now()-startedAt));if(budget<2_000)return 'proof_pending'
 try{
  const {diagnosticarAfiliacionWhop}=await import('./whop-single-affiliate-provider')
  const timeout=AbortSignal.timeout(budget),transport:typeof fetch=(url,init)=>fetch(url,{...init,signal:init?.signal?AbortSignal.any([timeout,init.signal]):timeout})
  const proof=await diagnosticarAfiliacionWhop(current.reference.code,process.env,transport)
  if(!proof.ok||proof.binding.sellerId!==WHOP_EXPECTED_BUSINESS||proof.binding.userId!==current.binding.userId||proof.binding.code!==current.reference.code
    ||proof.binding.proofKind!==undefined||!/^aff_[A-Za-z0-9]{1,80}$/.test(proof.binding.affiliateId)||!enabled(args.p_owner)||timeout.aborted
    ||process.env.WHOP_OAUTH_CLIENT_ID!==args.p_client_id)return 'proof_pending'
  const recorded=await db.rpc('record_whop_reto_merchant_general_proof',{...args,p_attempt:ctx.attempt_id,p_general_affiliate_id:proof.binding.affiliateId})
  return !recorded.error&&recorded.data==='recorded'?success??'already_active':'proof_pending'
 }catch{return 'proof_pending'}
}
/** One explicit administrator click. The durable claim commits before the
 * provider call; repeated/uncertain requests cannot create another affiliate. */
export async function ejecutarAprobacionWhopReto(request:Request,raw:unknown):Promise<ResultadoMerchantAdmin>{
 const input=adminInput(raw);if(!input)return 'invalid_request'
 const startedAt=Date.now()
 try{
  const a=await adminSession(request);if(!a)return 'denied'
  if(!enabled(input.ownerId)||!(await import('./whop-single-affiliate-server')).singleCodeOwnerEnabled(input.ownerId))return 'disabled'
  const db=createAdminClient(),client=process.env.WHOP_OAUTH_CLIENT_ID!,args={p_actor:a.actor,p_session:a.session,p_owner:input.ownerId,p_expected:input.expected,p_client_id:client}
  const claim=input.retry?await db.rpc('claim_whop_reto_merchant_read_retry',{...args,p_confirmed:true}):await db.rpc('claim_whop_reto_merchant_approval',args),row=claim.data
  if(claim.error||!object(row))return 'unavailable'
  if(row.status==='denied'||row.status==='blocked')return row.status
  if(row.status==='attempt_exists')return input.retry?'attempt_exists':await recoverGeneralProof(db,args,startedAt)
  if(row.status!=='claimed'||!idReto(row.attempt_id)||!userId(row.user_id)||!code(row.code)||typeof row.reference!=='string'||!versionReto(row.showcase_revision))return 'unavailable'
  const attempt=row.attempt_id,uid=row.user_id,username=row.code,reference=row.reference
  let final:EstadoAprobacionWhopReto='write_unconfirmed'
  try{
   const source=await readSource(db,reference,username)
   if(!source||!enabled(input.ownerId))final='blocked'
   else final=await aprobarAfiliacionWhopReto({ownerId:input.ownerId,userId:uid,code:username,reference,...source},async()=>{
    if(esCuentaPrueba(input.ownerId)||!enabled(input.ownerId)||process.env.WHOP_OAUTH_CLIENT_ID!==client)return false
    const currentSource=await readSource(db,reference,username)
    if(currentSource?.source!==source.source||currentSource.sourceProductId!==source.sourceProductId||!enabled(input.ownerId))return false
    const check=await db.rpc('confirm_whop_reto_merchant_write',{...args,p_attempt:attempt})
    return !check.error&&check.data===true&&enabled(input.ownerId)
   })
  }catch{/* no repeat after ambiguity */}
  if(!outcome(final))final='write_unconfirmed'
  const finish=await db.from(attemptTable).update({outcome:final,finished_at:new Date().toISOString()}).eq('attempt_id',attempt).eq('owner_id',input.ownerId).eq('outcome','claimed').select('outcome').maybeSingle()
  if(finish.error||finish.data?.outcome!==final)return 'unavailable'
  if(final==='created'||final==='already_active')return await recoverGeneralProof(db,args,startedAt,final)
  return final
 }catch{return 'unavailable'}
}
function requestInput(raw:unknown):{expected:number|null}|null{
 return object(raw)&&Object.keys(raw).sort().join(',')==='confirmed,consentVersion,expected'&&raw.confirmed===true&&raw.consentVersion===1&&(raw.expected===null||versionReto(raw.expected))?{expected:raw.expected as number|null}:null
}
async function ownContext(){
 const s=await userSession();if(!s||!enabled(s.actor)||!(await import('./whop-single-affiliate-server')).singleCodeOwnerEnabled(s.actor)||!await soyInscriptaRetoDiciembreValida(s.actor))return null
 const [identity,muestra]=await Promise.all([leerMiIdentidadWhopVerificada(),leerMiMuestra()])
 return identity?.ownerId===s.actor&&userId(identity.userId)&&muestra.elegible&&muestra.muestra?.publica?{...s,identity,showcaseRevision:muestra.muestra.revision}:null
}
type OwnContext=NonNullable<Awaited<ReturnType<typeof ownContext>>>
async function matchesRequestMarker(db:DB,a:OwnContext,r:SingleCodeRecord|null):Promise<boolean>{
 const marker=await db.from(requestTable).select('owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version').eq('owner_id',a.actor).maybeSingle(),x=marker.data
 if(marker.error)throw Error()
 if(!r||r.ownerId!==a.actor||r.state!=='pendiente'||!r.reference||r.binding!==null||r.showcaseRevision!==a.showcaseRevision)return false
 return !!(x?.owner_id===a.actor&&x.seller_id===WHOP_EXPECTED_BUSINESS&&x.whop_user_id===a.identity.userId&&x.client_id===process.env.WHOP_OAUTH_CLIENT_ID&&x.code===r.reference.code&&x.reference===r.reference.reference&&x.connection_revision===r.revision&&x.showcase_revision===r.showcaseRevision&&x.consent_version===1)
}
export async function leerMiSolicitudAfiliacionWhopReto():Promise<{requested:boolean;available:boolean}>{
 const no={requested:false,available:false}
 try{const a=await ownContext();if(!a)return no
  const db=createAdminClient(),r=await readRecord(db,a.actor);if(r?.state==='revisada')return no
  return {available:true,requested:await matchesRequestMarker(db,a,r)}
 }catch{return no}
}
type OwnerOutcome={status:number;estado?:'invalid_request'|'denied'|'blocked'|'identity_unconfirmed'|'unavailable';record?:SingleCodeRecord;diagnostic?:string;merchantRequested?:true}
/** Student opts in to the merchant request; derive the exact public username
 * from the fixed Whop endpoint using the verified own OAuth subject, not input. */
export async function solicitarAfiliacionWhopReto(raw:unknown):Promise<OwnerOutcome>{
 const input=requestInput(raw);if(!input)return {status:400,estado:'invalid_request'}
 try{
  const a=await ownContext();if(!a)return {status:403,estado:'denied'}
  const db=createAdminClient(),before=await readRecord(db,a.actor)
  if((before?.revision??null)!==input.expected||before?.state==='revisada')return {status:409,estado:'blocked'}
  const username=await leerCodigoWhopVerificado(a.identity.userId)
  if(!code(username))return {status:409,estado:'identity_unconfirmed'}
  if(before?.state==='pendiente'&&(!before.reference||before.reference.code!==username||!await readSource(db,before.reference.reference,username)))return {status:409,estado:'identity_unconfirmed'}
  if(!enabled(a.actor))return {status:403,estado:'denied'}
  const result=await db.rpc('request_whop_reto_merchant_approval',{p_actor:a.actor,p_session:a.session,p_expected:input.expected,p_client_id:process.env.WHOP_OAUTH_CLIENT_ID,p_whop_user_id:a.identity.userId,p_code:username,p_consent_version:1})
  const revision=before?.state==='pendiente'?before.revision:(before?.revision??0)+1
  if(result.error)return {status:503,estado:'unavailable'}
  if(!object(result.data)||result.data.status!=='requested'||result.data.revision!==revision)return {status:409,estado:'blocked'}
  const saved=await readRecord(db,a.actor),reference=before?.state==='pendiente'?before.reference?.reference:username
  if(saved?.state!=='pendiente'||saved.revision!==revision||saved.reference?.reference!==reference||saved.reference?.code!==username||saved.binding!==null)return {status:409,estado:'blocked'}
  // If the merchant already granted the affiliate, the ordinary read/confirm
  // path can activate immediately. No administrator/provider write is needed.
  const verified=await (await import('./whop-single-affiliate-server')).revalidarMiConexionWhopReto().catch(()=>null),r=verified?.record
  if(verified?.status===200&&verified.diagnostic==='connection_verified'&&r?.ownerId===a.actor&&r.reference?.reference===reference&&r.reference?.code===username&&r.state==='revisada'&&r.revision===revision+1&&r.binding?.userId===a.identity.userId&&r.binding.code===username)return {status:200,record:r,diagnostic:'connection_verified',merchantRequested:true}
  // The RPC and external verification are separate operations. Do not tell a
  // student to submit again if their exact, consented request is already durable
  // but Whop could not be verified. Re-read the current authenticated context,
  // connection AND request marker; never report success from a stale snapshot.
  const [current,actor]=await Promise.all([readRecord(db,a.actor),ownContext()])
  if(actor?.actor===a.actor&&actor.session===a.session&&actor.identity.userId===a.identity.userId&&actor.showcaseRevision===a.showcaseRevision&&JSON.stringify(current)===JSON.stringify(saved)&&current&&await matchesRequestMarker(db,actor,current)){
   const diagnostic=verified?.status===200&&JSON.stringify(r)===JSON.stringify(current)&&verified.diagnostic!=='connection_verified'?verified.diagnostic: 'whop_verification_unavailable'
   return {status:200,record:current,diagnostic:diagnostic??'whop_verification_unavailable',merchantRequested:true}
  }
  return {status:409,estado:'unavailable'}
 }catch{return {status:503,estado:'unavailable'}}
}

/** A separate read-only check never invokes the merchant approval function,
 * claims an attempt, reserves dispatch, changes local access or writes Whop. */
export async function comprobarPendienteWhopRetoAdmin(request:Request,raw:unknown){
 const input=adminInput(raw)
 if(!input||input.retry||!object(raw)||Object.keys(raw).sort().join(',')!=='confirmed,expected,ownerId')return {status:400,estado:'blocked' as const,diagnostico:'invalid_request'}
 try{
  const a=await adminSession(request);if(!a)return {status:403,estado:'blocked' as const,diagnostico:'denied'}
  if(!enabled(input.ownerId)||!(await import('./whop-single-affiliate-server')).singleCodeOwnerEnabled(input.ownerId))return {status:403,estado:'blocked' as const,diagnostico:'disabled'}
  const db=createAdminClient(),client=process.env.WHOP_OAUTH_CLIENT_ID!,args={p_actor:a.actor,p_session:a.session,p_owner:input.ownerId,p_expected:input.expected,p_client_id:client}
  const first=await db.rpc('leer_whop_reto_pendiente_verificacion',args),ctx=first.data
  if(first.error||!object(ctx))return {status:503,estado:'unavailable' as const,diagnostico:'context_unavailable'}
  if(ctx.status==='stale')return {status:409,estado:'stale' as const,diagnostico:'stale'}
  if(ctx.status==='denied')return {status:403,estado:'blocked' as const,diagnostico:'denied'}
  if(ctx.status!=='ready'||ctx.revision!==input.expected||!userId(ctx.user_id)||!code(ctx.code)||typeof ctx.reference!=='string'||!versionReto(ctx.showcase_revision)||Object.keys(ctx).sort().join(',')!=='code,reference,revision,showcase_revision,status,user_id')return {status:409,estado:'blocked' as const,diagnostico:'request_not_current'}
  const source=await readSource(db,ctx.reference,ctx.code)
  if(!source)return {status:409,estado:'blocked' as const,diagnostico:'reference_stale'}
  const {diagnosticarVinculacionWhop,diagnosticarAlcanceCatalogoWhop}=await import('./whop-single-affiliate-provider')
  const deadline=AbortSignal.timeout(35_000),transport:typeof fetch=(url,init)=>fetch(url,{...init,signal:init?.signal?AbortSignal.any([deadline,init.signal]):deadline})
  const username=await leerCodigoWhopVerificado(ctx.user_id,process.env,transport)
  if(username!==ctx.code)return {status:username===null?503:409,estado:username===null?'unavailable' as const:'blocked' as const,diagnostico:username===null?'provider_identity_unavailable':'provider_identity_mismatch'}
  const proof=await diagnosticarVinculacionWhop(ctx.code,source.sourceProductId,process.env,transport)
  let response:{status:number;estado:'pending'|'provider_verified'|'stale'|'blocked'|'unavailable';diagnostico:string}
  if(!proof.ok){
   response=proof.reason==='no_exact_match'?{status:200,estado:'pending',diagnostico:'provider_no_exact_match'}:
    proof.reason==='invalid_binding'?{status:409,estado:'blocked',diagnostico:'provider_invalid_binding'}:
    {status:503,estado:'unavailable',diagnostico:proof.reason==='incomplete'?'provider_incomplete':proof.reason==='http'?'provider_http':proof.reason==='transport'?'provider_transport':proof.reason==='invalid_response'?'provider_schema':'provider_unavailable'}
  }else if(proof.binding.sellerId!==WHOP_EXPECTED_BUSINESS||proof.binding.userId!==ctx.user_id||proof.binding.code!==ctx.code||proof.binding.proofKind==='product_affiliate'&&source.sourceProductId!==undefined&&proof.binding.proofProductId!==source.sourceProductId){
   response={status:409,estado:'blocked',diagnostico:'provider_identity_mismatch'}
  }else if(proof.binding.proofKind==='product_affiliate'&&!(esCuentaPrueba(input.ownerId)&&permitePilotoComercialPrueba(input.ownerId))){
   const scope=await diagnosticarAlcanceCatalogoWhop(proof.binding,process.env,transport)
   response=scope.ok?{status:200,estado:'provider_verified',diagnostico:'owner_reverify_required'}:scope.reason==='application_required'?{status:200,estado:'pending',diagnostico:'catalog_approval_required'}:{status:503,estado:'unavailable',diagnostico:'provider_scope_unavailable'}
  }else response={status:200,estado:'provider_verified',diagnostico:'owner_reverify_required'}
  const [again,b,sourceAgain]=await Promise.all([db.rpc('leer_whop_reto_pendiente_verificacion',args),adminSession(),readSource(db,ctx.reference,ctx.code)])
  if(again.error||JSON.stringify(again.data)!==JSON.stringify(ctx)||b?.actor!==a.actor||b.session!==a.session||!sourceAgain||sourceAgain.source!==source.source||sourceAgain.sourceProductId!==source.sourceProductId||!enabled(input.ownerId)||process.env.WHOP_OAUTH_CLIENT_ID!==client)return {status:409,estado:'stale' as const,diagnostico:'stale'}
  return response
 }catch{return {status:503,estado:'unavailable' as const,diagnostico:'provider_unavailable'}}
}
