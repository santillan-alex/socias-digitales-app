import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop,leerAcotado } from './whop-connection-server'
const PRODUCT='prod_CJ3s5vm0KsCRr',VARIANT='plan_psM8j7IyE5QqG',SLUG='cartera-michael-kors-jet-set-negra',USERNAME='lucassion'
const VERSION='2026-11-30',SIZE=5,MAX=20
type Env=Record<string,string|undefined>
type Estado='deshabilitado'|'cuenta_no_verificada'|'no_autorizado'|'sin_permiso'|'limite'|'producto_no_confirmado'|'incompleto'|'sin_coincidencia'|'coincidencia_activa'|'error'
const resultado=(estado:Estado)=>({estado,atribucionComprobada:false as const})
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
export const diagnosticoLucasHabilitado=(env:Env=process.env)=>env.SOCIAS_WHOP_LUCAS_DIAGNOSTIC_ENABLED==='true'
/** Fixed operator-only read: no customer data, no code proof, no provider writes. */
export async function comprobarAfiliacionLucas(env:Env=process.env,transporte:typeof fetch=fetch){
 if(!diagnosticoLucasHabilitado(env))return resultado('deshabilitado')
 try{
  const cuenta=await comprobarConexionWhop(env,transporte)
  if(cuenta.estado==='no_autorizado'||cuenta.estado==='sin_permiso'||cuenta.estado==='limite')return resultado(cuenta.estado)
  const token=env.WHOP_API_KEY
  if(cuenta.estado!=='verificado'||cuenta.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!token)return resultado('cuenta_no_verificada')
  const deadline=AbortSignal.timeout(30000)
  const consultar=async(url:URL)=>{
   const r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+token,'Api-Version-Date':VERSION,Accept:'application/json'}})
   if(!r.ok){void r.body?.cancel().catch(()=>{});return {error:r.status===401?'no_autorizado':r.status===403?'sin_permiso':r.status===429?'limite':'error'} as const}
   return {value:await leerAcotado(r)} as const
  }
  const product=await consultar(new URL('https://api.whop.com/api/v1/products/'+PRODUCT))
  if(product.error)return resultado(product.error)
  const p=obj(product.value),account=obj(p?.account),v=obj(p?.default_variant)
  if(!p||p.id!==PRODUCT||p.route!==SLUG||p.visibility!=='visible'||account?.id!==WHOP_EXPECTED_BUSINESS||account.route!=='mujerblack'||v?.id!==VARIANT||v.visibility!=='visible'||v.billing_type!=='one_time')return resultado('producto_no_confirmado')
  let cursor:string|null=null,total:number|null=null,count=0,matches=0
  const cursors=new Set<string>(),ids=new Set<string>()
  for(let i=0;i<MAX;i++){
   const endpoint=new URL('https://api.whop.com/api/v1/product_affiliates')
   endpoint.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS)
   endpoint.searchParams.set('query',USERNAME)
   endpoint.searchParams.append('product_ids',PRODUCT)
   endpoint.searchParams.set('status','active')
   endpoint.searchParams.set('first',String(SIZE))
   if(cursor)endpoint.searchParams.set('after',cursor)
   const response=await consultar(endpoint)
   if(response.error)return resultado(response.error)
   const root=obj(response.value),page=obj(root?.page_info)
   if(!root||!page||!Array.isArray(root.data)||root.data.length>SIZE||typeof page.has_next_page!=='boolean'||typeof root.total_count!=='number'||!Number.isSafeInteger(root.total_count)||root.total_count<0||root.total_count>SIZE*MAX||total!==null&&total!==root.total_count)return resultado('incompleto')
   total=root.total_count
   for(const raw of root.data){
    const row=obj(raw),user=obj(row?.user),prod=obj(row?.product)
    if(!row||!user||!prod||row.status!=='active'||prod.id!==PRODUCT||typeof row.id!=='string'||!/^apaf_[A-Za-z0-9]{1,80}$/.test(row.id)||ids.has(row.id)||typeof user.id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(user.id)||typeof user.username!=='string'||!(/^[A-Za-z0-9-]{1,80}$/).test(user.username))return resultado('incompleto')
    ids.add(row.id);count++
    if(user.username===USERNAME)matches++
   }
   if(!page.has_next_page)return count===total&&matches<=1?resultado(matches===1?'coincidencia_activa':'sin_coincidencia'):resultado('incompleto')
   if(!root.data.length||typeof page.end_cursor!=='string'||page.end_cursor.length===0||page.end_cursor.length>512||/[\u0000-\u001f\u007f]/.test(page.end_cursor)||page.end_cursor.includes(token)||cursors.has(page.end_cursor))return resultado('incompleto')
   cursor=page.end_cursor;cursors.add(cursor)
  }
  return resultado('incompleto')
 }catch{return resultado('error')}
}
