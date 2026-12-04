import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop,leerAcotado } from './whop-connection-server'
import { WHOP_PRODUCT_VERSION } from './whop-catalog-probe'
import { INVENTORY_PAGE_SIZE,INVENTORY_MAX_PAGES,INVENTORY_MAX_ROWS,diagnosticarPaginaInventario,type InventoryResult,type InventoryState,type InventoryRow } from './whop-inventory'
type Env=Record<string,string|undefined>
export const inventarioWhopHabilitado=(env:Env=process.env)=>env.SOCIAS_WHOP_INVENTARIO_PREVIEW_ENABLED==='true'
function result(estado:InventoryState,productos:InventoryRow[]=[]):InventoryResult{return{estado,productos,cuenta:WHOP_EXPECTED_BUSINESS,consultadoEn:new Date().toISOString()}}
export async function leerInventarioWhop(env:Env=process.env,transporte:typeof fetch=fetch):Promise<InventoryResult>{
 if(!inventarioWhopHabilitado(env))return result('deshabilitado')
 try{
  const deadline=AbortSignal.timeout(33000)
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado==='no_autorizado'||identity.estado==='sin_permiso'||identity.estado==='limite')return result(identity.estado)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return result('cuenta_no_verificada')
  const token=env.WHOP_API_KEY
  if(!token)return result('cuenta_no_verificada')
  const rows:InventoryRow[]=[],ids=new Set<string>(),variants=new Set<string>(),cursors=new Set<string>()
  let next:string|null=null,total:number|null=null
  for(let page=0;page<INVENTORY_MAX_PAGES;page++){
   if(deadline.aborted)return result('incompleto')
   const url=new URL('https://api.whop.com/api/v1/products')
   url.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS)
   url.searchParams.set('visibilities','visible')
   url.searchParams.set('first',String(INVENTORY_PAGE_SIZE))
   url.searchParams.set('include_total_count','true')
   if(next)url.searchParams.set('after',next)
   let r:Response
   try{r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+token,'Api-Version-Date':WHOP_PRODUCT_VERSION,Accept:'application/json'}})}catch{return result('transporte')}
   if(!r.ok){void r.body?.cancel().catch(()=>{});return result(r.status===401?'no_autorizado':r.status===403?'sin_permiso':r.status===429?'limite':r.status>=500?'proveedor_no_disponible':r.status>=400&&r.status<500?'solicitud_rechazada':'respuesta_invalida')}
   let value:unknown
   try{value=await leerAcotado(r)}catch{return result('respuesta_invalida')}
   const diagnostic=diagnosticarPaginaInventario(value,token)
   if('error' in diagnostic)return result(diagnostic.error)
   const p=diagnostic.pagina
   if(p.total!==null){if(total!==null&&total!==p.total)return result('incompleto');total=p.total;if(total>INVENTORY_MAX_ROWS)return result('incompleto')}
   for(const row of p.rows){if(ids.has(row.productoId)||row.varianteId&&variants.has(row.varianteId))return result('incompleto');ids.add(row.productoId);if(row.varianteId)variants.add(row.varianteId);rows.push(row)}
   if(!p.next)return total!==null&&total!==rows.length?result('incompleto'):result('lista',rows)
   if(cursors.has(p.next))return result('incompleto')
   cursors.add(p.next);next=p.next
  }
  return result('incompleto')
 }catch{return result('error')}
}
