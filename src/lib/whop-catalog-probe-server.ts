import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop,leerAcotado } from './whop-connection-server'
import { WHOP_PILOT_TITLE,WHOP_PRODUCT_VERSION,proyectarProductoPiloto,type ResultadoWhopProducto,type ProductState,type ProductoWhopPiloto } from './whop-catalog-probe'
type Env=Record<string,string|undefined>
function resultado(estado:ProductState,producto:ProductoWhopPiloto|null=null):ResultadoWhopProducto{return{estado,producto,cuenta:WHOP_EXPECTED_BUSINESS,consultadoEn:new Date().toISOString()}}
export async function comprobarProductoPilotoWhop(env:Env=process.env,transporte:typeof fetch=fetch):Promise<ResultadoWhopProducto>{
 // Reconfirm the exact active catalog account in the same request before any product read.
 const identity=await comprobarConexionWhop(env,transporte)
 if(identity.estado==='no_autorizado'||identity.estado==='sin_permiso'||identity.estado==='limite')return resultado(identity.estado)
 if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return resultado('cuenta_no_verificada')
 const token=env.WHOP_API_KEY
 if(!token)return resultado('cuenta_no_verificada')
 const url=new URL('https://api.whop.com/api/v1/products')
 url.searchParams.set('account_id',WHOP_EXPECTED_BUSINESS)
 url.searchParams.set('query',WHOP_PILOT_TITLE)
 url.searchParams.set('visibilities','visible')
 url.searchParams.set('first','10')
 try{
  const r=await transporte(url.toString(),{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,'Api-Version-Date':WHOP_PRODUCT_VERSION,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return resultado(r.status===401?'no_autorizado':r.status===403?'sin_permiso':r.status===429?'limite':'error')}
  const p=proyectarProductoPiloto(await leerAcotado(r),token)
  return resultado(p.estado,p.producto)
 }catch{return resultado('error')}
}
