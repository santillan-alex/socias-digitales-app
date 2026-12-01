/** Staged protocol helpers, never called by an enabled provider route. */
import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export const WHOP_LINK_CONSENT_REVISION = 2
export const WHOP_QA_APP_ID = 'app_9ULhAIOEN8gCCW'
export const WHOP_QA_BUSINESS_ID = 'biz_UjxrZjKADaUbsH'
export const WHOP_QA_ORIGIN = 'http://localhost:3000'
export const WHOP_QA_CALLBACK = WHOP_QA_ORIGIN + '/api/catalogo-personal/whop/callback'
const base='https://sandbox-api.whop.com'
export const WHOP_QA_ENDPOINTS=Object.freeze({authorize:base+'/oauth/authorize',token:base+'/oauth/token',userinfo:base+'/oauth/userinfo'})
// Exact sandbox issuer, JWKS URI and selected confidential app ID-token alg
// are NOT verified. Do not fill from token claims or production assumptions.
export type VerifiedSandboxOidcContract={issuer:string;jwksUri:string;algorithm:'ES256'}
export function verifiedSandboxOidcContract(): VerifiedSandboxOidcContract|null { return null }
export function sandboxOAuthEnabled(): boolean { return false }
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
const b64=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x)&&Buffer.from(x,'base64url').length===32&&Buffer.from(x,'base64url').toString('base64url')===x
const user=(x:unknown):x is string=>typeof x==='string'&&/^user_[A-Za-z0-9]{5,80}$/.test(x)
const hash=(x:string)=>createHash('sha256').update(x,'utf8').digest('hex')
export type LinkBinding={ownerId:string;sessionId:string;consentRevision:number;appId:string;environment:'sandbox';callback:string;origin:string}
export function validSandboxBinding(b:LinkBinding){return uuid(b.ownerId)&&uuid(b.sessionId)&&b.consentRevision===WHOP_LINK_CONSENT_REVISION&&b.appId===WHOP_QA_APP_ID&&b.environment==='sandbox'&&b.callback===WHOP_QA_CALLBACK&&b.origin===WHOP_QA_ORIGIN}
export type TransientLink={binding:LinkBinding;stateDigest:string;nonce:string;verifier:string;createdAt:number;expiresAt:number}
export function makeTransientLink(binding:LinkBinding,now:number):{state:string;challenge:string;transient:TransientLink}|null {
 if(!validSandboxBinding(binding)||!Number.isSafeInteger(now)||now<0)return null
 const state=randomBytes(32).toString('base64url'),nonce=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url')
 return {state,challenge:createHash('sha256').update(verifier).digest('base64url'),transient:{binding:{...binding},stateDigest:hash(state),nonce,verifier,createdAt:now,expiresAt:now+300}}
}
export function validTransientClaim(t:TransientLink,b:LinkBinding,state:unknown,now:number){
 return validSandboxBinding(t.binding)&&validSandboxBinding(b)&&t.binding.ownerId===b.ownerId&&t.binding.sessionId===b.sessionId&&b64(state)&&b64(t.nonce)&&b64(t.verifier)&&/^[a-f0-9]{64}$/.test(t.stateDigest)&&Number.isSafeInteger(now)&&now>=t.createdAt&&now<t.expiresAt&&t.expiresAt===t.createdAt+300&&timingSafeEqual(Buffer.from(hash(state),'hex'),Buffer.from(t.stateDigest,'hex'))
}
// This function consumes ONLY cryptographically authenticated/prevalidated
// ID-token claims from a future OIDC adapter; no token parsing or trust here.
// Called after signature+issuer+audience+nonce+expiry+azp checks, never with
// provider JSON presented directly by a browser. Does not activate affiliates.
export function sameVerifiedSubject(verifiedIdTokenSubject:unknown,userinfoSubject:unknown):string|null {
 return user(verifiedIdTokenSubject)&&user( userinfoSubject)&&verifiedIdTokenSubject===userinfoSubject?verifiedIdTokenSubject:null
}
