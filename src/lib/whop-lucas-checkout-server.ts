import 'server-only'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {comprobarConexionWhop,leerAcotado} from './whop-connection-server'
const PRODUCT='prod_CJ3s5vm0KsCRr',VARIANT='plan_psM8j7IyE5QqG',SLUG='cartera-michael-kors-jet-set-negra',CODE='lucassion'
const PRICE=504000
const IDEMPOTENCY='socias-mujerblack-lucas-mk-black-20261202-v1'
type Env=Record<string,string|undefined>
type Estado='deshabilitado'|'cuenta_no_verificada'|'no_autorizado'|'sin_permiso'|'limite'|'producto_no_confirmado'|'incierto_no_reintentar'|'configuracion_confirmada'|'error'
const result=(estado:Estado,url:string|null=null)=>({estado,url,atribucionComprobada:false as const})
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const precio=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x===PRICE||typeof x==='string'&&/^504000(?:\.0{1,6})?$/.test(x)
const idCheckout=(x:unknown):x is string=>typeof x==='string'&&/^ch_[A-Za-z0-9]{1,80}$/.test(x)
export const checkoutLucasHabilitado=(env:Env=process.env)=>env.SOCIAS_WHOP_LUCAS_CHECKOUT_ENABLED==='true'
function productoConfirmado(raw:unknown){
 const p=obj(raw),cuenta=obj(p?.account),d=obj(p?.default_variant)
 if(!p||p.id!==PRODUCT||p.route!==SLUG||p.visibility!=='visible'||cuenta?.id!==WHOP_EXPECTED_BUSINESS||cuenta.route!=='mujerblack'||p.global_affiliate_status!=='enabled'||p.global_affiliate_percentage!==30||d?.id!==VARIANT||!Array.isArray(p.variants)||p.variants.length>100)return false
 const variants=p.variants.map(obj).filter(v=>v?.id===VARIANT)
 if(variants.length!==1)return false
 const v=variants[0],a=obj(v?.account),prod=obj(v?.product),initial=obj(v?.initial_price_due)
 return !!v&&a?.id===WHOP_EXPECTED_BUSINESS&&prod?.id===PRODUCT&&v.visibility==='visible'&&v.billing_type==='one_time'&&v.release_method==='buy_now'&&v.currency==='ars'&&initial?.currency==='ars'&&precio(initial.amount)&&v.unlimited_stock===false&&typeof v.stock==='number'&&Number.isSafeInteger(v.stock)&&v.stock>0
}
function receipt(raw:unknown,secret:string):{id:string;url:string}|null{
 const c=obj(raw),v=obj(c?.variant)
 if(!c||!idCheckout(c.id)||c.id.includes(secret)||c.account_id!==WHOP_EXPECTED_BUSINESS||c.mode!=='payment'||c.affiliate_code!==CODE||c.redirect_url!==null||!v||v.id!==VARIANT||v.visibility!=='visible'||v.billing_type!=='one_time'||v.release_method!=='buy_now'||v.currency!=='ars'||!precio(v.initial_price)||typeof c.purchase_url!=='string'||c.purchase_url.includes(secret))return null
 // Only exact provider-owned documented URL formats. Never manufacture a link.
 const url=c.purchase_url
 if(url!==`https://whop.com/checkout/${c.id}/`&&url!==`https://whop.com/checkout/${VARIANT}/?session=${c.id}`)return null
 return {id:c.id,url}
}
/** One operator-confirmed checkout configuration only; no payment, customer, plan creation, or commission claims. */
export async function generarCheckoutLucas(env:Env=process.env,transporte:typeof fetch=fetch){
 if(!checkoutLucasHabilitado(env))return result('deshabilitado')
 let intentado=false
 try{
  const identity=await comprobarConexionWhop(env,transporte)
  if(identity.estado==='no_autorizado'||identity.estado==='sin_permiso'||identity.estado==='limite')return result(identity.estado)
  const token=env.WHOP_API_KEY
  if(identity.estado!=='verificado'||identity.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!token)return result('cuenta_no_verificada')
  const deadline=AbortSignal.timeout(30000),base={Authorization:'Bearer '+token,Accept:'application/json'}
  const product=await transporte('https://api.whop.com/api/v1/products/'+PRODUCT,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{...base,'Api-Version-Date':'2026-11-30'}})
  if(!product.ok){void product.body?.cancel().catch(()=>{});return result(product.status===401?'no_autorizado':product.status===403?'sin_permiso':product.status===429?'limite':'error')}
  if(!productoConfirmado(await leerAcotado(product)))return result('producto_no_confirmado')
  // A fixed idempotency key protects accidental concurrent submissions. Never retry automatically.
  intentado=true
  const created=await transporte('https://api.whop.com/api/v1/checkout_configurations',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{...base,'Api-Version-Date':'2026-12-01','Content-Type':'application/json','Idempotency-Key':IDEMPOTENCY},body:JSON.stringify({account_id:WHOP_EXPECTED_BUSINESS,variant_id:VARIANT,affiliate_code:CODE,mode:'payment'})})
  if(!created.ok){void created.body?.cancel().catch(()=>{});return result('incierto_no_reintentar')}
  const c=receipt(await leerAcotado(created),token)
  if(!c)return result('incierto_no_reintentar')
  const readback=await transporte('https://api.whop.com/api/v1/checkout_configurations/'+c.id,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([deadline,AbortSignal.timeout(8000)]),headers:{...base,'Api-Version-Date':'2026-11-30'}})
  if(!readback.ok){void readback.body?.cancel().catch(()=>{});return result('incierto_no_reintentar')}
  const confirmed=receipt(await leerAcotado(readback),token)
  return confirmed&&confirmed.id===c.id&&confirmed.url===c.url?result('configuracion_confirmada',confirmed.url):result('incierto_no_reintentar')
 }catch{return result(intentado?'incierto_no_reintentar':'error')}
}
