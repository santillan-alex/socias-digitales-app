import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {autorizarAdmin} from './admin-auth'
import {leerMiMuestra,leerMuestraPersonalPublica,muestraPersonalHabilitada} from './catalogo-personal-server'
import {leerEspejoWhopPublico} from './whop-public-catalog-server'
import {aliasCatalogoPersonal} from './catalogo-personal'
import {idReto} from './reto-catalogo'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {nativeLinkInput,nativeReviewInput,nativeLinkDto,matchesNativeMirror,projectNativeLinks,NATIVE_LINK_MAX,nativeLinkCode,type NativeLink} from './whop-personal-native-links'
const CAMPOS='owner_id,product_id,native_url,state,consent_version,showcase_revision,revision'
const schema=()=>process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY==='true'
export const nativeLinksEnabled=()=>schema()&&muestraPersonalHabilitada()&&process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED==='true'
type DB=ReturnType<typeof createAdminClient>
type Result={status:number;link?:NativeLink|null}
async function own(){
 const db=await createClient(),{data:{user},error}=await db.auth.getUser()
 if(error||!user||user.is_anonymous||!idReto(user.id))return null
 const m=await leerMiMuestra()
 return {id:user.id,eligible:Boolean((!esCuentaPrueba(user.id)||permitePilotoComercialPrueba(user.id))&&user.email&&user.email_confirmed_at&&m.elegible&&m.muestra?.publica),muestra:m.muestra}
}
async function read(db:DB,ownerId:string,productId:string):Promise<NativeLink|null>{
 const r=await db.from('whop_personal_native_links').select(CAMPOS).eq('owner_id',ownerId).eq('product_id',productId).maybeSingle()
 if(r.error)throw Error()
 if(!r.data)return null
 const x=nativeLinkDto(r.data,ownerId);if(!x||x.productId!==productId)throw Error()
 return x
}
async function rows(db:DB,id:string):Promise<NativeLink[]>{
 const r=await db.from('whop_personal_native_links').select(CAMPOS).eq('owner_id',id).order('product_id').limit(NATIVE_LINK_MAX+1)
 if(r.error||!Array.isArray(r.data)||r.data.length>NATIVE_LINK_MAX)throw Error()
 return r.data.map(row=>{const x=nativeLinkDto(row,id);if(!x)throw Error();return x})
}
export async function leerMisEnlacesNativos(){
 try{
  if(!schema())return {status:200,enabled:false,eligible:false,links:[],products:[]}
  const a=await own();if(!a)return {status:401,enabled:false,eligible:false,links:[],products:[]}
  const links=await rows(createAdminClient(),a.id),enabled=nativeLinksEnabled()
  const mirror=enabled&&a.eligible?await leerEspejoWhopPublico():null
  const products=mirror?.estado==='lista'?mirror.productos.filter(p=>p.productoUrl).map(p=>({id:p.id,name:p.nombre,productUrl:p.productoUrl})):[] 
  return {status:200,enabled,eligible:a.eligible,links,products}
 }catch{return {status:503,enabled:false,eligible:false,links:[],products:[]}}
}
export async function guardarMiEnlaceNativo(raw:unknown):Promise<Result>{
 const e=nativeLinkInput(raw);if(!e)return {status:400}
 if(!schema())return {status:403}
 try{
  const a=await own();if(!a)return {status:401}
  if(e.action==='submit'&&(!nativeLinksEnabled()||!a.eligible||!a.muestra?.publica))return {status:403}
  const db=createAdminClient(),actual=await read(db,a.id,e.productId)
  if((actual?.revision??null)!==e.expected||actual&&actual.revision>=999999998)return {status:409}
  if(e.action==='withdraw'&&!actual)return {status:404}
  if(e.action==='withdraw'&&actual?.state==='retirada')return {status:200,link:actual}
  if(e.action==='submit'){
   if(!matchesNativeMirror(e.productId,e.url,await leerEspejoWhopPublico()))return {status:422}
   const prior=await rows(db,a.id)
   if(!actual&&prior.length>=NATIVE_LINK_MAX)return {status:409}
   if(prior.some(x=>x.productId!==e.productId&&x.showcaseRevision===a.muestra!.revision&&(x.state==='pendiente'||x.state==='aprobada')&&nativeLinkCode(x.url)!==nativeLinkCode(e.url)))return {status:409}
  }
  const next={native_url:e.action==='submit'?e.url:null,state:e.action==='submit'?'pendiente':'retirada',consent_version:1,showcase_revision:e.action==='submit'?a.muestra!.revision:actual!.showcaseRevision,revision:(actual?.revision??0)+1,submitted_at:new Date().toISOString(),reviewed_at:null,reviewed_by:null}
  const r=actual?await db.from('whop_personal_native_links').update(next).eq('owner_id',a.id).eq('product_id',e.productId).eq('revision',actual.revision):await db.from('whop_personal_native_links').insert({...next,owner_id:a.id,product_id:e.productId})
  if(r.error)return {status:r.error.code==='23505'?409:503}
  const saved=await read(db,a.id,e.productId)
  return saved?.revision===next.revision&&saved.state===next.state&&saved.url===next.native_url&&saved.showcaseRevision===next.showcase_revision?{status:200,link:saved}:{status:409}
 }catch{return {status:503}}
}
async function admin(){
 const a=await autorizarAdmin();if(a.error||a.user.is_anonymous||!a.user.email_confirmed_at)return null
 const p=await a.supabase.from('perfiles').select('id,estado').eq('id',a.user.id).maybeSingle()
 return !p.error&&p.data?.id===a.user.id&&p.data.estado==='activa'?a.user.id:null
}
async function aliasActual(db:DB,id:string){
 const r=await db.from('catalogo_personal_aliases').select('owner_id,slug,muestra_publica,revision_muestra,version_consentimiento_muestra').eq('owner_id',id).maybeSingle()
 if(r.error)throw Error()
 const a=r.data
 return a?.owner_id===id&&aliasCatalogoPersonal(a.slug)&&a.muestra_publica===true&&a.version_consentimiento_muestra===3&&typeof a.revision_muestra==='number'?{alias:a.slug,revision:a.revision_muestra}:null
}
export async function leerEnlacesNativosAdmin():Promise<{status:number;links?:Array<NativeLink&{ownerId:string;alias:string|null}>;limited?:boolean}>{
 if(!nativeLinksEnabled())return {status:403}
 try{if(!await admin())return {status:403}
  const db=createAdminClient(),r=await db.from('whop_personal_native_links').select(CAMPOS).eq('state','pendiente').order('submitted_at').limit(NATIVE_LINK_MAX+1)
  if(r.error||!Array.isArray(r.data))return {status:503}
  const links=await Promise.all(r.data.slice(0,NATIVE_LINK_MAX).map(async row=>{if(!idReto(row.owner_id))throw Error();const l=nativeLinkDto(row,row.owner_id);if(!l||l.state!=='pendiente')throw Error();const a=await aliasActual(db,row.owner_id);return {...l,ownerId:row.owner_id,alias:a?.alias??null}}))
  return {status:200,links,limited:r.data.length>NATIVE_LINK_MAX}
 }catch{return {status:503}}
}
export async function revisarEnlaceNativo(raw:unknown):Promise<Result>{
 const e=nativeReviewInput(raw);if(!e)return {status:400}
 if(!nativeLinksEnabled())return {status:403}
 try{
  const actor=await admin();if(!actor)return {status:403}
  const db=createAdminClient(),actual=await read(db,e.ownerId,e.productId)
  if(!actual)return {status:404}
  if(actual.state!=='pendiente'||actual.revision!==e.expected||actual.revision>=999999998)return {status:409}
  if(e.decision==='aprobada'){
   const alias=await aliasActual(db,e.ownerId)
   if(!alias||alias.revision!==actual.showcaseRevision||!(await leerMuestraPersonalPublica(alias.alias))||!matchesNativeMirror(actual.productId,actual.url,await leerEspejoWhopPublico()))return {status:422}
   if((await rows(db,e.ownerId)).some(x=>x.productId!==actual.productId&&x.showcaseRevision===actual.showcaseRevision&&(x.state==='pendiente'||x.state==='aprobada')&&nativeLinkCode(x.url)!==nativeLinkCode(actual.url)))return {status:409}
  }
  const n=actual.revision+1,r=await db.from('whop_personal_native_links').update({state:e.decision,revision:n,reviewed_by:actor,reviewed_at:new Date().toISOString()}).eq('owner_id',e.ownerId).eq('product_id',e.productId).eq('revision',e.expected).eq('state','pendiente')
  if(r.error)return {status:r.error.code==='23505'?409:503}
  const saved=await read(db,e.ownerId,e.productId)
  return saved?.revision===n&&saved.state===e.decision&&saved.url===actual.url&&saved.showcaseRevision===actual.showcaseRevision?{status:200,link:saved}:{status:409}
 }catch{return {status:503}}
}
/** Public URL mapping only, no owner identity exposed, no direct generic checkout fallback. */
export async function leerEnlacesNativosPublicos(alias:string):Promise<Record<string,string>>{
 if(!nativeLinksEnabled()||!aliasCatalogoPersonal(alias))return {}
 try{
  const db=createAdminClient(),r=await db.from('catalogo_personal_aliases').select('owner_id').eq('slug',alias).eq('muestra_publica',true).maybeSingle()
  const id=r.data?.owner_id
  if(r.error||!idReto(id)||esCuentaPrueba(id)&&!permitePilotoComercialPrueba(id))return {}
  const a=await aliasActual(db,id)
  if(!a||a.alias!==alias||!(await leerMuestraPersonalPublica(alias)))return {}
  const [links,mirror]=await Promise.all([rows(db,id),leerEspejoWhopPublico()])
  const [after,again,publica]=await Promise.all([aliasActual(db,id),rows(db,id),leerMuestraPersonalPublica(alias)])
  if(!after||after.alias!==alias||after.revision!==a.revision||!publica||JSON.stringify(links)!==JSON.stringify(again))return {}
  return projectNativeLinks(again,mirror,a.revision)
 }catch{return {}}
}
