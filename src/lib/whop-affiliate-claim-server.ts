import 'server-only'
import { createClient } from './supabase/server'
import { createAdminClient } from './supabase/admin'
import { elegibleCatalogoPersonal } from './catalogo-personal'
import { esCuentaPrueba } from './test-accounts'
import { idReto } from './reto-catalogo'
import { claimDto, parseClaimInput, parseClaimLink, parseClaimReview, type AffiliateClaim } from './whop-affiliate-claim'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'

const CAMPOS='owner_id,seller_id,claimed_code,claimed_product_slug,consent_version,state,revision'
const schema=()=>process.env.SOCIAS_WHOP_CLAIMS_SCHEMA_READY==='true'
export const affiliateClaimsEnabled=()=>schema()&&process.env.SOCIAS_WHOP_CLAIMS_ENABLED==='true'
type Result={status:number;claim?:AffiliateClaim|null}
async function auth(admin=false){
 const db=await createClient(),{data:{user},error}=await db.auth.getUser()
 if(error||!user||user.is_anonymous||!idReto(user.id))return {status:401} as const
 if(esCuentaPrueba(user.id))return {status:403} as const
 const p=await db.from('perfiles').select('id,rol,estado,tipo_usuario,desafio_socias_habilitada,desafio_socias_estado,socias_farmaci_habilitada').eq('id',user.id).maybeSingle()
 if(p.error||p.data?.id!==user.id)return {status:503} as const
 if(admin)return user.email_confirmed_at&&p.data.rol==='admin'&&p.data.estado==='activa'?{status:200,id:user.id,elegible:true} as const:{status:403} as const
 if(p.data.rol==='admin')return {status:403} as const
 const [a,r,b]=await Promise.all([db.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',user.id).maybeSingle(),db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',user.id).maybeSingle(),db.from('bienvenida_perfiles').select('usuaria_id,completado_at').eq('usuaria_id',user.id).maybeSingle()])
 const elegible=Boolean(user.email&&user.email_confirmed_at&&!a.error&&!r.error&&!b.error&&(!a.data||a.data.usuaria_id===user.id)&&(!r.data||r.data.usuaria_id===user.id)&&b.data?.usuaria_id===user.id&&typeof b.data.completado_at==='string'&&Number.isFinite(Date.parse(b.data.completado_at))&&elegibleCatalogoPersonal(p.data,a.data?.habilitada===true,r.data?.estado==='aprobada'))
 return {status:200,id:user.id,elegible} as const
}
type DB=ReturnType<typeof createAdminClient>
async function read(db:DB,id:string):Promise<AffiliateClaim|null>{
 const r=await db.from('whop_affiliate_claims').select(CAMPOS).eq('owner_id',id).maybeSingle()
 if(r.error)throw Error()
 if(!r.data)return null
 const c=claimDto(r.data,id);if(!c)throw Error()
 return c
}
export async function readMyAffiliateClaim():Promise<Result&{enabled:boolean;elegible:boolean}>{
 try{const a=await auth();if(a.status!==200)return {status:a.status,enabled:false,elegible:false}
 if(!schema())return {status:200,claim:null,enabled:false,elegible:false}
 const claim=await read(createAdminClient(),a.id)
 return {status:200,claim,enabled:affiliateClaimsEnabled(),elegible:a.elegible}
 }catch{return {status:503,enabled:false,elegible:false}}
}
export async function saveMyAffiliateClaim(raw:unknown):Promise<Result>{
 const input=parseClaimInput(raw);if(!input)return {status:400}
 if(!schema())return {status:403}
 try{
 const a=await auth();if(a.status!==200)return {status:a.status}
 if(input.kind==='submit'&&(!affiliateClaimsEnabled()||!a.elegible))return {status:403}
 const db=createAdminClient(),actual=await read(db,a.id)
 if((actual?.revision??null)!==input.expected)return {status:409}
 if(input.kind==='withdraw'&&!actual)return {status:404}
 if(actual?.state==='retirada'&&input.kind==='withdraw')return {status:200,claim:actual}
 if(actual&&actual.revision>=999999998)return {status:409}
 const evidence=input.kind==='submit'?parseClaimLink(input.url):{code:null,productSlug:null}
 if(!evidence)return {status:400}
 const next={claimed_code:evidence.code,claimed_product_slug:evidence.productSlug,state:input.kind==='submit'?'pendiente':'retirada',consent_version:1,reviewed_at:null,reviewed_by:null,submitted_at:new Date().toISOString(),revision:(actual?.revision??0)+1}
 const mutation=actual?await db.from('whop_affiliate_claims').update(next).eq('owner_id',a.id).eq('revision',actual.revision):await db.from('whop_affiliate_claims').insert({...next,owner_id:a.id,seller_id:WHOP_EXPECTED_BUSINESS})
 if(mutation.error)return {status:mutation.error.code==='23505'?409:503}
 const saved=await read(db,a.id)
 return saved?.revision===next.revision&&saved.state===next.state&&saved.code===next.claimed_code&&saved.productSlug===next.claimed_product_slug?{status:200,claim:saved}:{status:409}
 }catch{return {status:503}}
}
export async function readAffiliateClaimsAdmin():Promise<{status:number;claims?:Array<AffiliateClaim&{id:string}>;limited?:boolean}>{
 try{const a=await auth(true);if(a.status!==200)return {status:a.status}
 if(!affiliateClaimsEnabled())return {status:403}
 const db=createAdminClient(),r=await db.from('whop_affiliate_claims').select(CAMPOS).eq('state','pendiente').order('submitted_at',{ascending:true}).order('owner_id').limit(101)
 if(r.error||!Array.isArray(r.data))return {status:503}
 const claims=r.data.slice(0,100).map(row=>{if(!idReto(row.owner_id))throw Error();const c=claimDto(row,row.owner_id);if(!c||c.state!=='pendiente')throw Error();return {...c,id:row.owner_id}})
 return {status:200,claims,limited:r.data.length>100}
 }catch{return {status:503}}
}
export async function reviewAffiliateClaim(id:string,raw:unknown):Promise<Result>{
 const input=parseClaimReview(raw);if(!input||!idReto(id))return {status:400}
 if(!affiliateClaimsEnabled())return {status:403}
 try{const a=await auth(true);if(a.status!==200)return {status:a.status}
 const db=createAdminClient(),actual=await read(db,id)
 if(!actual)return {status:404}
 if(actual.state!=='pendiente'||actual.revision!==input.expected||actual.revision>=999999998)return {status:409}
 const n=actual.revision+1,updated=await db.from('whop_affiliate_claims').update({state:input.decision,revision:n,reviewed_at:new Date().toISOString(),reviewed_by:a.id}).eq('owner_id',id).eq('revision',input.expected).eq('state','pendiente')
 if(updated.error)return {status:503}
 const saved=await read(db,id)
 return saved?.revision===n&&saved.state===input.decision&&saved.code===actual.code&&saved.productSlug===actual.productSlug?{status:200,claim:saved}:{status:409}
 }catch{return {status:503}}
}
