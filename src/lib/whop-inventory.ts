import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import {fotoHostValido,hostFotoWhop,whopFotoPublica} from './whop-photo'
export const INVENTORY_PAGE_SIZE=5
// Read the full bounded provider inventory, including records intentionally excluded from the 160-item public mirror.
export const INVENTORY_MAX_PAGES=40
export const INVENTORY_MAX_ROWS=INVENTORY_PAGE_SIZE*INVENTORY_MAX_PAGES
export const INVENTORY_STATES=['lista','deshabilitado','cuenta_no_verificada','no_autorizado','sin_permiso','limite','incompleto','solicitud_rechazada','proveedor_no_disponible','respuesta_invalida','estructura_invalida','fila_invalida','cuenta_inconsistente','transporte','error'] as const
export type InventoryState=typeof INVENTORY_STATES[number]
export type InventoryRow={productoId:string;titulo:string;varianteId:string|null;precioARS:string|null;foto:'informada'|'faltante'|'sin_comprobar';fotoUrl?:string;fotoHost?:string;productoUrl?:string;agotado?:boolean;stockCeroInformado?:true}
export type InventoryResult={estado:InventoryState;cuenta:typeof WHOP_EXPECTED_BUSINESS;productos:InventoryRow[];consultadoEn:string}
// Exact non-retail records confirmed in the MujerBlack account. No price/stock change.
const RETO_EXCLUDED_IDS=new Set(['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg'])
export function esProductoComercialReto(p:Pick<InventoryRow,'productoId'|'titulo'|'varianteId'|'precioARS'|'stockCeroInformado'>){
 return !RETO_EXCLUDED_IDS.has(p.productoId)&&!/^\s*(?:prueba interna|socias digitales vinculaci[oó]n)\b/i.test(p.titulo)&&!!p.varianteId&&!!p.precioARS&&!p.stockCeroInformado
}
export function estadoInventarioReto(p:InventoryRow,publicados:ReadonlySet<string>){
 if(!esProductoComercialReto(p))return 'excluido' as const
 return publicados.has(p.productoId)?'publicado' as const:'pendiente' as const
}


// Exact public store and provider-returned product route; no affiliate code is guessed.
const PRODUCT_ROUTE=/^[a-z0-9][a-z0-9-]{0,159}$/
export function whopProductoPublico(raw:unknown):string|null{
 if(typeof raw!=='string'||raw.length>220)return null
 const prefix='https://whop.com/mujerblack/',slug=raw.slice(prefix.length)
 return raw.startsWith(prefix)&&PRODUCT_ROUTE.test(slug)?raw:null
}
const PROD=/^prod_[A-Za-z0-9]{1,80}$/,PLAN=/^plan_[A-Za-z0-9]{1,80}$/
const PRECIO=/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2}0{0,4})?$/
const CONTROL=/[\u0000-\u001f\u007f-\u009f]/
const obj=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null
const id=(v:unknown,re:RegExp,secret?:string):v is string=>typeof v==='string'&&re.test(v)&&(!secret||!v.includes(secret))
const title=(v:unknown,secret?:string):v is string=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v&&!CONTROL.test(v)&&(!secret||!v.includes(secret))
const precio=(v:unknown,secret?:string):v is string=>typeof v==='string'&&PRECIO.test(v)&&Number(v)>0&&(!secret||!v.includes(secret))
const cursor=(v:unknown,secret?:string):v is string=>typeof v==='string'&&v.length>0&&v.length<=512&&!CONTROL.test(v)&&(!secret||!v.includes(secret))
type Pagina={rows:InventoryRow[];next:string|null;total:number|null}
export function diagnosticarPaginaInventario(value:unknown,secret?:string):{pagina:Pagina}|{error:InventoryState}{
 const root=obj(value),page=obj(root?.page_info)
 if(!root||!Array.isArray(root.data)||root.data.length>INVENTORY_PAGE_SIZE||!page||typeof page.has_next_page!=='boolean')return {error:'estructura_invalida'}
 if(page.has_next_page&&(!root.data.length||!cursor(page.end_cursor,secret)))return {error:'estructura_invalida'}
 const rows:InventoryRow[]=[]
 for(const raw of root.data){
  const p=obj(raw),account=obj(p?.account),v=obj(p?.default_variant),initial=obj(v?.initial_price)
  // A foreign/malformed/hidden row invalidates the complete snapshot.
  if(!p||account?.id!==WHOP_EXPECTED_BUSINESS)return {error:'cuenta_inconsistente'}
  const nombre=typeof p.title==='string'&&!CONTROL.test(p.title)&&(!secret||!p.title.includes(secret))?p.title.trim():null
  if(p.visibility!=='visible'||!id(p.id,PROD,secret)||!title(nombre,secret))return {error:'fila_invalida'}
  const priceOK=v?.visibility==='visible'&&v.billing_type==='one_time'&&id(v.id,PLAN,secret)&&typeof initial?.currency==='string'&&initial.currency.toLowerCase()==='ars'&&precio(initial.amount,secret)
  // Only metadata presence, not an image request or proof of image availability.
  const photos=p.gallery_images
  const foto=Array.isArray(photos)&&photos.length===0?'faltante':Array.isArray(photos)&&photos.length<=100&&photos.some(x=>{const f=obj(x);return typeof f?.content_type==='string'&&/^image\/[a-z0-9.+-]+$/i.test(f.content_type)&&typeof f.id==='string'&&/^file_[A-Za-z0-9]{1,80}$/.test(f.id)})?'informada':'sin_comprobar'
  const gallery=Array.isArray(photos)&&photos.length<=100?photos.map(obj).filter(f=>f&&typeof f.content_type==='string'&&/^image\/(jpeg|png|webp|gif)$/i.test(f.content_type)&&typeof f.id==='string'&&/^file_[A-Za-z0-9]{1,80}$/.test(f.id)):[]
  const urlFoto=gallery.map(f=>whopFotoPublica(f?.url,secret,p.id as string)).find(Boolean)??null
  const host=urlFoto?hostFotoWhop(urlFoto,secret):gallery.map(f=>hostFotoWhop(f?.url,secret)).find(Boolean)??null
  const productoUrl=priceOK&&account?.route==='mujerblack'&&typeof p.route==='string'&&PRODUCT_ROUTE.test(p.route)&&(!secret||!p.route.includes(secret))?whopProductoPublico('https://whop.com/mujerblack/'+p.route):null
  rows.push({productoId:p.id,titulo:nombre,varianteId:priceOK?v!.id as string:null,precioARS:priceOK?initial!.amount as string:null,foto,...(urlFoto?{fotoUrl:urlFoto}:{}),...(host?{fotoHost:host}:{}),...(productoUrl?{productoUrl}:{}),...(v?.unlimited_stock===false&&v.stock===0?{stockCeroInformado:true as const}:{})})
 }
 if(new Set(rows.map(x=>x.productoId)).size!==rows.length)return {error:'fila_invalida'}
 const total=page.total_count_capped===false&&typeof page.total_count==='number'&&Number.isSafeInteger(page.total_count)&&page.total_count>=0?page.total_count:null
 return {pagina:{rows,next:page.has_next_page?page.end_cursor as string:null,total}}
}
export function proyectarPaginaInventario(value:unknown,secret?:string):Pagina|null{
 const result=diagnosticarPaginaInventario(value,secret);return 'pagina' in result?result.pagina:null
}
export function esResultadoInventario(value:unknown):value is InventoryResult{
 const x=obj(value)
 if(!x||Object.keys(x).sort().join(',')!=='consultadoEn,cuenta,estado,productos'||x.cuenta!==WHOP_EXPECTED_BUSINESS||!(INVENTORY_STATES as readonly unknown[]).includes(x.estado)||typeof x.consultadoEn!=='string'||!Number.isFinite(Date.parse(x.consultadoEn))||!Array.isArray(x.productos)||x.productos.length>INVENTORY_MAX_ROWS)return false
 if(x.estado!=='lista')return x.productos.length===0
 return x.productos.every(v=>{const r=obj(v);return r&&Object.keys(r).every(k=>['foto','precioARS','productoId','titulo','varianteId','fotoUrl','fotoHost','productoUrl','agotado','stockCeroInformado'].includes(k))&&(r.agotado===undefined||typeof r.agotado==='boolean')&&(r.stockCeroInformado===undefined||r.stockCeroInformado===true)&&(!(r.agotado===true)||r.varianteId!==null&&r.precioARS!==null&&r.stockCeroInformado===undefined)&&(r.fotoUrl===undefined||typeof r.fotoUrl==='string'&&typeof r.productoId==='string'&&whopFotoPublica(r.fotoUrl,undefined,r.productoId)===r.fotoUrl)&&(r.fotoHost===undefined||fotoHostValido(r.fotoHost))&&(r.productoUrl===undefined||whopProductoPublico(r.productoUrl)===r.productoUrl&&r.varianteId!==null&&r.precioARS!==null)&&(!r.fotoUrl||r.foto==='informada')&&id(r.productoId,PROD)&&title(r.titulo)&&['informada','faltante','sin_comprobar'].includes(String(r.foto))&&(r.varianteId===null&&r.precioARS===null||id(r.varianteId,PLAN)&&precio(r.precioARS))})&&new Set(x.productos.map(r=>r.productoId)).size===x.productos.length&&new Set(x.productos.flatMap(r=>r.varianteId===null?[]:[r.varianteId])).size===x.productos.filter(r=>r.varianteId!==null).length
}
