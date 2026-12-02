import 'server-only'
import {createHash,randomBytes} from 'node:crypto'
import {unstable_rethrow} from 'next/navigation'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {estadoRetoDiciembre} from './reto-diciembre-server'
import {propietarioPermitidoEnPiloto,retoExperienciaNuevaPara} from './reto-experience'
import {encuestaRetoPara} from './reto-encuesta-access'

// Provider endpoints are fixed, never supplied by the browser, token claims or
// environment. This is an OAuth code+PKCE flow: ID tokens are deliberately NOT
// parsed or trusted. Identity comes from two authenticated server-side reads.
// Primary contract: https://whop.com/blog/add-user-authentication/ and Current
// OpenAPI 2026-12-01 /users/me. No access/refresh token is persisted or returned.
const issuer='https://api.whop.com'
const origin='https://app.sociasdigitales.com'
const callback=origin+'/api/whop/callback'
const returnTo=origin+'/afiliadas/catalogo-personal'
const stateTable='whop_oauth_link_states'
const identityTable='whop_oauth_verified_identities'
const stateAge=600_000
const identityAge=30*86400_000
const fields='owner_id,whop_user_id,issuer,client_id,verified_at,expires_at,revoked_at'
type Env=Record<string,string|undefined>
type Config={clientId:string;secret:string}
type Owner={ownerId:string;sessionId:string}
export type WhopVerifiedIdentity={userId:string;ownerId:string}
type Outcome={status:number;url?:string}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)
const userId=(v:unknown):v is string=>typeof v==='string'&&/^user_[A-Za-z0-9]{1,80}$/.test(v)
const b64=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const hash=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex')
function configuration(env:Env):Config|null{
 const clientId=env.WHOP_OAUTH_CLIENT_ID,secret=env.WHOP_OAUTH_CLIENT_SECRET
 return env.VERCEL_ENV==='production'&&env.SOCIAS_WHOP_OAUTH_ENABLED==='true'&&env.WHOP_OAUTH_REDIRECT_URI===callback&&typeof clientId==='string'&&/^app_[A-Za-z0-9]{1,80}$/.test(clientId)&&typeof secret==='string'&&secret.length>=16&&secret.length<=4096&&!/[\x00-\x20\x7f]/.test(secret)?{clientId,secret}:null
}
export function whopOAuthDisponible(env:Env=process.env):boolean{return configuration(env)!==null}
function pilotAllowed(ownerId:string,env:Env){return propietarioPermitidoEnPiloto(ownerId,env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID,env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS)}
async function owner(env:Env=process.env):Promise<Owner|null>{
 const db=await createClient(),u=await db.auth.getUser()
 if(u.error||!u.data.user||u.data.user.is_anonymous||!uuid(u.data.user.id)||!u.data.user.email_confirmed_at||!pilotAllowed(u.data.user.id,env))return null
 const c=await db.auth.getClaims(),claims=c.data?.claims
 if(c.error||!claims||claims.sub!==u.data.user.id||!uuid(claims.session_id))return null
 // This is the own-inscription gate, including active non-admin profile,
 // confirmed email and the edition's actual survey. No access is assigned here.
 const entry=await estadoRetoDiciembre()
 if(!['pendiente','aprobada'].includes(entry.estado)||entry.usuariaId!==u.data.user.id||!retoExperienciaNuevaPara(u.data.user.id)||!encuestaRetoPara(u.data.user.id))return null
 const active=await createAdminClient().rpc('whop_oauth_session_is_active',{p_owner:u.data.user.id,p_session:claims.session_id})
 return !active.error&&active.data===true?{ownerId:u.data.user.id,sessionId:claims.session_id}:null
}
export async function whopOAuthDisponibleParaMi(env:Env=process.env):Promise<boolean>{
 try{return configuration(env)!==null&&await owner(env)!==null}catch(e){unstable_rethrow(e);return false}
}
async function json(response:Response):Promise<Record<string,unknown>|null>{
 if(!response.ok||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??'')){void response.body?.cancel().catch(()=>{});return null}
 if(!response.body)return null
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0
 try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>65536){await reader.cancel();return null}chunks.push(next.value)}const raw=JSON.parse(Buffer.concat(chunks).toString('utf8'));return object(raw)?raw:null}catch{void reader.cancel().catch(()=>{});return null}finally{reader.releaseLock()}
}
function get(path:string,access:string,transport:typeof fetch){return transport(issuer+path,{method:'GET',headers:{Authorization:'Bearer '+access,Accept:'application/json','Api-Version-Date':'2026-12-01'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)})}
/** A verified identity is not an affiliate entitlement. Withdrawing the copied
 * link/merchant connection does not delete this separate 30-day ownership proof.
 * Callers must still verify the current connection and product permission; this
 * proof alone never restores a withdrawn affiliation or grants financial points. */
export async function leerMiIdentidadWhopVerificada():Promise<WhopVerifiedIdentity|null>{
 try{
  const config=configuration(process.env);if(!config)return null
  const session=await owner();if(!session)return null
  const now=Date.now(),r=await createAdminClient().from(identityTable).select(fields).eq('owner_id',session.ownerId).eq('issuer',issuer).eq('client_id',config.clientId).is('revoked_at',null).gt('expires_at',new Date(now).toISOString()).maybeSingle(),v=r.data
  if(r.error||!v||v.owner_id!==session.ownerId||!userId(v.whop_user_id)||v.issuer!==issuer||v.client_id!==config.clientId||v.revoked_at!==null||!Number.isFinite(Date.parse(v.verified_at))||Date.parse(v.verified_at)>now||!Number.isFinite(Date.parse(v.expires_at))||Date.parse(v.expires_at)<=now||Date.parse(v.expires_at)-Date.parse(v.verified_at)>identityAge)return null
  return {ownerId:session.ownerId,userId:v.whop_user_id}
 }catch(e){unstable_rethrow(e);return null}
}
/** Called only after the route has checked explicit same-origin POST. */
export async function iniciarConexionWhop(env:Env=process.env):Promise<Outcome>{
 try{
  const config=configuration(env);if(!config)return {status:404}
  const session=await owner(env);if(!session)return {status:401}
  const state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url'),nonce=randomBytes(32).toString('base64url'),now=Date.now()
  const row={owner_id:session.ownerId,state_digest:hash(state),session_digest:hash(session.sessionId),client_id:config.clientId,issuer,redirect_uri:callback,pkce_verifier:verifier,nonce,created_at:new Date(now).toISOString(),expires_at:new Date(now+stateAge).toISOString()}
  const stored=await createAdminClient().from(stateTable).upsert(row,{onConflict:'owner_id'}).select('state_digest').maybeSingle()
  if(stored.error||stored.data?.state_digest!==row.state_digest)return {status:503}
  const url=new URL(issuer+'/oauth/authorize');url.search=new URLSearchParams({response_type:'code',client_id:config.clientId,redirect_uri:callback,scope:'openid profile',state,nonce,code_challenge:hashToChallenge(verifier),code_challenge_method:'S256'}).toString()
  return {status:303,url:url.toString()}
 }catch(e){unstable_rethrow(e);return {status:503}}
}
function hashToChallenge(verifier:string){return createHash('sha256').update(verifier,'utf8').digest('base64url')}
function validState(v:unknown,session:Owner,config:Config,state:string,now:number):v is Record<string,unknown>&{pkce_verifier:string;nonce:string}{
 return object(v)&&v.owner_id===session.ownerId&&v.state_digest===hash(state)&&v.session_digest===hash(session.sessionId)&&v.client_id===config.clientId&&v.issuer===issuer&&v.redirect_uri===callback&&b64(v.pkce_verifier)&&b64(v.nonce)&&typeof v.created_at==='string'&&typeof v.expires_at==='string'&&Number.isFinite(Date.parse(v.created_at))&&Date.parse(v.created_at)<=now&&Date.parse(v.expires_at)>now&&Date.parse(v.expires_at)-Date.parse(v.created_at)===stateAge
}
export async function completarConexionWhop(request:Request,env:Env=process.env,transport:typeof fetch=fetch):Promise<Outcome>{
 try{
  const config=configuration(env);if(!config)return {status:404}
  const url=new URL(request.url),q=url.searchParams
  // Whop may append its opaque tracking value. It is bounded and ignored;
  // only the session-bound state and authenticated provider reads prove identity.
  if(url.origin!==origin||url.pathname!=='/api/whop/callback'||url.hash||[...q.keys()].some(k=>!['code','state','iss','error','error_description','_swuid'].includes(k))||[...new Set(q.keys())].some(k=>q.getAll(k).length!==1)||q.has('iss')&&q.get('iss')!==issuer||q.has('_swuid')&&!/^[\x21-\x7e]{1,512}$/.test(q.get('_swuid')??''))return {status:400}
  const state=q.get('state'),code=q.get('code')
  if(!b64(state)||!code||code.length>2048||/[\x00-\x20\x7f]/.test(code)||q.has('error'))return {status:400}
  const session=await owner(env);if(!session)return {status:401}
  const now=Date.now(),admin=createAdminClient()
  // DELETE RETURNING is the atomic one-use boundary, including failed exchanges.
  const consumed=await admin.from(stateTable).delete().eq('owner_id',session.ownerId).eq('state_digest',hash(state)).eq('session_digest',hash(session.sessionId)).eq('client_id',config.clientId).eq('issuer',issuer).eq('redirect_uri',callback).gt('expires_at',new Date(now).toISOString()).select('*').maybeSingle()
  if(consumed.error||!validState(consumed.data,session,config,state,now))return {status:400}
  const tokens=await json(await transport(issuer+'/oauth/token',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({grant_type:'authorization_code',code,code_verifier:consumed.data.pkce_verifier,client_id:config.clientId,client_secret:config.secret,redirect_uri:callback}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)}))
  if(!tokens||typeof tokens.access_token!=='string'||tokens.access_token.length<1||tokens.access_token.length>16384||/[\x00-\x20\x7f]/.test(tokens.access_token)||typeof tokens.token_type!=='string'||!/^bearer$/i.test(tokens.token_type)||typeof tokens.expires_in!=='number'||!Number.isFinite(tokens.expires_in)||tokens.expires_in<=0)return {status:502}
  // The credential is used only in these fixed-origin server requests, then
  // discarded. An unverified id_token can never supply the subject or issuer.
  const info=await json(await get('/oauth/userinfo',tokens.access_token,transport)),me=info&&userId(info.sub)?await json(await get('/api/v1/users/me?include_balance=false',tokens.access_token,transport)):null
  if(!info||!userId(info.sub)||!me||me.id!==info.sub)return {status:502}
  const current=await owner(env);if(!current||current.ownerId!==session.ownerId||current.sessionId!==session.sessionId||!configuration(env))return {status:401}
  const verifiedAt=Date.now(),row={owner_id:session.ownerId,whop_user_id:info.sub,issuer,client_id:config.clientId,verified_at:new Date(verifiedAt).toISOString(),expires_at:new Date(verifiedAt+identityAge).toISOString(),revoked_at:null}
  const existing=await admin.from(identityTable).select(fields).eq('owner_id',session.ownerId).maybeSingle()
  if(existing.error)return {status:503}
  if(existing.data&&(existing.data.whop_user_id!==info.sub||existing.data.issuer!==issuer||existing.data.client_id!==config.clientId||existing.data.revoked_at!==null))return {status:409}
  const saved=existing.data?await admin.from(identityTable).update({verified_at:row.verified_at,expires_at:row.expires_at}).eq('owner_id',session.ownerId).eq('whop_user_id',info.sub).eq('issuer',issuer).eq('client_id',config.clientId).is('revoked_at',null).select('owner_id,whop_user_id').maybeSingle():await admin.from(identityTable).insert(row).select('owner_id,whop_user_id').maybeSingle()
  if(saved.error||saved.data?.owner_id!==session.ownerId||saved.data?.whop_user_id!==info.sub)return {status:409}
  return {status:303,url:returnTo+'?whop=connected'}
 }catch(e){unstable_rethrow(e);return {status:503}}
}
