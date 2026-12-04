import {checkoutTuple} from './whop-single-checkout'
import {mirrorSnapshot,mirrorId} from './whop-public-catalog'
export const EXTERNAL_EMBED_URL='https://app.sociasdigitales.com/catalogo/whop/referidos'
type Env=Record<string,string|undefined>
type Config={code:string;tuples:{productId:string;variantId:string}[]}
export function externalPilotConfig(query:unknown,env:Env=process.env):Config|null{
 if(env.SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_ENABLED!=='true'||!query||typeof query!=='object'||Array.isArray(query))return null
 const q=query as Record<string,unknown>
 if(Object.keys(q).join(',')!=='a'||typeof q.a!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(q.a))return null
 const external=env.SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL
 if(external!==EXTERNAL_EMBED_URL+'?a='+q.a)return null
 const tuples=(env.SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_TUPLES??'').split(',').map(x=>x.split(':'))
 if(!tuples.length||tuples.length>2||tuples.some(x=>x.length!==2||!mirrorId(x[0])||!/^plan_[A-Za-z0-9]{1,80}$/.test(x[1]))||new Set(tuples.map(x=>x[0])).size!==tuples.length||new Set(tuples.map(x=>x[1])).size!==tuples.length)return null
 return {code:q.a,tuples:tuples.map(([productId,variantId])=>({productId,variantId}))}
}
export function externalPilotProducts(raw:unknown,config:Config,now=Date.now()){
 const snapshot=mirrorSnapshot(raw,now)
 if(!snapshot||snapshot.publico.estado!=='lista')return []
 const products=config.tuples.flatMap(t=>{
  const tuple=checkoutTuple(raw,t.productId,now),product=snapshot.publico.productos.find(p=>p.id===t.productId)
  return tuple&&tuple.variantId===t.variantId&&product?[{id:t.productId,planId:t.variantId,name:product.nombre}]:[]
 })
 return products.length===config.tuples.length?products:[]
}

