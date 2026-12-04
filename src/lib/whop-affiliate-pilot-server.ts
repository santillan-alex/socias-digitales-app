import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { comprobarConexionWhop,leerAcotado } from './whop-connection-server'
import { WHOP_AFFILIATE_PRODUCT,WHOP_AFFILIATE_VERSION,proyectarAfiliacionMochila,type ResultadoAfiliacion,type EstadoAfiliacionWhop,type ConfigAfiliacion } from './whop-affiliate-pilot'
type Env=Record<string,string|undefined>
const resultado=(estado:EstadoAfiliacionWhop,configuracion:ConfigAfiliacion|null=null):ResultadoAfiliacion=>({estado,configuracion,consultadoEn:new Date().toISOString()})
export async function comprobarAfiliacionPilotoWhop(env:Env=process.env,transporte:typeof fetch=fetch):Promise<ResultadoAfiliacion>{
 const identidad=await comprobarConexionWhop(env,transporte)
 if(identidad.estado==='no_autorizado'||identidad.estado==='sin_permiso'||identidad.estado==='limite')return resultado(identidad.estado)
 if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS)return resultado('cuenta_no_verificada')
 const token=env.WHOP_API_KEY
 if(!token)return resultado('cuenta_no_verificada')
 try{
  // Official current API GET Retrieve Product: exact product ID, no mutation or affiliate roster.
  const r=await transporte('https://api.whop.com/api/v1/products/'+WHOP_AFFILIATE_PRODUCT,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,'Api-Version-Date':WHOP_AFFILIATE_VERSION,Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return resultado(r.status===401?'no_autorizado':r.status===403?'sin_permiso':r.status===429?'limite':'error')}
  const datos=proyectarAfiliacionMochila(await leerAcotado(r))
  return datos?resultado('verificado',datos):resultado('producto_no_verificado')
 }catch{return resultado('error')}
}
