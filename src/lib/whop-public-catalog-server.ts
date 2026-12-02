import 'server-only'
import {createAdminClient} from './supabase/admin'
import {agregarFotosSocias} from './whop-photo-fallback-server'
import {leerInventarioWhop} from './whop-inventory-server'
import {EMPTY_MIRROR,WHOP_MIRROR_KEY,mirrorSelection,mirrorSnapshot,parseMirrorSelection,type MirrorPublic} from './whop-public-catalog'
const campos='key,revision,observed_at,items'
const errorPublico:MirrorPublic={estado:'error',productos:[],consultadoEn:null}
export const espejoWhopHabilitado=()=>process.env.SOCIAS_WHOP_ESPEJO_HABILITADO==='true'
async function vigente(db= createAdminClient()){
 const r=await db.from('whop_catalogo_public_snapshot').select(campos).eq('key',WHOP_MIRROR_KEY).maybeSingle()
 if(r.error)throw Error()
 if(!r.data)return null
 const p=mirrorSnapshot(r.data);if(!p)throw Error()
 return {...p,rawItems:r.data.items}
}
export async function leerEspejoWhopPublico():Promise<MirrorPublic>{
 if(!espejoWhopHabilitado())return EMPTY_MIRROR
 try{const p=await vigente();return p?await agregarFotosSocias(p.publico,p.rawItems):EMPTY_MIRROR}catch{return errorPublico}
}
export async function leerEstadoEspejoWhop(){
 if(!espejoWhopHabilitado())return {status:404}
 try{const p=await vigente();return {status:200,revision:p?.revision??null,ids:p?.ids??[]}}catch{return {status:503}}
}
export async function publicarEspejoWhop(input:unknown){
 if(!espejoWhopHabilitado())return {status:404}
 const data=parseMirrorSelection(input);if(!data)return {status:400}
 try{
  const db=createAdminClient(),actual=await vigente(db)
  if((actual?.revision??null)!==data.revision)return {status:409}
  const inventario=await leerInventarioWhop()
  const items=mirrorSelection(inventario,data.ids)
  if(!items)return {status:422}
  const revision=(data.revision??0)+1,observed_at=inventario.consultadoEn
  const nuevo={key:WHOP_MIRROR_KEY,revision,observed_at,items}
  if(!mirrorSnapshot(nuevo))return {status:422}
  const result=data.revision===null?await db.from('whop_catalogo_public_snapshot').insert(nuevo).select(campos).maybeSingle():await db.from('whop_catalogo_public_snapshot').update({revision,observed_at,items}).eq('key',WHOP_MIRROR_KEY).eq('revision',data.revision).select(campos).maybeSingle()
  if(result.error||!result.data)return {status:409}
  const savedRow=result.data,comprobado=mirrorSnapshot(savedRow)
  if(!comprobado||comprobado.revision!==revision||!Array.isArray(savedRow.items)||savedRow.items.length!==items.length||items.some((x,i)=>{const y=savedRow.items[i];return !y||y.productId!==x.productId||y.variantId!==x.variantId||y.title!==x.title||y.priceARS!==x.priceARS||y.fotoUrl!==x.fotoUrl||y.productoUrl!==x.productoUrl}))return {status:503}
  return {status:200,revision,ids:comprobado.ids}
 }catch{return {status:503}}
}
