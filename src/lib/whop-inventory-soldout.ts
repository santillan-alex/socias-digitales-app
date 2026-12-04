import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import type { InventoryResult, InventoryRow } from './whop-inventory'
import type { MirrorPrivate } from './whop-public-catalog'
import type { CheckoutTuple } from './whop-single-checkout'
type Availability = 'disponible' | 'agotado' | 'sin_comprobar' | 'no_elegible'
type Verify = (tuple: CheckoutTuple) => Promise<Availability>

/** Keep the prior exact identity only when native stock evidence establishes
 * availability. Never add missing/hidden products from history or infer zero
 * from incomplete inventory, a missing default plan, or an upstream failure. */
export async function completarStockEspejo(inventory: InventoryResult, prior: readonly MirrorPrivate[], verify: Verify): Promise<InventoryResult> {
 if(inventory.estado!=='lista'||inventory.cuenta!==WHOP_EXPECTED_BUSINESS)return inventory
 const old=new Map(prior.map(p=>[p.productId,p])),productos=[...inventory.productos]
 const pending:{index:number;row:InventoryRow;previous:MirrorPrivate;tuple:CheckoutTuple}[]=[]
 function unknown(row:InventoryRow):InventoryRow {
  const base={...row};delete base.productoUrl;delete base.agotado;delete base.stockCeroInformado
  return {...base,varianteId:null,precioARS:null}
 }
 for(const [index,row] of inventory.productos.entries()){
  const previous=old.get(row.productoId)
  if(!row.stockCeroInformado&&!row.agotado&&!previous?.agotado&&row.varianteId!==null)continue
  // Native inventory that doesn't have a commercial plan stays non-selectable
  // unless a previously approved exact tuple can be checked again.
  if(!previous?.productoUrl||row.varianteId!==null&&row.varianteId!==previous.variantId||row.productoUrl!==undefined&&row.productoUrl!==previous.productoUrl){
   productos[index]=unknown(row);continue
  }
  pending.push({index,row,previous,tuple:{sellerId:WHOP_EXPECTED_BUSINESS,productId:previous.productId,variantId:previous.variantId,productUrl:previous.productoUrl,priceARS:row.precioARS??previous.priceARS}})
 }
 // At most four simultaneous exact tuple checks. The caller supplies a
 // bounded transport deadline; a failed check remains unknown, never stock0.
 for(let start=0;start<pending.length;start+=4){
  await Promise.all(pending.slice(start,start+4).map(async ({index,row,previous,tuple})=>{
   let result:Availability='sin_comprobar'
   try{result=await verify(tuple)}catch{/* transport failure is not evidence */}
   // The complete inventory still confirms this product is visible. On a
   // temporary native read failure retain the last verified sold-out marker
   // and exact prior price, never make it purchasable or remove it on timeout.
   // Explicit hidden/ineligible evidence does not resurrect a former listing.
   const lastKnown=result==='sin_comprobar'&&previous.agotado===true
   if(result!=='agotado'&&result!=='disponible'&&!lastKnown){productos[index]=unknown(row);return}
   const base={...row};delete base.productoUrl;delete base.agotado;delete base.stockCeroInformado;delete base.fotoUrl
   productos[index]={...base,titulo:previous.title,varianteId:previous.variantId,precioARS:lastKnown?previous.priceARS:tuple.priceARS,productoUrl:previous.productoUrl,
    ...(previous.fotoUrl?{foto:'informada',fotoUrl:previous.fotoUrl}:{}),
    ...(result==='agotado'||lastKnown?{agotado:true}:{})}
  }))
 }
 return {...inventory,productos}
}
