import 'server-only'
import { createHash } from 'node:crypto'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { createAdminClient,isAdminSupabaseConfigured } from './supabase/admin'
import { esCuentaPrueba } from './test-accounts'
import { participaRankingGeneral,rankingGeneralHabilitado } from './ranking-general'
import { rankingUsdHabilitado,RANKING_USD_MAX_PROOF,RANKING_USD_BUCKET,clavePruebaRankingUsd,estadoRankingUsd,esVentaRankingUsd,type VentaRankingUsd } from './ranking-usd'

export const habilitarRankingUsd=()=>rankingGeneralHabilitado(process.env.SOCIAS_RANKING_GENERAL_ENABLED)&&rankingUsdHabilitado(process.env.SOCIAS_RANKING_USD_ENABLED)
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
export const rankingUsdJson=(value:unknown,status=200)=>Response.json(value,{status,headers})
export async function autorizarRankingUsd(){
 if(!habilitarRankingUsd())return {error:rankingUsdJson({error:'Ranking no disponible.'},404)} as const
 try{
  const supabase=await createClient()
  const {data:{user},error}=await supabase.auth.getUser()
  if(error||!user||user.is_anonymous)return {error:rankingUsdJson({error:'Iniciá sesión.'},401)} as const
  if(esCuentaPrueba(user.id))return {error:rankingUsdJson({error:'Acceso no disponible.'},403)} as const
  const perfil=await supabase.from('perfiles').select('id,rol,estado,tipo_usuario,desafio_socias_habilitada,desafio_socias_estado,socias_farmaci_habilitada').eq('id',user.id).maybeSingle()
  if(perfil.error||!perfil.data||perfil.data.id!==user.id)return {error:rankingUsdJson({error:'No pudimos comprobar tu acceso.'},503)} as const
  if(perfil.data.estado!=='activa')return {error:rankingUsdJson({error:'Acceso no disponible.'},403)} as const
  const admin=perfil.data.rol==='admin'
  if(!admin){
   const [afiliadas,reto]=await Promise.all([
    supabase.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',user.id).maybeSingle(),
    supabase.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',user.id).maybeSingle(),
   ])
   if(afiliadas.error||reto.error||afiliadas.data&&afiliadas.data.usuaria_id!==user.id||reto.data&&reto.data.usuaria_id!==user.id)return {error:rankingUsdJson({error:'No pudimos comprobar tu acceso.'},503)} as const
   if(!participaRankingGeneral(perfil.data,new Set(afiliadas.data?.habilitada===true?[user.id]:[]),new Set(reto.data?.estado==='aprobada'?[user.id]:[])))return {error:rankingUsdJson({error:'Acceso no disponible.'},403)} as const
  }
  if(!isAdminSupabaseConfigured())return {error:rankingUsdJson({error:'Servicio no disponible.'},503)} as const
  return {user,admin,db:createAdminClient()} as const
 }catch(e){unstable_rethrow(e);return {error:rankingUsdJson({error:'No pudimos comprobar tu acceso.'},503)} as const}
}
export type AuthRankingUsd=Exclude<Awaited<ReturnType<typeof autorizarRankingUsd>>,{error:Response}>
export function resumenVentaUsd(row:Record<string,unknown>,nombre?:string):VentaRankingUsd|null{
 const value={id:row.id,issuer:row.issuer,commission_date:row.commission_date,claimed_usd_cents:Number(row.claimed_usd_cents),verified_usd_cents:row.verified_usd_cents==null?null:Number(row.verified_usd_cents),state:row.state,submitted_at:row.submitted_at,...(nombre===undefined?{}:{nombre})}
 return esVentaRankingUsd(value)?value:null
}
export const CAMPOS_VENTA_USD='id,owner_id,issuer,commission_date,claimed_usd_cents,verified_usd_cents,state,submitted_at'
const CAMPOS_EVIDENCIA_USD=CAMPOS_VENTA_USD+',reference_digest,receipt_digest,proof_key'
export async function leerVentaUsd(auth:AuthRankingUsd,id:string,detalle=false){
 const result=await auth.db.from('ranking_usd_commissions').select(detalle?CAMPOS_EVIDENCIA_USD:CAMPOS_VENTA_USD).eq('id',id).maybeSingle()
 if(result.error)throw Error('No pudimos comprobar el estado de la venta.')
 return result.data as Record<string,unknown>|null
}
export async function leerVentasUsd(auth:AuthRankingUsd){
 const base=auth.db.from('ranking_usd_commissions').select(CAMPOS_VENTA_USD,{count:'exact'}).order('submitted_at',{ascending:false}).order('id').limit(1000)
 const {data,error,count}=await (auth.admin?base:base.eq('owner_id',auth.user.id))
 if(error||!Array.isArray(data)||count!==data.length)throw Error('No pudimos comprobar el historial completo.')
 const owners=[...new Set(data.map(row=>row.owner_id))].filter(id=>!esCuentaPrueba(id))
 if(!auth.admin&&owners.some(id=>id!==auth.user.id))throw Error('No pudimos comprobar tus ventas.')
 const nombres=new Map<string,string>()
 if(auth.admin){for(let i=0;i<owners.length;i+=100){
   const range=owners.slice(i,i+100),result=await auth.db.from('perfiles').select('id,nombre').in('id',range)
   if(result.error||!Array.isArray(result.data))throw Error('No pudimos comprobar las cuentas.')
   for(const row of result.data){if(!range.includes(row.id)||nombres.has(row.id))throw Error('No pudimos comprobar las cuentas.');nombres.set(row.id,typeof row.nombre==='string'&&row.nombre.trim()?row.nombre.trim().slice(0,120):'Afiliada')}
 }}
 const rows=data.filter(row=>!esCuentaPrueba(row.owner_id))
 const ventas=rows.map(row=>resumenVentaUsd(row,auth.admin?nombres.get(row.owner_id)||'Cuenta no disponible':undefined))
 if(ventas.some(row=>!row)||new Set(ventas.map(row=>row?.id)).size!==ventas.length)throw Error('No pudimos comprobar el historial completo.')
 return ventas as VentaRankingUsd[]
}
export function hashReferenciaRankingUsd(issuer:string,reference:string){return createHash('sha256').update(issuer+'\n'+reference).digest('hex')}
export function digestsRankingUsd(issuer:string,reference:string,bytes:Uint8Array){
 return {referenceDigest:hashReferenciaRankingUsd(issuer,reference),receiptDigest:createHash('sha256').update(bytes).digest('hex')}
}
const formats={'image/png':'png','image/jpeg':'jpeg','image/webp':'webp'} as const
export async function normalizarPruebaUsd(bytes:Uint8Array,mime:string){
 if(!bytes.length||bytes.length>RANKING_USD_MAX_PROOF||!Object.hasOwn(formats,mime))throw Error('Usá un comprobante JPG, PNG o WebP de hasta 3 MB.')
 const {default:sharp}=await import('sharp')
 const image=sharp(Buffer.from(bytes),{failOn:'warning',limitInputPixels:16_000_000,animated:false})
 const info=await image.metadata()
 if(info.format!==formats[mime as keyof typeof formats]||!info.width||!info.height||info.width*info.height>16_000_000||(info.pages??1)>1)throw Error('El comprobante no es una imagen válida.')
 // Preserve all pixels when possible; never crop receipt text. Remove EXIF/metadata.
 for(const quality of [92,86,78,70]){
  const output=await image.clone().rotate().webp({quality,effort:3}).timeout({seconds:8}).toBuffer()
  if(output.byteLength&&output.byteLength<=RANKING_USD_MAX_PROOF)return output
 }
 throw Error('Elegí un comprobante más liviano donde se lea la comisión.')
}
export function pruebaUsdValida(row:Record<string,unknown>,id:string){
 return typeof row.owner_id==='string'&&typeof row.receipt_digest==='string'&&typeof row.proof_key==='string'&&row.id===id&&clavePruebaRankingUsd(row.owner_id,id,row.receipt_digest)===row.proof_key
}
export async function abrirPruebaUsd(auth:AuthRankingUsd,id:string){
 const row=await leerVentaUsd(auth,id,true)
 if(!row||esCuentaPrueba(String(row.owner_id))||!auth.admin&&row.owner_id!==auth.user.id||!pruebaUsdValida(row,id))return rankingUsdJson({error:'Comprobante no disponible.'},404)
 const {data,error}=await auth.db.storage.from(RANKING_USD_BUCKET).download(String(row.proof_key))
 if(error||!data||data.size<=0||data.size>RANKING_USD_MAX_PROOF||data.type!=='image/webp')return rankingUsdJson({error:'No pudimos abrir el comprobante.'},503)
 return new Response(data,{headers:{...headers,'Content-Type':'image/webp','Content-Disposition':'inline; filename="comprobante.webp"'}})
}
export function coincideVentaUsd(row:Record<string,unknown>,esperado:{id:string;owner_id:string;issuer:string;commission_date:string;claimed_usd_cents:number;reference_digest:string;receipt_digest:string;proof_key:string}){
 return row.id===esperado.id&&row.owner_id===esperado.owner_id&&row.issuer===esperado.issuer&&row.commission_date===esperado.commission_date&&Number(row.claimed_usd_cents)===esperado.claimed_usd_cents&&row.reference_digest===esperado.reference_digest&&row.receipt_digest===esperado.receipt_digest&&row.proof_key===esperado.proof_key&&estadoRankingUsd(row.state)
}
