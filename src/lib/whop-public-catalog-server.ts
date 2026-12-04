import 'server-only'
import {createAdminClient} from './supabase/admin'
import {leerInventarioWhop} from './whop-inventory-server'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import type {InventoryResult} from './whop-inventory'
import {completarStockEspejo} from './whop-inventory-soldout'
import {comprobarDisponibilidadEspejo} from './whop-single-checkout-provider'
import {EMPTY_MIRROR,WHOP_MIRROR_KEY,mirrorSelection,mirrorSnapshot,parseMirrorSelection,type MirrorPublic,type MirrorPrivate} from './whop-public-catalog'
const campos='key,revision,observed_at,items'
const errorPublico:MirrorPublic={estado:'error',productos:[],consultadoEn:null}
export const espejoWhopHabilitado=()=>process.env.SOCIAS_WHOP_ESPEJO_HABILITADO==='true'
async function vigente(db= createAdminClient()){
 const r=await db.from('whop_catalogo_public_snapshot').select(campos).eq('key',WHOP_MIRROR_KEY).maybeSingle()
 if(r.error)throw Error()
 if(!r.data)return null
 const p=mirrorSnapshot(r.data);if(!p)throw Error()
 return {...p,items:r.data.items as MirrorPrivate[]}
}
export async function leerEspejoWhopPublico():Promise<MirrorPublic>{
 if(!espejoWhopHabilitado())return EMPTY_MIRROR
 try{return (await vigente())?.publico??EMPTY_MIRROR}catch{return errorPublico}
}
export async function leerEstadoEspejoWhop(){
 if(!espejoWhopHabilitado())return {status:404}
 try{const p=await vigente();return {status:200,revision:p?.revision??null,ids:p?.ids??[]}}catch{return {status:503}}
}
/** Admin-only inventory preview enriches known prior tuples, with no writes.
 * Keep the original maximum request budget and merge it into native reads. */
async function inventarioParaSeleccion(items:readonly MirrorPrivate[],inicio=Date.now()):Promise<InventoryResult>{
 const inventory=await leerInventarioWhop()
 if(inventory.estado!=='lista')return inventory
 const restante=Math.max(0,35000-(Date.now()-inicio))
 const deadline=AbortSignal.timeout(restante)
 const transporte:typeof fetch=(url,options={})=>fetch(url,{...options,signal:options.signal?AbortSignal.any([deadline,options.signal]):deadline})
 return completarStockEspejo(inventory,items,tuple=>deadline.aborted?Promise.resolve('sin_comprobar'):comprobarDisponibilidadEspejo(tuple,process.env,transporte))
}
export async function leerInventarioWhopParaEspejo():Promise<InventoryResult>{
 if(!espejoWhopHabilitado())return leerInventarioWhop()
 const inicio=Date.now()
 try{return await inventarioParaSeleccion((await vigente())?.items??[],inicio)}
 catch{return {estado:'error',cuenta:WHOP_EXPECTED_BUSINESS,productos:[],consultadoEn:new Date().toISOString()}}
}
export async function publicarEspejoWhop(input:unknown){
 if(!espejoWhopHabilitado())return {status:404}
 const data=parseMirrorSelection(input);if(!data)return {status:400}
 try{
  const inicio=Date.now(),db=createAdminClient(),actual=await vigente(db)
  if((actual?.revision??null)!==data.revision)return {status:409}
  const inventario=await inventarioParaSeleccion(actual?.items??[],inicio)
  const items=mirrorSelection(inventario,data.ids)
  if(!items)return {status:422}
  const revision=(data.revision??0)+1,observed_at=inventario.consultadoEn
  const nuevo={key:WHOP_MIRROR_KEY,revision,observed_at,items}
  if(!mirrorSnapshot(nuevo))return {status:422}
  const result=data.revision===null?await db.from('whop_catalogo_public_snapshot').insert(nuevo).select(campos).maybeSingle():await db.from('whop_catalogo_public_snapshot').update({revision,observed_at,items}).eq('key',WHOP_MIRROR_KEY).eq('revision',data.revision).select(campos).maybeSingle()
  if(result.error||!result.data)return {status:409}
  const savedRow=result.data,comprobado=mirrorSnapshot(savedRow)
  if(!comprobado||comprobado.revision!==revision||!Array.isArray(savedRow.items)||savedRow.items.length!==items.length||items.some((x,i)=>{const y=savedRow.items[i];return !y||y.productId!==x.productId||y.variantId!==x.variantId||y.title!==x.title||y.priceARS!==x.priceARS||y.fotoUrl!==x.fotoUrl||y.productoUrl!==x.productoUrl||y.agotado!==x.agotado}))return {status:503}
  return {status:200,revision,ids:comprobado.ids}
 }catch{return {status:503}}
}
