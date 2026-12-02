import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
const product=/^prod_[A-Za-z0-9]{1,80}$/,variant=/^plan_[A-Za-z0-9]{1,80}$/,hash=/^[a-f0-9]{64}$/
const objeto=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export type FotoSociasBinding={productId:string;variantId:string;sku:string;sourceHash:string;assetHash:string;revision:number}
export function fotoSociasPath(productId:unknown):string|null{return typeof productId==='string'&&product.test(productId)?'/api/whop-catalogo/foto/'+productId:null}
export function fotoSociasPathValida(path:unknown,productId:unknown):path is string{const expected=fotoSociasPath(productId);return expected!==null&&path===expected}
export function bindingFotoSocias(raw:unknown,now=Date.now()):FotoSociasBinding|null{
 if(!objeto(raw)||raw.account_id!==WHOP_EXPECTED_BUSINESS||raw.state!=='publicada'||typeof raw.product_id!=='string'||!product.test(raw.product_id)||typeof raw.variant_id!=='string'||!variant.test(raw.variant_id)||typeof raw.sku!=='string'||!/^\d{8,15}$/.test(raw.sku)||typeof raw.source_sha256!=='string'||!hash.test(raw.source_sha256)||typeof raw.asset_sha256!=='string'||!hash.test(raw.asset_sha256)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<1||typeof raw.approved_at!=='string')return null
 const approved=Date.parse(raw.approved_at);if(!Number.isFinite(approved)||approved>now)return null
 return {productId:raw.product_id,variantId:raw.variant_id,sku:raw.sku,sourceHash:raw.source_sha256,assetHash:raw.asset_sha256,revision:raw.revision}
}
export function seleccionarFotosSocias(items:unknown,rows:unknown,now=Date.now()):Map<string,FotoSociasBinding>{
 const result=new Map<string,FotoSociasBinding>()
 if(!Array.isArray(items)||items.length>60||!Array.isArray(rows)||rows.length>60)return result
 const seen=new Set<string>(),duplicates=new Set<string>()
 for(const raw of rows){
  const b=bindingFotoSocias(raw,now);if(!b)continue
  if(seen.has(b.productId)){duplicates.add(b.productId);continue}
  seen.add(b.productId)
  if(items.some(x=>objeto(x)&&x.productId===b.productId&&x.variantId===b.variantId))result.set(b.productId,b)
 }
 for(const id of duplicates)result.delete(id)
 return result
}
export function claveFotoSocias(binding:FotoSociasBinding){return 'whop-catalogo/fotos/'+binding.productId+'/'+binding.variantId+'/'+binding.assetHash+'.webp'}
