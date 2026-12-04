import 'server-only'
import {createHash} from 'node:crypto'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {leerMiAfiliacionReto} from './reto-affiliate-gate-server'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {idReto,versionReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {normalizarPruebaUsd} from './ranking-usd-server' // image validation only, no legacy financial data
import {hashReferenciaNegocioReto,comprobarLecturaFinancieraWhopReto} from './reto-business-server'
import {clavePruebaNegocioReto,monedaReto,resumirNegocioReto,RETO_BUSINESS_MAX_MINOR,RETO_BUSINESS_MAX_PROOF,NOMBRES_PLATAFORMA_RETO,RETO_MOTIVOS_REVISION_PROVEEDOR,motivoRechazoReto,type RetoMotivoRevisionProveedor,type VentaReto,type NegocioReto} from './reto-business'

const bucket='resultados',table='reto_business_sales'
const fields='id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,commission_currency,claimed_commission_minor,receipt_digest,proof_key,state,revision,submitted_at'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
export const ventasRetoJson=(value:unknown,status=200)=>Response.json(value,{status,headers})
const enabled=()=>process.env.SOCIAS_RETO_BUSINESS_ENABLED==='true'&&process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY==='true'
export async function autorizarVentasReto(scope:'own'|'admin'|'proof'='own'){
 if(!enabled())return {error:ventasRetoJson({error:'Ventas no disponibles.'},404)} as const
 try{
  const session=await createClient(),a=await session.auth.getUser(),user=a.data.user
  if(a.error||!user||user.is_anonymous||!user.email||!user.email_confirmed_at||!idReto(user.id))return {error:ventasRetoJson({error:'Iniciá sesión nuevamente.'},401)} as const
  const p=await session.from('perfiles').select('id,rol,estado').eq('id',user.id).maybeSingle()
  if(p.error||p.data?.id!==user.id)return {error:ventasRetoJson({error:'No pudimos comprobar tu acceso.'},503)} as const
  const admin=p.data.rol==='admin',test=esCuentaPrueba(user.id)
  if(p.data.estado!=='activa'||scope==='admin'&&!admin||scope==='own'&&admin||!admin&&p.data.rol!=='alumna')return {error:ventasRetoJson({error:'Acceso no disponible.'},403)} as const
  if(!admin&&!retoExperienciaNuevaPara(user.id))return {error:ventasRetoJson({error:'Acceso no disponible.'},403)} as const
  if(!admin&&(test&&!permitePilotoComercialPrueba(user.id)||(await leerMiAfiliacionReto()).estado!=='verificada'))return {error:ventasRetoJson({error:'Completá la conexión de tu cuenta para registrar ventas.'},403)} as const
  if(!isAdminSupabaseConfigured())return {error:ventasRetoJson({error:'Servicio no disponible.'},503)} as const
  return {user,admin,test,db:createAdminClient()} as const
 }catch{return {error:ventasRetoJson({error:'No pudimos comprobar tu acceso.'},503)} as const}
}
export type AuthVentasReto=Exclude<Awaited<ReturnType<typeof autorizarVentasReto>>,{error:Response}>
export async function leerVentaReto(auth:AuthVentasReto,id:string){
 const q=auth.db.from(table).select(fields).eq('id',id),r=await (auth.admin?q:q.eq('owner_id',auth.user.id)).maybeSingle()
 if(r.error)throw Error('Sale unavailable')
 if(r.data&&!auth.admin&&r.data.owner_id!==auth.user.id)throw Error('Wrong owner')
 if(r.data&&!retoExperienciaNuevaPara(r.data.owner_id))return null
 return r.data as Record<string,unknown>|null
}
const minor=(x:unknown,zero=false)=>{const n=Number(x);return (typeof x==='number'||typeof x==='string'&&/^\d{1,12}$/.test(x))&&Number.isSafeInteger(n)&&n>=(zero?0:1)&&n<=RETO_BUSINESS_MAX_MINOR?n:null}
function dto(row:Record<string,unknown>,credit:Record<string,unknown>|undefined,nombre?:string,review?:RetoMotivoRevisionProveedor):VentaReto{
 const gross=minor(row.claimed_gross_minor),commission=row.claimed_commission_minor===null?null:minor(row.claimed_commission_minor,true)
 if(!idReto(row.id)||!idReto(row.owner_id)||!['manual','whop'].includes(String(row.origin))||typeof row.is_test!=='boolean'||row.is_test!==esCuentaPrueba(row.owner_id)||!Object.hasOwn(NOMBRES_PLATAFORMA_RETO,String(row.provider))||!monedaReto(row.gross_currency)||gross===null||!versionReto(row.revision)||!['pending','approved','rejected','reversed'].includes(String(row.state))||typeof row.sale_date!=='string'||!/^2026-12-\d{2}$/.test(row.sale_date)||typeof row.submitted_at!=='string'||!Number.isFinite(Date.parse(row.submitted_at))||(row.commission_currency===null)!==(row.claimed_commission_minor===null)||row.commission_currency!==null&&(!monedaReto(row.commission_currency)||commission===null))throw Error('Invalid sale')
 let verifiedGross:number|null=null,verifiedCommission:number|null=null,verifiedCurrency:VentaReto['verifiedCommissionCurrency']=null
 if(!review&&(row.state==='approved'||row.state==='reversed')){
  if(!credit||credit.sale_id!==row.id||credit.owner_id!==row.owner_id||credit.kind!=='credit'||typeof credit.commission_known!=='boolean')throw Error('Missing credit')
  verifiedGross=minor(row.gross_currency==='ARS'?credit.gross_ars_minor:credit.gross_usd_minor)
  if(verifiedGross===null)throw Error('Invalid credit')
  if(credit.commission_known){if(!monedaReto(credit.commission_currency))throw Error('Invalid commission currency');verifiedCurrency=credit.commission_currency;verifiedCommission=minor(verifiedCurrency==='ARS'?credit.commission_ars_minor:credit.commission_usd_minor,true);if(verifiedCommission===null)throw Error('Invalid commission')}
 }
 return {id:row.id,provider:row.provider as VentaReto['provider'],origin:row.origin as VentaReto['origin'],saleDate:row.sale_date,currency:row.gross_currency,grossMinor:gross,commissionCurrency:row.commission_currency as VentaReto['commissionCurrency'],commissionMinor:commission,state:row.state as VentaReto['state'],revision:row.revision,isTest:row.is_test,submittedAt:row.submitted_at,verifiedGrossMinor:verifiedGross,verifiedCommissionCurrency:verifiedCurrency,verifiedCommissionMinor:verifiedCommission,...(nombre?{nombre}: {}),...(review?{providerReview:true as const,...(nombre?{providerReviewReason:review}:{})}:{})}
}
export async function proyectarVentasReto(auth:AuthVentasReto,rows:Record<string,unknown>[]):Promise<VentaReto[]>{
 const ids=rows.map(r=>r.id)
 if(rows.some(r=>!retoExperienciaNuevaPara(r.owner_id))||ids.some(id=>!idReto(id))||new Set(ids).size!==ids.length||!auth.admin&&rows.some(r=>r.owner_id!==auth.user.id))throw Error('Invalid history')
 const credits=new Map<string,Record<string,unknown>>(),names=new Map<string,string>()
 for(let i=0;i<ids.length;i+=100){
  const part=ids.slice(i,i+100),q=auth.db.from('reto_business_ledger').select('sale_id,owner_id,kind,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency',{count:'exact'}).in('sale_id',part).eq('kind','credit'),r=await (auth.admin?q:q.eq('owner_id',auth.user.id))
  if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)throw Error('Incomplete ledger')
  for(const row of r.data){if(!part.includes(row.sale_id)||credits.has(row.sale_id))throw Error('Invalid ledger');credits.set(row.sale_id,row)}
 }
 if(auth.admin){const owners=[...new Set(rows.map(r=>String(r.owner_id)))];for(let i=0;i<owners.length;i+=100){const part=owners.slice(i,i+100),r=await auth.db.from('perfiles').select('id,nombre').in('id',part);if(r.error||!Array.isArray(r.data)||r.data.length!==part.length)throw Error('Incomplete accounts');for(const p of r.data){if(!part.includes(p.id)||names.has(p.id))throw Error('Invalid account');names.set(p.id,typeof p.nombre==='string'&&p.nombre.trim()?p.nombre.trim().slice(0,120):'Alumna')}}}
 // Fetch only the exact rejected manual IDs already authorized above. Never
 // return a reviewer ID, proof key, reason from unrelated sales, or account.
 const rejected=new Map<string,Record<string,unknown>>(rows.filter(row=>row.origin==='manual'&&row.state==='rejected').map(row=>[String(row.id),row]))
 const rejectedIds=[...rejected.keys()],motivos=new Map<string,string|null>()
 for(let i=0;i<rejectedIds.length;i+=100){
  const part=rejectedIds.slice(i,i+100),r=await auth.db.from('reto_business_reviews').select('sale_id,revision,rejection_reason',{count:'exact'}).in('sale_id',part).eq('origin','manual').eq('action','rejected')
  if(r.error||!Array.isArray(r.data)||r.count!==part.length||r.data.length!==part.length)throw Error('Incomplete review')
  for(const x of r.data){
   if(!part.includes(x?.sale_id)||motivos.has(x.sale_id)||x.revision!==rejected.get(x.sale_id)?.revision)throw Error('Invalid review')
   if(x.rejection_reason!==null&&motivoRechazoReto(x.rejection_reason)!==x.rejection_reason)throw Error('Invalid review reason')
   motivos.set(x.sale_id,x.rejection_reason)
  }
 }
 const reviews=new Map<string,RetoMotivoRevisionProveedor|'clear'>()
 // Exact private RPC only for provider-origin sale IDs already authorized by
 // the existing own/admin history. Unknown schema or incomplete read fails.
 const whopIds=rows.filter(row=>row.origin==='whop').map(row=>String(row.id))
 for(let i=0;i<whopIds.length;i+=100){
  const part=whopIds.slice(i,i+100),r=await auth.db.rpc('reto_whop_sales_review_flags',{p_sale_ids:part,p_owner:auth.admin?null:auth.user.id})
  if(r.error||!Array.isArray(r.data)||r.data.length!==part.length)throw Error('Incomplete provider review')
  for(const x of r.data){
   if(!part.includes(x?.sale_id)||reviews.has(x.sale_id)||!(x.reason==='clear'||(RETO_MOTIVOS_REVISION_PROVEEDOR as readonly unknown[]).includes(x.reason)))throw Error('Invalid provider review')
   reviews.set(x.sale_id,x.reason)
  }
 }

 return rows.map(row=>{
  const status=reviews.get(String(row.id))
  if(row.origin==='whop'&&!status)throw Error('Missing provider review')
  const venta=dto(row,credits.get(String(row.id)),auth.admin?names.get(String(row.owner_id)):undefined,status==='clear'?undefined:status)
  if(rejected.has(String(row.id))){
   if(!motivos.has(String(row.id)))throw Error('Missing review reason')
   venta.reviewRejectionReason=motivos.get(String(row.id))??null
  }
  return venta
 })
}
/** Source-specific recognized sale DTO. A separate privileged reader supplies
 * only exact clear recognized internal balances, never a Whop import or receipt. */
export function proyectarReconocimientoInternoReto(row:unknown,owner:string|null,nombre?:string):VentaReto|null{
 if(!row||typeof row!=='object'||Array.isArray(row))return null
 const x=row as Record<string,unknown>
 if(Object.keys(x).sort().join(',')!=='commission_usd_minor,declared_at,gross_ars_minor,id,owner_id,paid_at,provider_gross_usd_minor,sale_date'||!idReto(x.id)||!idReto(x.owner_id)||owner!==null&&x.owner_id!==owner||esCuentaPrueba(x.owner_id)||!retoExperienciaNuevaPara(x.owner_id)||typeof x.sale_date!=='string'||!/^2026-12-\d{2}$/.test(x.sale_date)||typeof x.declared_at!=='string'||!Number.isFinite(Date.parse(x.declared_at))||typeof x.paid_at!=='string'||!Number.isFinite(Date.parse(x.paid_at)))return null
 const gross=minor(x.gross_ars_minor),commission=minor(x.commission_usd_minor),whopUSD=x.provider_gross_usd_minor===null?null:minor(x.provider_gross_usd_minor);if(gross===null||commission===null||x.provider_gross_usd_minor!==null&&whopUSD===null)return null
 return {id:x.id,provider:'whop',origin:'internal',saleDate:x.sale_date,currency:'ARS',grossMinor:gross,commissionCurrency:'USD',commissionMinor:commission,state:'approved',revision:1,isTest:false,submittedAt:x.declared_at,verifiedGrossMinor:gross,verifiedCommissionCurrency:'USD',verifiedCommissionMinor:commission,internalPaidAt:new Date(x.paid_at).toISOString(),internalGrossWhopUSDMinor:whopUSD,...(nombre?{nombre}:{})}
}
async function leerReconocimientosReto(auth:AuthVentasReto):Promise<VentaReto[]>{
 if(auth.test)return []
 const session=await createClient(),q=await session.auth.getClaims(),claims=q.data?.claims
 if(q.error||claims?.sub!==auth.user.id||!idReto(claims.session_id))throw Error('Invalid recognition session')
 const r=await auth.db.rpc('leer_reto_reconocimientos_internos',{p_actor:auth.user.id,p_session:claims.session_id,p_role:auth.admin?'admin':'alumna'},{count:'exact'}).limit(500)
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)throw Error('Incomplete internal recognition')
 const names=new Map<string,string>(),ids=new Set<string>()
 if(auth.admin){const owners=[...new Set(r.data.map(x=>x.owner_id))];if(owners.some(x=>!idReto(x)))throw Error('Invalid owner');for(let i=0;i<owners.length;i+=100){const part=owners.slice(i,i+100),r2=await auth.db.from('perfiles').select('id,nombre').in('id',part);if(r2.error||!Array.isArray(r2.data)||r2.data.length!==part.length)throw Error('Incomplete accounts');for(const p of r2.data){if(!part.includes(p.id)||names.has(p.id))throw Error('Invalid account');names.set(p.id,typeof p.nombre==='string'&&p.nombre.trim()?p.nombre.trim().slice(0,120):'Alumna')}}}
 return r.data.map(row=>{const dto=proyectarReconocimientoInternoReto(row,auth.admin?null:auth.user.id,auth.admin?names.get(row.owner_id):undefined);if(!dto||ids.has(dto.id))throw Error('Invalid internal recognition');ids.add(dto.id);return dto})
}
export async function leerVentasReto(auth:AuthVentasReto){
 const q=auth.db.from(table).select(fields,{count:'exact'}).order('submitted_at',{ascending:false}).order('id').limit(1000),r=await (auth.admin?q:q.eq('owner_id',auth.user.id))
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)throw Error('Incomplete history')
 const [ventas,reconocimientos]=await Promise.all([proyectarVentasReto(auth,r.data.filter(row=>retoExperienciaNuevaPara(row.owner_id))),leerReconocimientosReto(auth)])
 const ids=new Set(ventas.map(v=>v.id));if(ventas.length+reconocimientos.length>1000||reconocimientos.some(v=>ids.has(v.id)))throw Error('Incomplete history')
 return [...ventas,...reconocimientos].sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt)||a.id.localeCompare(b.id))
}
export async function leerDesgloseReto(auth:AuthVentasReto):Promise<{plataforma:string;negocio:NegocioReto}[]>{
 if(auth.admin)throw Error('Own summary only')
 if(!await comprobarLecturaFinancieraWhopReto(auth.db))throw Error('Financial projection unavailable')
 const r=await auth.db.rpc('reto_business_platform_totals',{p_owner:auth.user.id,p_test:auth.test})
 if(r.error||!Array.isArray(r.data)||r.data.length>4)throw Error('Summary unavailable')
 const seen=new Set<string>()
 return r.data.map((row:Record<string,unknown>)=>{if(typeof row.provider!=='string'||!Object.hasOwn(NOMBRES_PLATAFORMA_RETO,row.provider)||seen.has(row.provider))throw Error('Invalid source');seen.add(row.provider);const negocio=resumirNegocioReto(row);if(!negocio)throw Error('Invalid totals');return {plataforma:NOMBRES_PLATAFORMA_RETO[row.provider as keyof typeof NOMBRES_PLATAFORMA_RETO],negocio}})
}
export function coincideEnvioReto(row:Record<string,unknown>,expected:Record<string,unknown>){return Object.entries(expected).every(([k,v])=>row[k]===v||['claimed_gross_minor','claimed_commission_minor'].includes(k)&&v!==null&&row[k]!==null&&(typeof row[k]==='string'||typeof row[k]==='number')&&Number(row[k])===v)}
export async function prepararPruebaReto(provider:string,reference:string,bytes:Uint8Array,mime:string){
 const normalized=await normalizarPruebaUsd(bytes,mime)
 // Digest the exact canonical private image, so metadata-only variants cannot
 // reserve separate receipt identities for the same rendered evidence.
 return {normalized,referenceDigest:hashReferenciaNegocioReto(provider,reference),receiptDigest:createHash('sha256').update(normalized).digest('hex')}
}
export async function abrirPruebaReto(auth:AuthVentasReto,id:string){
 const row=await leerVentaReto(auth,id)
 if(!row||typeof row.owner_id!=='string'||typeof row.receipt_digest!=='string'||row.proof_key!==clavePruebaNegocioReto(row.owner_id,id,row.receipt_digest))return ventasRetoJson({error:'Comprobante no disponible.'},404)
 const r=await auth.db.storage.from(bucket).download(String(row.proof_key)),file=r.data
 if(r.error||!file||file.size<=0||file.size>RETO_BUSINESS_MAX_PROOF||file.type!=='image/webp')return ventasRetoJson({error:'No pudimos abrir el comprobante.'},503)
 return new Response(file,{headers:{...headers,'Content-Type':'image/webp','Content-Disposition':'inline; filename="comprobante.webp"','Content-Security-Policy':"default-src 'none'; sandbox"}})
}
