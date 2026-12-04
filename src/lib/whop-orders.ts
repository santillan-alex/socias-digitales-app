import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import type {SeguimientoPedidoAdmin} from './whop-pedidos-seguimiento'
export type PhysicalProduct={productId:string;variantId:string;title?:string}
// Exact internal fixtures used by the merchant/catalogue, never name heuristics.
const INTERNAL_PRODUCTS=new Set(['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg'])
export const esProductoInternoWhop=(id:unknown)=>typeof id==='string'&&INTERNAL_PRODUCTS.has(id)
export type MoneyOrder={amount:string;currency:string;decimals:number}
export type OrderLine={id:string|null;productId:string;variantId:string;sku:string|null;title:string;quantity:number|null;subtotal:MoneyOrder|null;discount:MoneyOrder|null}
export type ShippingAddress={name:string|null;line1:string|null;line2:string|null;city:string|null;state:string|null;postalCode:string|null;country:string|null}
export type OrderReview='payment_review'|'refund_review'|'destination_missing'|'destination_unsupported'|'items_review'|'contact_missing'
export type OrderDto={paymentId:string;paidAt:string;updatedAt:string;paymentStatus:'pagado'|'reembolsado'|'reembolso_parcial'|'revision';destination:ShippingAddress|null;phone:string|null;buyerEmail?:string|null;lines:OrderLine[];charged:MoneyOrder|null;refund:MoneyOrder|null;checkoutConfigurationId:string|null;shipmentId:string|null;blocks:OrderReview[];seguimiento?:SeguimientoPedidoAdmin}
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const isId=(x:unknown,prefix:string):x is string=>typeof x==='string'&&new RegExp('^'+prefix+'_[A-Za-z0-9]{1,80}$').test(x)
const text=(x:unknown,max:number):string|null=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/.test(x)&&x.trim()?x.trim():null
const timestamp=(x:unknown):x is string=>typeof x==='string'&&x.length<=40&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))
const money=(x:unknown):MoneyOrder|null=>{
 const m=obj(x)
 if(!m||typeof m.amount!=='string'||!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(m.amount)||typeof m.currency!=='string'||!(/^[a-z]{3}$/).test(m.currency)||typeof m.decimals!=='number'||!Number.isInteger(m.decimals)||m.decimals<0||m.decimals>6)return null
 return {amount:m.amount,currency:m.currency,decimals:m.decimals}
}
const zero=(x:MoneyOrder|null)=>x!==null&&/^0(?:\.0+)?$/.test(x.amount)
function address(x:unknown):ShippingAddress|null{
 const a=obj(x);if(!a)return null
 return {name:text(a.name,160),line1:text(a.line1,240),line2:text(a.line2,240),city:text(a.city,120),state:text(a.state,120),postalCode:text(a.postal_code,24),country:typeof a.country==='string'&&/^[A-Z]{2}$/.test(a.country)?a.country:null}
}
/** Exact test-product or already-verified test-payment exclusion. Unknown or
 * mixed test + real items remain visible/reviewable, not silently discarded. */
export function esPagoInternoWhop(raw:unknown,physical:readonly PhysicalProduct[],testPayments:ReadonlySet<string>=new Set()):boolean{
 const p=obj(raw);if(!p||p.account_id!==WHOP_EXPECTED_BUSINESS||!isId(p.id,'pay')||p.status!=='paid')return false
 const known=new Map(physical.map(x=>[x.variantId,x.productId]))
 const rawLines=p.line_items
 const items=Array.isArray(rawLines)&&rawLines.length>0&&rawLines.length<=100?rawLines:(rawLines===undefined||rawLines===null||Array.isArray(rawLines)&&rawLines.length===0)?[p]:null
 if(!items)return false
 const products:string[]=[]
 for(const item of items){const l=obj(item);if(!l||!isId(l.product_id,'prod')||!isId(l.variant_id,'plan')||!esProductoInternoWhop(l.product_id)&&known.get(l.variant_id)!==l.product_id)return false;products.push(l.product_id as string)}
 const internas=products.filter(esProductoInternoWhop).length
 return internas===products.length||internas===0&&testPayments.has(p.id as string)
}
/** Read model only. Input must originate in a server-authenticated GET from Whop for the fixed account. Never use client-posted payment objects. */
export function proyectarPedidoWhop(raw:unknown,physical:readonly PhysicalProduct[],includeExactBuyerEmail=false):OrderDto|null{
 const p=obj(raw)
 if(!p||p.account_id!==WHOP_EXPECTED_BUSINESS||!isId(p.id,'pay')||p.status!=='paid'||!timestamp(p.paid_at)||!timestamp(p.updated_at))return null
 const known=new Map(physical.map(x=>[x.variantId,x]))
 if(known.size!==physical.length||physical.some(x=>!isId(x.variantId,'plan')||!isId(x.productId,'prod')))return null
 const lines:OrderLine[]=[],ids=new Set<string>();let unknownItems=false
 const sources=p.line_items
 if(sources===undefined||sources===null||Array.isArray(sources)&&sources.length===0){
  // Whop's payment header can identify one physical product while omitting
  // its detailed line items. Show it as review-only: no fabricated quantity,
  // subtotal, shipping destination or ability to update fulfillment.
  const item=typeof p.variant_id==='string'?known.get(p.variant_id):undefined
  if(!item||item.productId!==p.product_id)return null
  lines.push({id:null,productId:item.productId,variantId:item.variantId,sku:null,title:text(item.title,160)??'Producto físico · detalle pendiente',quantity:null,subtotal:null,discount:null})
  unknownItems=true
 }else if(!Array.isArray(sources)||sources.length>100)return null
 else for(const source of sources){
  const line=obj(source)
  if(!line||!isId(line.product_id,'prod')||!isId(line.variant_id,'plan')||known.get(line.variant_id as string)?.productId!==line.product_id){unknownItems=true;continue}
  const model=known.get(line.variant_id as string)!
  const providerTitle=text(line.label,160)??text(line.product_title,160)??text(line.variant_title,160)
  const title=providerTitle??text(model.title,160)??'Producto físico · detalle pendiente'
  const quantity=typeof line.quantity==='number'&&Number.isSafeInteger(line.quantity)&&line.quantity>=1&&line.quantity<=10000?line.quantity:null
  const lineId=isId(line.id,'li')?line.id:null
  if(!providerTitle||quantity===null||line.id!==null&&lineId===null||lineId===null&&sources.length!==1)unknownItems=true
  // Exact physical identity is known even when auxiliary line details are
  // absent; ambiguous/malformed details are visible only for manual review.
  const key=lineId??'legacy:'+line.variant_id
  if(ids.has(key)){unknownItems=true;continue}
  ids.add(key)
  lines.push({id:lineId,productId:line.product_id,variantId:line.variant_id,sku:text(line.sku,120),title,quantity:lineId===null&&sources.length!==1?null:quantity,subtotal:money(line.subtotal),discount:money(line.discount_amount)})
 }
 // No recipient PII for a payment without at least one independently mapped physical line.
 if(!lines.length)return null
 const blocks:OrderReview[]=[]
 if(unknownItems||lines.some(x=>x.quantity===null||x.subtotal===null)||lines.some(x=>esProductoInternoWhop(x.productId)))blocks.push('items_review')
 const charged=money(p.amount_charged),refund=money(p.refunded_amount)
 const paymentStatus:OrderDto['paymentStatus']=p.substatus==='refunded'||p.substatus==='auto_refunded'?'reembolsado':p.substatus==='partially_refunded'?'reembolso_parcial':p.substatus==='succeeded'&&p.auto_refunded===false&&zero(refund)&&charged!==null&&!zero(charged)&&p.dispute_alerted_at===null&&p.dispute_created_at===null?'pagado':'revision'
 if(paymentStatus==='reembolsado'||paymentStatus==='reembolso_parcial'||refund!==null&&!zero(refund)||p.auto_refunded===true)blocks.push('refund_review')
 if(paymentStatus==='revision')blocks.push('payment_review')
 const destination=address(p.shipping_address) // Never billing_address or user profile fallback.
 if(!destination||!destination.name||!destination.line1||!destination.city||!destination.state||!destination.postalCode||!destination.country)blocks.push('destination_missing')
 else if(destination.country!=='AR')blocks.push('destination_unsupported')
 const rawPhone=text(p.customer_phone,40),digits=rawPhone?.replace(/\D/g,'').length??0
 const phone=rawPhone&&/^\+?[0-9(][0-9 ().-]*$/.test(rawPhone)&&digits>=8&&digits<=15?rawPhone:null
 if(!phone)blocks.push('contact_missing')
 return {paymentId:p.id,paidAt:p.paid_at,updatedAt:p.updated_at,paymentStatus,destination,phone,...(includeExactBuyerEmail?{buyerEmail:text(p.customer_email,254)}:{}),lines,charged,refund,checkoutConfigurationId:isId(p.checkout_configuration_id,'ch')?p.checkout_configuration_id:null,shipmentId:isId(p.shipment_id,'ship')?p.shipment_id:null,blocks}
}

