import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { esPagoInternoWhop,esProductoInternoWhop,proyectarPedidoWhop, type OrderDto, type PhysicalProduct } from './whop-orders'
import {createAdminClient} from './supabase/admin'
import {mirrorSnapshot,WHOP_MIRROR_KEY} from './whop-public-catalog'
type Env = Record<string, string | undefined>
type Estado = 'lista' | 'deshabilitado' | 'sin_configurar' | 'sin_permiso' | 'incompleto' | 'error'
type Resultado = { estado: Estado; pedidos: OrderDto[]; sinClasificar: number; pruebasOmitidas:number; consultadoEn: string }
export const pedidosWhopHabilitados=(env: Env=process.env)=>env.VERCEL_ENV==='production'&&env.SOCIAS_WHOP_PEDIDOS_ENABLED==='true'
export function leerMapaFisico(raw: string|undefined): PhysicalProduct[]|null {
 // Trusted admin-maintained immutable mapping. Never classify by a product name, billing address or price.
 if (!raw || raw.length>25000) return null
 try {
  const v:unknown=JSON.parse(raw)
  if(!Array.isArray(v)||!v.length||v.length>300||!v.every(r=>r&&typeof r==='object'&&Object.keys(r).sort().join(',')==='productId,variantId'&&/^prod_[a-zA-Z0-9]{1,80}$/.test(r.productId)&&/^plan_[a-zA-Z0-9]{1,80}$/.test(r.variantId)))return null
  return new Set(v.map(r=>r.variantId)).size===v.length?v:null
 } catch { return null }
}
type DB=ReturnType<typeof createAdminClient>
/** Exact physical pairs: the approved commercial catalogue plus the legacy
 * explicit allowlist. A malformed source never grants new physical access. */
export async function leerMapaFisicoActual(env:Env=process.env,db?:DB):Promise<PhysicalProduct[]|null>{
 const base=leerMapaFisico(env.SOCIAS_WHOP_PRODUCTOS_FISICOS)
 if(env.SOCIAS_WHOP_PRODUCTOS_FISICOS&&!base)return null
 let mirror:PhysicalProduct[]=[]
 try{
  const r=await (db??createAdminClient()).from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
  const parsed=r.error?null:mirrorSnapshot(r.data)
  if(parsed?.publico.estado==='lista'&&Array.isArray(r.data?.items)){
   const rows=r.data.items as {productId:string;variantId:string;title:string}[]
   if(!rows.some(x=>esProductoInternoWhop(x.productId)))mirror=rows.map(x=>({productId:x.productId,variantId:x.variantId,title:x.title}))
  }
 }catch{/* exact explicit allowlist remains safe, unknown payments stay unclassified */}
 const porVariante=new Map<string,PhysicalProduct>()
 for(const item of [...(base??[]),...mirror]){
  const prev=porVariante.get(item.variantId)
  if(prev&&prev.productId!==item.productId)return null
  porVariante.set(item.variantId,item)
 }
 return porVariante.size>0&&porVariante.size<=300?[...porVariante.values()]:null
}
async function leerPagosPrueba():Promise<Set<string>|null>{
 try{
  const r=await createAdminClient().from('reto_whop_sales_imports').select('payment_id').eq('is_test',true).limit(101)
  if(r.error||!Array.isArray(r.data)||r.data.length>100||!r.data.every(x=>x&&typeof x.payment_id==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x.payment_id)))return null
  return new Set(r.data.map(x=>x.payment_id as string))
}catch{return null}
}
const result=(estado:Estado,pedidos:OrderDto[]=[],sinClasificar=0,pruebasOmitidas=0):Resultado=>({estado,pedidos,sinClasificar,pruebasOmitidas,consultadoEn:new Date().toISOString()})
export async function leerPedidosWhop(env:Env=process.env,transporte:typeof fetch=fetch,ahora=new Date()):Promise<Resultado>{
 if(!pedidosWhopHabilitados(env))return result('deshabilitado')
 const mapa=await leerMapaFisicoActual(env)
 if(!mapa)return result('sin_configurar')
 try {
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return result('sin_permiso')
  const since=new Date(ahora.getTime()-7*86400000).toISOString(),until=ahora.toISOString()
  const deadline=AbortSignal.timeout(30000),ids=new Set<string>(),cursors=new Set<string>(),pedidos:OrderDto[]=[]
  let cursor:string|null=null,unknown=0,pruebas=0,total:number|null=null
  const testPayments=await leerPagosPrueba()
  if(!testPayments)return result('incompleto')
  for(let n=0;n<12;n++){
   const url=new URL('https://api.whop.com/api/v1/payments')
   for(const [k,v] of Object.entries({account_id:WHOP_EXPECTED_BUSINESS,mode:'account_sales',status:'paid',created_after:since,created_before:until,order:'created_at',direction:'desc',first:'5',include_total_count:'true'}))url.searchParams.set(k,v)
   if(cursor)url.searchParams.set('after',cursor)
   const r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-11-30',Accept:'application/json'}})
   if(!r.ok){void r.body?.cancel().catch(()=>{});return result(r.status===401||r.status===403?'sin_permiso':'error')}
   const f=await leerAcotado(r) as {data?:unknown;page_info?:{has_next_page?:boolean;end_cursor?:unknown;total_count?:unknown;total_count_capped?:unknown}}
   if(!f||!Array.isArray(f.data)||f.data.length>5||typeof f.page_info?.has_next_page!=='boolean')return result('incompleto')
   const page=f.page_info
   if(page.total_count_capped===false&&typeof page.total_count==='number'&&Number.isSafeInteger(page.total_count)&&page.total_count>=0){ if(total!==null&&total!==page.total_count||page.total_count>60)return result('incompleto');total=page.total_count }
   for(const raw of f.data){
    if(!raw||typeof raw!=='object'||raw.account_id!==WHOP_EXPECTED_BUSINESS||typeof raw.id!=='string'||!/^pay_[A-Za-z0-9]{1,80}$/.test(raw.id)||ids.has(raw.id))return result('incompleto')
    ids.add(raw.id)
    if(esPagoInternoWhop(raw,mapa,testPayments)){pruebas++;continue}
    const dto=proyectarPedidoWhop(raw,mapa)
    if(dto)pedidos.push(dto);else unknown++
   }
   if(!page.has_next_page)return total!==null&&total!==ids.size?result('incompleto'):result('lista',pedidos,unknown,pruebas)
   if(typeof page.end_cursor!=='string'||page.end_cursor.length>512||!page.end_cursor||/[\x00-\x1f]/.test(page.end_cursor)||cursors.has(page.end_cursor)||f.data.length===0)return result('incompleto')
   cursor=page.end_cursor;cursors.add(cursor)
  }
  return result('incompleto')
 }catch{return result('error')}
}

/** Exact fixed-account GET; it is the only provider check used to record a
 * manual status, and never changes or creates a provider operation. */
export async function leerPedidoWhopPorId(paymentId:string,env:Env=process.env,transporte:typeof fetch=fetch):Promise<{estado:'lista';pedido:OrderDto}|{estado:'deshabilitado'|'sin_configurar'|'sin_permiso'|'no_comprobado'|'error'}>{
 if(!pedidosWhopHabilitados(env))return {estado:'deshabilitado'}
 if(!/^pay_[A-Za-z0-9]{1,80}$/.test(paymentId))return {estado:'no_comprobado'}
 const mapa=await leerMapaFisicoActual(env)
 if(!mapa)return {estado:'sin_configurar'}
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return {estado:'sin_permiso'}
  const r=await transporte('https://api.whop.com/api/v1/payments/'+paymentId,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-11-30',Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {estado:r.status===401||r.status===403?'sin_permiso':r.status===404?'no_comprobado':'error'}}
  const raw=await leerAcotado(r)
  const testPayments=await leerPagosPrueba()
  if(!testPayments)return {estado:'error'}
  if(esPagoInternoWhop(raw,mapa,testPayments))return {estado:'no_comprobado'}
  const p=proyectarPedidoWhop(raw,mapa,true)
  return p?.paymentId===paymentId?{estado:'lista',pedido:p}:{estado:'no_comprobado'}
 }catch{return {estado:'error'}}
}
