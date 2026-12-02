import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
import {WHOP_PRODUCT_VERSION} from './whop-catalog-probe'
import {exactNativeProduct,exactNativeEnrollment,nativeLinkMatches,parseAffiliatePage,NATIVE_AFFILIATE_MAX_PAGES,NATIVE_AFFILIATE_PAGE_SIZE,type NativeAffiliateExpected,type AffiliatePage} from './whop-native-affiliate'
type Env=Record<string,string|undefined>
type State='deshabilitado'|'dato_invalido'|'cuenta_no_verificada'|'sin_permiso'|'no_autorizado'|'limite'|'error'|'incompleto'|'producto_no_confirmado'|'sin_afiliacion'|'evidencia_afiliacion'
export type NativeReviewResult={estado:State;publicacionAutorizada:false;enrollmentId:string|null}
const result=(estado:State,enrollmentId:string|null=null):NativeReviewResult=>({estado,publicacionAutorizada:false,enrollmentId})
export const nativeAffiliateReviewEnabled=(env:Env=process.env)=>env.SOCIAS_WHOP_NATIVE_AFFILIATE_REVIEW_ENABLED==='true'
/** Internal preparation only. No route or public consumer. A matching provider read proves active enrollment, NOT ownership of the affiliate code. */
export async function revisarAfiliacionNativa(e:NativeAffiliateExpected,url:unknown,env:Env=process.env,transporte:typeof fetch=fetch):Promise<NativeReviewResult>{
 if(!nativeAffiliateReviewEnabled(env))return result('deshabilitado')
 if(!nativeLinkMatches(url,e))return result('dato_invalido')
 try{
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado==='sin_permiso'||identity.estado==='no_autorizado'||identity.estado==='limite')return result(identity.estado)
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!env.WHOP_API_KEY)return result('cuenta_no_verificada')
  const token=env.WHOP_API_KEY,timeout=AbortSignal.timeout(33000)
  const get=async(address:URL,version:string)=>{
   const response=await transporte(address.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([timeout,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+token,'Api-Version-Date':version,Accept:'application/json'}})
   if(!response.ok){void response.body?.cancel().catch(()=>{});return {error:response.status===401?'no_autorizado':response.status===403?'sin_permiso':response.status===429?'limite':'error'} as const}
   return {value:await leerAcotado(response)} as const
  }
  const product=await get(new URL('https://api.whop.com/api/v1/products/'+e.productId),WHOP_PRODUCT_VERSION)
  if('error' in product&&product.error)return result(product.error)
  if(!exactNativeProduct(product.value,url,e))return result('producto_no_confirmado')
  const seen=new Set<string>(),cursors=new Set<string>(),all:AffiliatePage['rows']=[]
  let next:string|null=null,total:number|null=null
  for(let i=0;i<NATIVE_AFFILIATE_MAX_PAGES;i++){
   const address=new URL('https://api.whop.com/api/v1/product_affiliates')
   address.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS)
   address.searchParams.set('query',e.username)
   // Official endpoint's filter is a prefix search. Exact identity/product is checked locally.
   // No member email read/search, no caller URL request, and no writes.
   address.searchParams.set('status','active')
   address.searchParams.append('product_ids',e.productId)
   address.searchParams.set('first',String(NATIVE_AFFILIATE_PAGE_SIZE))
   if(next)address.searchParams.set('after',next)
   const response=await get(address,'2026-11-30')
   if('error' in response&&response.error)return result(response.error)
   const page=parseAffiliatePage(response.value,token)
   if(!page||page.total===null||total!==null&&page.total!==total||page.total>NATIVE_AFFILIATE_PAGE_SIZE*NATIVE_AFFILIATE_MAX_PAGES)return result('incompleto')
   total=page.total
   for(const row of page.rows){if(seen.has(row.id)||row.status!=='active'||row.productId!==e.productId)return result('incompleto');seen.add(row.id);all.push(row)}
   if(!page.next){
    if(all.length!==total)return result('incompleto')
    const enrollment=exactNativeEnrollment(all,e)
    return enrollment?result('evidencia_afiliacion',enrollment):result('sin_afiliacion')
   }
   if(cursors.has(page.next))return result('incompleto')
   cursors.add(page.next);next=page.next
  }
  return result('incompleto')
 }catch{return result('error')}
}
