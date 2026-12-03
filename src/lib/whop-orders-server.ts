import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { proyectarPedidoWhop, type OrderDto, type PhysicalProduct } from './whop-orders'
type Env = Record<string, string | undefined>
type Estado = 'lista' | 'deshabilitado' | 'sin_configurar' | 'sin_permiso' | 'incompleto' | 'error'
type Resultado = { estado: Estado; pedidos: OrderDto[]; sinClasificar: number; consultadoEn: string }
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
const result=(estado:Estado,pedidos:OrderDto[]=[],sinClasificar=0):Resultado=>({estado,pedidos,sinClasificar,consultadoEn:new Date().toISOString()})
export async function leerPedidosWhop(env:Env=process.env,transporte:typeof fetch=fetch,ahora=new Date()):Promise<Resultado>{
 if(!pedidosWhopHabilitados(env))return result('deshabilitado')
 const mapa=leerMapaFisico(env.SOCIAS_WHOP_PRODUCTOS_FISICOS)
 if(!mapa)return result('sin_configurar')
 try {
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return result('sin_permiso')
  const since=new Date(ahora.getTime()-7*86400000).toISOString(),until=ahora.toISOString()
  const deadline=AbortSignal.timeout(30000),ids=new Set<string>(),cursors=new Set<string>(),pedidos:OrderDto[]=[]
  let cursor:string|null=null,unknown=0,total:number|null=null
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
    const dto=proyectarPedidoWhop(raw,mapa)
    if(dto)pedidos.push(dto);else unknown++
   }
   if(!page.has_next_page)return total!==null&&total!==ids.size?result('incompleto'):result('lista',pedidos,unknown)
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
 const mapa=leerMapaFisico(env.SOCIAS_WHOP_PRODUCTOS_FISICOS)
 if(!mapa)return {estado:'sin_configurar'}
 try{
  const identidad=await comprobarConexionWhop(env,transporte)
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return {estado:'sin_permiso'}
  const r=await transporte('https://api.whop.com/api/v1/payments/'+paymentId,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.WHOP_API_KEY,'Api-Version-Date':'2026-11-30',Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return {estado:r.status===401||r.status===403?'sin_permiso':r.status===404?'no_comprobado':'error'}}
  const p=proyectarPedidoWhop(await leerAcotado(r),mapa)
  return p?.paymentId===paymentId?{estado:'lista',pedido:p}:{estado:'no_comprobado'}
 }catch{return {estado:'error'}}
}
