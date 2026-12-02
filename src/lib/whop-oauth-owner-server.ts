import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {leerMiMuestra} from './catalogo-personal-server'
import {singleCodeOwnerEnabled} from './whop-single-affiliate-server'
import {singleCodeDto} from './whop-single-affiliate'
import {verificarAfiliacionWhop} from './whop-single-affiliate-provider'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {leerAcotado} from './whop-connection-server'
import {WHOP_OAUTH_ISSUER,WHOP_OAUTH_ENDPOINTS,parseOAuthIdentityConfig,productionDiscovery,makeOAuthChallenge,sealChallenge,openChallenge,authorizeURL,verifyWhopIdToken,verifiedWhopUserInfo,parseOAuthConsent,digest,sessionDigest} from './whop-oauth-owner'
const FLOW='whop_oauth_link_flows',CONN='whop_single_affiliate_connections',FIELDS='owner_id,seller_id,code,reference,affiliate_id,whop_user_id,showcase_revision,consent_version,state,revision,oidc_verified_revision,oidc_verified_at'
type Config=NonNullable<ReturnType<typeof parseOAuthIdentityConfig>>
type DB=ReturnType<typeof createAdminClient>
async function own(){const db=await createClient(),[u,c,m]=await Promise.all([db.auth.getUser(),db.auth.getClaims(),leerMiMuestra()]);const user=u.data.user,claims=c.data?.claims,session=claims?.session_id;if(u.error||c.error||!user||user.is_anonymous||!user.email_confirmed_at||claims?.sub!==user.id||typeof session!=='string'||!singleCodeOwnerEnabled(user.id)||!m.elegible||!m.muestra?.publica)return null;return {id:user.id,session,showcaseRevision:m.muestra.revision}}
async function current(db:DB,id:string){const r=await db.from(CONN).select(FIELDS).eq('owner_id',id).maybeSingle();if(r.error)throw Error();if(!r.data)return {record:null,verified:false};const d=singleCodeDto(r.data,id);if(!d)throw Error();return {record:d,verified:d.state==='revisada'&&r.data.oidc_verified_revision===d.revision&&!!r.data.oidc_verified_at}}
const request=(url:string,options:RequestInit={})=>fetch(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)})
async function json(url:string,options:RequestInit={}){const r=await request(url,options);if(!r.ok){void r.body?.cancel().catch(()=>{});throw Error()}return leerAcotado(r)}
async function discovery(){return productionDiscovery(await json(WHOP_OAUTH_ISSUER+'/.well-known/openid-configuration'))}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const safeToken=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=16000&&!/[\u0000-\u0020\u007f]/.test(x)
export async function leerEstadoOAuthOwner(){const cfg=parseOAuthIdentityConfig(process.env);if(!cfg)return {enabled:false,verified:false};try{const a=await own();if(!a)return {enabled:false,verified:false};return {enabled:true,verified:(await current(createAdminClient(),a.id)).verified}}catch{return {enabled:false,verified:false}}}
export async function iniciarOAuthOwner(raw:unknown):Promise<{status:number;url?:string}>{const cfg=parseOAuthIdentityConfig(process.env);if(!cfg)return {status:404};const input=parseOAuthConsent(raw);if(!input)return {status:400}
 try{const a=await own();if(!a)return {status:403};const db=createAdminClient(),c=await current(db,a.id);if((c.record?.revision??null)!==input.expected||c.record&&c.record.revision>=999999998)return {status:409};if(!await discovery())return {status:503}
 const x=makeOAuthChallenge(cfg.key,a.id,a.session),now=new Date(),expires=new Date(now.getTime()+300000),values={state_hash:x.stateHash,session_hash:x.sessionHash,sealed:sealChallenge(cfg.key,x.stateHash,x.nonce,x.verifier),showcase_revision:a.showcaseRevision,connection_revision:input.expected,created_at:now.toISOString(),expires_at:expires.toISOString(),consumed_at:null}
 const prior=await db.from(FLOW).select('state_hash').eq('owner_id',a.id).maybeSingle();if(prior.error)return {status:503}
 const r=prior.data?await db.from(FLOW).update(values).eq('owner_id',a.id).eq('state_hash',prior.data.state_hash).select('state_hash').maybeSingle():await db.from(FLOW).insert({...values,owner_id:a.id}).select('state_hash').maybeSingle()
 return r.error||r.data?.state_hash!==x.stateHash?{status:409}:{status:200,url:authorizeURL(cfg,x)}
 }catch{return {status:503}}}
async function exactOwner(a:{id:string;session:string;showcaseRevision:number},db:DB,revision:number|null){const b=await own();if(!b||b.id!==a.id||b.session!==a.session||b.showcaseRevision!==a.showcaseRevision)return false;const c=await current(db,a.id);return (c.record?.revision??null)===revision}
async function exchange(cfg:Config,code:string,verifier:string){return json(WHOP_OAUTH_ENDPOINTS.token_endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grant_type:'authorization_code',code,redirect_uri:cfg.redirect,client_id:cfg.id,client_secret:cfg.secret,code_verifier:verifier})})}
async function revoke(cfg:Config,refresh:unknown){if(!safeToken(refresh))return;try{await request(WHOP_OAUTH_ENDPOINTS.revocation_endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:refresh,client_id:cfg.id,client_secret:cfg.secret})})}catch{/* no token retained */}}
export async function completarOAuthOwner(url:URL):Promise<boolean>{const cfg=parseOAuthIdentityConfig(process.env);if(!cfg)return false;let refresh:unknown
 try{if(url.origin!==new URL(cfg.redirect).origin||url.pathname!==new URL(cfg.redirect).pathname||url.searchParams.has('error')||url.searchParams.getAll('state').length!==1||url.searchParams.getAll('code').length!==1)return false;const state=url.searchParams.get('state'),code=url.searchParams.get('code');if(!state||!/^[A-Za-z0-9_-]{43}$/.test(state)||!safeToken(code)||code.length>2048)return false
 const a=await own();if(!a)return false;const db=createAdminClient(),hash=digest(state),session=sessionDigest(cfg.key,a.id,a.session),f=await db.from(FLOW).select('state_hash,session_hash,sealed,showcase_revision,connection_revision,expires_at,consumed_at').eq('owner_id',a.id).eq('state_hash',hash).maybeSingle();if(f.error||!f.data||f.data.state_hash!==hash||f.data.session_hash!==session||f.data.showcase_revision!==a.showcaseRevision||f.data.consumed_at!==null||Date.parse(f.data.expires_at)<=Date.now()||!await exactOwner(a,db,f.data.connection_revision))return false
 const challenge=openChallenge(cfg.key,hash,f.data.sealed);if(!challenge)return false
 const now=new Date().toISOString(),used=await db.from(FLOW).update({sealed:null,consumed_at:now}).eq('owner_id',a.id).eq('state_hash',hash).eq('session_hash',session).is('consumed_at',null).gt('expires_at',now).select('state_hash,consumed_at').maybeSingle();if(used.error||used.data?.state_hash!==hash||!used.data.consumed_at||!await discovery())return false
 const tokens=await exchange(cfg,code,challenge.verifier);if(!obj(tokens)||!safeToken(tokens.access_token)||typeof tokens.token_type!=='string'||tokens.token_type.toLowerCase()!=='bearer')return false;refresh=tokens.refresh_token
 const jwks=await json(WHOP_OAUTH_ENDPOINTS.jwks_uri),subject=verifyWhopIdToken(tokens.id_token,jwks,cfg.id,challenge.nonce)
 if(!subject)return false;const codeFromWhop=verifiedWhopUserInfo(await json(WHOP_OAUTH_ENDPOINTS.userinfo_endpoint,{headers:{Authorization:'Bearer '+tokens.access_token}}),subject);if(!codeFromWhop)return false
 const binding=await verificarAfiliacionWhop(codeFromWhop);if(!binding||binding.userId!==subject||binding.code!==codeFromWhop||binding.sellerId!==WHOP_EXPECTED_BUSINESS||!await exactOwner(a,db,f.data.connection_revision))return false
 const revision=(f.data.connection_revision??0)+1;if(!Number.isSafeInteger(revision)||revision>=999999999)return false
 const n={code:binding.code,reference:binding.code,affiliate_id:binding.affiliateId,whop_user_id:binding.userId,showcase_revision:a.showcaseRevision,state:'revisada',revision,submitted_at:now,reviewed_at:now,reviewed_by:null,oidc_verified_revision:revision,oidc_verified_at:now}
 const result=f.data.connection_revision===null?await db.from(CONN).insert({...n,owner_id:a.id,seller_id:WHOP_EXPECTED_BUSINESS,consent_version:2}).select(FIELDS).maybeSingle():await db.from(CONN).update(n).eq('owner_id',a.id).eq('revision',f.data.connection_revision).select(FIELDS).maybeSingle()
 if(result.error||!result.data)return false;const saved=singleCodeDto(result.data,a.id),fresh=await current(db,a.id);return saved!==null&&saved.revision===revision&&saved.state==='revisada'&&saved.binding!==null&&saved.binding.userId===subject&&saved.binding.code===binding.code&&fresh.verified&&fresh.record!==null&&fresh.record.revision===revision&&fresh.record.binding!==null&&fresh.record.binding.affiliateId===binding.affiliateId&&await exactOwner(a,db,revision)
 }catch{return false}finally{await revoke(cfg,refresh)}}
