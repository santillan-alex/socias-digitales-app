import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
const VARIANT='plan_psM8j7IyE5QqG',CODE='lucassion',VERSION='2026-11-30'
const FROM='2026-12-02T09:45:00.000Z',TO='2026-12-02T09:50:00.000Z',SIZE=5,MAX=12
type Env=Record<string,string|undefined>
type Estado='deshabilitado'|'cuenta_no_verificada'|'no_autorizado'|'sin_permiso'|'limite'|'incompleto'|'sin_configuracion'|'configuracion_encontrada'|'error'
const result=(estado:Estado,url:string|null=null)=>({estado,url,atribucionComprobada:false as const})
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const id=(x:unknown):x is string=>typeof x==='string'&&/^ch_[A-Za-z0-9]{1,80}$/.test(x)
const precio=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x===504000||typeof x==='string'&&/^504000(?:\.0{1,6})?$/.test(x)
const fecha=(x:unknown):x is string=>typeof x==='string'&&x.length<=40&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))&&Date.parse(x)>=Date.parse(FROM)&&Date.parse(x)<=Date.parse(TO)
export const recuperacionLucasHabilitada=(env:Env=process.env)=>env.SOCIAS_WHOP_LUCAS_CHECKOUT_RECOVERY_ENABLED==='true'
function receipt(raw:unknown,secret:string):{id:string;url:string;createdAt:string}|null{
 const c=obj(raw),v=obj(c?.variant)
 if(!c||!id(c.id)||c.id.includes(secret)||!fecha(c.created_at)||c.account_id!==WHOP_EXPECTED_BUSINESS||c.mode!=='payment'||c.affiliate_code!==CODE||c.redirect_url!==null||!v||v.id!==VARIANT||v.visibility!=='visible'||v.billing_type!=='one_time'||v.release_method!=='buy_now'||v.currency!=='ars'||!precio(v.initial_price)||typeof c.purchase_url!=='string'||c.purchase_url.includes(secret))return null
 const url=c.purchase_url
 return url===`https://whop.com/checkout/${c.id}/`||url===`https://whop.com/checkout/${VARIANT}/?session=${c.id}`?{id:c.id,url,createdAt:c.created_at}:null
}
/** Recovery only from the supervised 09:46:40–09:48:31 UTC window. No provider POST, payment, new link or mutation. */
export async function recuperarCheckoutLucas(env:Env=process.env,transporte:typeof fetch=fetch){
 if(!recuperacionLucasHabilitada(env))return result('deshabilitado')
 try{
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado==='no_autorizado'||identity.estado==='sin_permiso'||identity.estado==='limite')return result(identity.estado)
  const token=env.WHOP_API_KEY
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!token)return result('cuenta_no_verificada')
  const deadline=AbortSignal.timeout(30000)
  const get=async(url:string)=>{
   const response=await transporte(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{Authorization:'Bearer '+token,'Api-Version-Date':VERSION,Accept:'application/json'}})
   if(!response.ok){void response.body?.cancel().catch(()=>{});return {error:response.status===401?'no_autorizado':response.status===403?'sin_permiso':response.status===429?'limite':'error'} as const}
   return {value:await leerAcotado(response)} as const
  }
  let cursor:string|null=null,match:ReturnType<typeof receipt>=null
  const cursors=new Set<string>(),ids=new Set<string>()
  for(let i=0;i<MAX;i++){
   const url=new URL('https://api.whop.com/api/v1/checkout_configurations')
   for(const [key,value] of Object.entries({account_id:WHOP_EXPECTED_BUSINESS,variant_id:VARIANT,created_after:FROM,created_before:TO,order:'created_at',direction:'desc',first:String(SIZE)}))url.searchParams.set(key,value)
   if(cursor)url.searchParams.set('after',cursor)
   const response=await get(url.toString())
   if(response.error)return result(response.error)
   const root=obj(response.value),page=obj(root?.page_info)
   if(!root||!Array.isArray(root.data)||root.data.length>SIZE||!page||typeof page.has_next_page!=='boolean')return result('incompleto')
   for(const raw of root.data){
    const r=obj(raw),v=obj(r?.variant)
    if(!r||!v||r.account_id!==WHOP_EXPECTED_BUSINESS||v.id!==VARIANT||!id(r.id)||r.id.includes(token)||ids.has(r.id)||!fecha(r.created_at)||!(r.affiliate_code===null||typeof r.affiliate_code==='string'))return result('incompleto')
    ids.add(r.id)
    if(r.affiliate_code===CODE){
     const c=receipt(r,token)
     if(!c||match)return result('incompleto')
     match=c
    }
   }
   if(!page.has_next_page){
    if(!match)return result('sin_configuracion')
    const response=await get('https://api.whop.com/api/v1/checkout_configurations/'+match.id)
    if(response.error)return result('incompleto')
    const again=receipt(response.value,token)
    return again&&again.id===match.id&&again.url===match.url&&Date.parse(again.createdAt)===Date.parse(match.createdAt)?result('configuracion_encontrada',again.url):result('incompleto')
   }
   if(!root.data.length||typeof page.end_cursor!=='string'||!page.end_cursor||page.end_cursor.length>512||/[\u0000-\u001f\u007f]/.test(page.end_cursor)||page.end_cursor.includes(token)||cursors.has(page.end_cursor))return result('incompleto')
   cursor=page.end_cursor;cursors.add(cursor)
  }
  return result('incompleto')
 }catch{return result('error')}
}
