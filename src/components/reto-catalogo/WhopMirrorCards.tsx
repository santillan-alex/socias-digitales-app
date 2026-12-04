'use client'
import {useRef,useState} from 'react'
import {formatearARS,fotoCatalogoPublica,WHOP_MIRROR_CATEGORY_LABELS,type MirrorItem} from '@/lib/whop-public-catalog'
// Display-only framing for these exact gallery originals, visually reviewed with all tags,
// handles and straps intact. Conservative content bounds include surrounding margin and shadows.
// Every other image (including unreviewed local squares and replaced native media) stays full contain.
export const ENCUADRES_NATIVOS_REVISADOS=[
 {productId:'prod_8qsEmbnpg1hMc',url:'https://assets-2-prod.whop.com/public/uploads/2026-12-02/28e7bff9-acf2-42ba-8033-a63139e1d704/image.png',width:1672,height:941,content:[380,125,1285,865],scale:1672/941,frameColor:'#F3EEE9',origin:'center'},
 {productId:'prod_VDV4dABSPtPmO',url:'https://assets-2-prod.whop.com/public/uploads/2026-12-02/95445584-d2af-400c-8dfc-45cc878eae41/image.webp',width:1280,height:720,content:[90,90,1195,655],scale:1.03,frameColor:'#FEFEFE',origin:'center'},
] as const
// Exact approved SKU source photos with fuller straps, or individually reviewed square margins.
export const ENCUADRES_LOCALES_REVISADOS=[
 {productId:'prod_JmtWLhxkuke7k',url:'/catalogo/mujerblack/400278985779-chloe-fuente.webp',width:1000,height:1000,content:[185,540,815,840],scale:1000/700,origin:'50% 100%',frameColor:undefined},
 {productId:'prod_o60590xtnrkQr',url:'/catalogo/mujerblack/400284140926-joss-fuente.webp',width:1000,height:1000,content:[165,455,835,825],scale:1000/750,origin:'50% 100%',frameColor:undefined},
 {productId:'prod_TfeeKEW0dMt2z',url:'/catalogo/mujerblack/400282596862-kinley-black-refinada.webp',width:1254,height:1254,content:[110,313,1119,966],scale:1.12,origin:'center',frameColor:undefined},
 {productId:'prod_A4jXASr8YGrnr',url:'/catalogo/mujerblack/400280314390-mimi-white-refinada.webp',width:1254,height:1254,content:[75,318,1109,1044],scale:1.08,origin:'center',frameColor:undefined},
] as const
export function encuadreNativoRevisado(productId:string,url:string,width:number,height:number){
 return ENCUADRES_NATIVOS_REVISADOS.find(f=>f.productId===productId&&f.url===url&&f.width===width&&f.height===height)
}
export function encuadreFotoRevisada(productId:string,url:string,width:number,height:number){
 return encuadreNativoRevisado(productId,url,width,height)??ENCUADRES_LOCALES_REVISADOS.find(f=>f.productId===productId&&f.url===url&&f.width===width&&f.height===height)
}
// The approved original photo is a stable fallback. Browsers request an
// appropriately sized optimized WebP for ordinary cards; optically reviewed
// crops retain the exact original dimensions used by their framing assertions.
const CATALOG_CARD_SIZES='(max-width: 359px) calc(100vw - 32px), (max-width: 699px) calc((100vw - 45px) / 2), (max-width: 1050px) calc((100vw - 92px) / 3), (max-width: 1408px) calc((100vw - 138px) / 3), 424px'
function puedeOptimizarFoto(url:string){
 // The URL has already been validated by fotoCatalogoPublica; only immutable
 // local gallery images or exact public Whop upload paths enter the optimizer.
 return url.startsWith('/catalogo/mujerblack/')||/^https:\/\/assets-2-prod\.whop\.com\/public\/uploads\/\d{4}-\d{2}-\d{2}\/[a-f0-9-]{36}\/image\.(?:webp|png|jpe?g)$/i.test(url)
}
function responsivePhoto(url:string){
 return [256,384,640,828,1080,1200].map(w=>`/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75 ${w}w`).join(', ')
}
// These five reviewed models have separate size products but byte-identical
// editorial WebP files. Alias only the optimizer request for an exact approved
// product+photo pair, retaining each product's original src and fallback.
const FOTOS_IDENTICAS_REVISADAS=[
 {productId:'prod_3IBM9iEDeejwi',url:'/catalogo/mujerblack/reto-2026-row-419-editorial.webp',canonId:'prod_z0ecaQb8STHws',canonUrl:'/catalogo/mujerblack/reto-2026-row-418-editorial.webp'},
 {productId:'prod_zi6eWXrDlTcU7',url:'/catalogo/mujerblack/reto-2026-row-426-editorial.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-editorial.webp'},
 {productId:'prod_zGsxh9dgytH4w',url:'/catalogo/mujerblack/reto-2026-row-427-editorial.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-editorial.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',url:'/catalogo/mujerblack/reto-2026-row-436-editorial.webp',canonId:'prod_eff1x8h7SQ5AF',canonUrl:'/catalogo/mujerblack/reto-2026-row-435-editorial.webp'},
 {productId:'prod_XHjxI42xCivEb',url:'/catalogo/mujerblack/reto-2026-row-454-editorial.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-editorial.webp'},
 {productId:'prod_g33Q6pmTyDh9j',url:'/catalogo/mujerblack/reto-2026-row-455-editorial.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-editorial.webp'},
 {productId:'prod_cWUnqouK4dkka',url:'/catalogo/mujerblack/reto-2026-row-459-editorial.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-editorial.webp'},
 {productId:'prod_XA1pZKP4At70K',url:'/catalogo/mujerblack/reto-2026-row-460-editorial.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-editorial.webp'},
 {productId:'prod_3IBM9iEDeejwi',url:'/catalogo/mujerblack/reto-2026-row-419-flor-v2.webp',canonId:'prod_z0ecaQb8STHws',canonUrl:'/catalogo/mujerblack/reto-2026-row-418-flor-v2.webp'},
 {productId:'prod_zi6eWXrDlTcU7',url:'/catalogo/mujerblack/reto-2026-row-426-flor-v2.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v2.webp'},
 {productId:'prod_zGsxh9dgytH4w',url:'/catalogo/mujerblack/reto-2026-row-427-flor-v2.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v2.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',url:'/catalogo/mujerblack/reto-2026-row-436-flor-v2.webp',canonId:'prod_eff1x8h7SQ5AF',canonUrl:'/catalogo/mujerblack/reto-2026-row-435-flor-v2.webp'},
 {productId:'prod_XHjxI42xCivEb',url:'/catalogo/mujerblack/reto-2026-row-454-flor-v2.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v2.webp'},
 {productId:'prod_g33Q6pmTyDh9j',url:'/catalogo/mujerblack/reto-2026-row-455-flor-v2.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v2.webp'},
 {productId:'prod_cWUnqouK4dkka',url:'/catalogo/mujerblack/reto-2026-row-459-flor-v2.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-flor-v2.webp'},
 {productId:'prod_XA1pZKP4At70K',url:'/catalogo/mujerblack/reto-2026-row-460-flor-v2.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-flor-v2.webp'},
 {productId:'prod_3IBM9iEDeejwi',url:'/catalogo/mujerblack/reto-2026-row-419-flor-v3.webp',canonId:'prod_z0ecaQb8STHws',canonUrl:'/catalogo/mujerblack/reto-2026-row-418-flor-v3.webp'},
 {productId:'prod_zi6eWXrDlTcU7',url:'/catalogo/mujerblack/reto-2026-row-426-flor-v3.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v3.webp'},
 {productId:'prod_zGsxh9dgytH4w',url:'/catalogo/mujerblack/reto-2026-row-427-flor-v3.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v3.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',url:'/catalogo/mujerblack/reto-2026-row-436-flor-v3.webp',canonId:'prod_eff1x8h7SQ5AF',canonUrl:'/catalogo/mujerblack/reto-2026-row-435-flor-v3.webp'},
 {productId:'prod_XHjxI42xCivEb',url:'/catalogo/mujerblack/reto-2026-row-454-flor-v3.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v3.webp'},
 {productId:'prod_g33Q6pmTyDh9j',url:'/catalogo/mujerblack/reto-2026-row-455-flor-v3.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v3.webp'},
 {productId:'prod_cWUnqouK4dkka',url:'/catalogo/mujerblack/reto-2026-row-459-flor-v4.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-flor-v4.webp'},
 {productId:'prod_XA1pZKP4At70K',url:'/catalogo/mujerblack/reto-2026-row-460-flor-v4.webp',canonId:'prod_pgLdtS43h2a1v',canonUrl:'/catalogo/mujerblack/reto-2026-row-458-flor-v4.webp'},
 {productId:'prod_3IBM9iEDeejwi',url:'/catalogo/mujerblack/reto-2026-row-419-flor-v4.webp',canonId:'prod_z0ecaQb8STHws',canonUrl:'/catalogo/mujerblack/reto-2026-row-418-flor-v4.webp'},
 {productId:'prod_zi6eWXrDlTcU7',url:'/catalogo/mujerblack/reto-2026-row-426-flor-v4.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v4.webp'},
 {productId:'prod_zGsxh9dgytH4w',url:'/catalogo/mujerblack/reto-2026-row-427-flor-v4.webp',canonId:'prod_zd2L17SrN3Z8F',canonUrl:'/catalogo/mujerblack/reto-2026-row-425-flor-v4.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',url:'/catalogo/mujerblack/reto-2026-row-436-flor-v4.webp',canonId:'prod_eff1x8h7SQ5AF',canonUrl:'/catalogo/mujerblack/reto-2026-row-435-flor-v4.webp'},
 {productId:'prod_XHjxI42xCivEb',url:'/catalogo/mujerblack/reto-2026-row-454-flor-v4.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v4.webp'},
 {productId:'prod_g33Q6pmTyDh9j',url:'/catalogo/mujerblack/reto-2026-row-455-flor-v4.webp',canonId:'prod_rhTVj6lsEJ2xr',canonUrl:'/catalogo/mujerblack/reto-2026-row-453-flor-v4.webp'},
 {productId:'prod_3IBM9iEDeejwi',url:'/catalogo/mujerblack/reto-2026-row-419-flor-v5.webp',canonId:'prod_z0ecaQb8STHws',canonUrl:'/catalogo/mujerblack/reto-2026-row-418-flor-v5.webp'},
 {productId:'prod_46d2o7Cf2Qhpc',url:'/catalogo/mujerblack/reto-2026-row-436-flor-v5.webp',canonId:'prod_eff1x8h7SQ5AF',canonUrl:'/catalogo/mujerblack/reto-2026-row-435-flor-v5.webp'},
] as const
export function fuenteOptimizadaCatalogo(raw:unknown,productId:string):string|null{
 const aprobada=fotoCatalogoPublica(raw,productId)
 if(!aprobada)return null
 const exacta=FOTOS_IDENTICAS_REVISADAS.find(f=>f.productId===productId&&f.url===aprobada)
 return exacta&&fotoCatalogoPublica(exacta.canonUrl,exacta.canonId)===exacta.canonUrl?exacta.canonUrl:aprobada
}
function Foto({producto,agotado=false}:{producto:MirrorItem;agotado?:boolean}){
 const [fallo,setFallo]=useState<string|null>(null),[medida,setMedida]=useState<{url:string;width:number;height:number}|null>(null),[falloOptimizado,setFalloOptimizado]=useState<string|null>(null)
 const url=producto.fotoUrl?fotoCatalogoPublica(producto.fotoUrl,producto.id):null
 const revisar=!!url&&[...ENCUADRES_NATIVOS_REVISADOS,...ENCUADRES_LOCALES_REVISADOS].some(f=>f.productId===producto.id&&f.url===url)
 const fuenteOptimizacion=url?fuenteOptimizadaCatalogo(url,producto.id):null
 const srcSet=url&&fuenteOptimizacion&&!revisar&&falloOptimizado!==url&&puedeOptimizarFoto(fuenteOptimizacion)?responsivePhoto(fuenteOptimizacion):undefined
 const encuadre=url&&medida?.url===url?encuadreFotoRevisada(producto.id,url,medida.width,medida.height):undefined
 // React hydration can attach after a cached image has fired its load event. Read the
 // same dimensions at attachment, and ignore repeat observations to avoid render loops.
 function medir(imagen:HTMLImageElement){
  if(!url||!revisar)return
  const {naturalWidth:width,naturalHeight:height}=imagen
  if(!width||!height){if(fallo!==url)setFallo(url);return}
  if(medida?.url!==url||medida.width!==width||medida.height!==height)setMedida({url,width,height})
 }
 return <div className="relative flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-[20px] bg-[#F5F1ED] p-0 text-center text-xs text-[#746A64]" style={encuadre?.frameColor&&fallo!==url?{backgroundColor:encuadre.frameColor}:undefined}>{url&&fallo!==url?<img src={url} srcSet={srcSet} sizes={srcSet?CATALOG_CARD_SIZES:undefined} alt={producto.nombre} loading="lazy" decoding="async" referrerPolicy="no-referrer" ref={imagen=>{if(imagen?.complete)medir(imagen)}} onLoad={e=>medir(e.currentTarget)} onError={()=>srcSet?setFalloOptimizado(url):setFallo(url)} className="h-full w-full object-contain" style={{transform:encuadre?`scale(${encuadre.scale})`:'none',transformOrigin:encuadre?.origin??'center'}}/>:'Foto pendiente'}{agotado&&<span className="sd-catalog-stock-badge" role="status">AGOTADO</span>}</div>
}
export function checkoutURL(raw:unknown,general=false):string|null{
 if(typeof raw!=='string'||raw.length>300)return null
 const checkout=/^https:\/\/whop\.com\/checkout\/ch_[A-Za-z0-9]{1,80}\/?$/
 const plan=/^https:\/\/whop\.com\/(?:(?:mujerblack\/)?[a-z0-9][a-z0-9-]{0,159}\/)?checkout\/plan_[A-Za-z0-9]{1,80}\/?$/
 return (general?plan:checkout).test(raw)?raw:null
}
function mensajeCompraNoDisponible(status:number,diagnostic:unknown){
 if(status===422){
  switch(diagnostic){
   case 'permission_application_required':case 'permission_global_disabled':case 'permission_global_rate':case 'permission_target_archived':return 'Este producto todavía no está habilitado para comprar desde este catálogo.'
   case 'product_sold_out':return 'Sin stock.'
   case 'product_stock':return 'No pudimos confirmar stock disponible para este producto.'
   case 'product_price':return 'El precio del producto cambió. Actualizá el catálogo para comprobarlo.'
   case 'product_product_visibility':case 'product_variant_availability':case 'product_default_variant':return 'Este producto no está disponible para comprar en este momento.'
  }
 }
 return 'No pudimos comprobar el enlace. Actualizá para volver a intentarlo.'
}
function PersonalBuy({alias,id,general=false,onAgotado}:{alias?:string;id:string;general?:boolean;onAgotado:()=>void}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');const [failed,setFailed]=useState(false),lock=useRef(false)
 async function go(){if(lock.current||busy||failed||!general&&!alias)return;lock.current=true;setBusy(true);setMessage('');try{const endpoint=general?'/api/catalogo/publico/checkout-general':'/api/catalogo/'+encodeURIComponent(alias!)+'/checkout',r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId:id}),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(60000)}),d=await r.json(),url=checkoutURL(d?.url,general);if(!r.ok){if(r.status===422&&d?.diagnostic==='product_sold_out'){onAgotado();return}setFailed(true);setMessage(mensajeCompraNoDisponible(r.status,d?.diagnostic));return}if(!url||!d||Object.keys(d).join(',')!=='url')throw Error();window.location.assign(url)}catch{setFailed(true);setMessage(mensajeCompraNoDisponible(0,null))}finally{lock.current=false;setBusy(false)}}
 return <div className="mt-3" aria-busy={busy}><button type="button" disabled={busy||failed} onClick={()=>void go()} className="flex min-h-11 w-full items-center justify-center rounded-full bg-[#294A38] px-2 py-2 text-center text-xs font-medium text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{busy?'Comprobando…':general?'Comprar en Whop':'Comprar'}</button>{message&&<p role="alert" className="mt-2 text-xs text-[#655B56]">{message}</p>}{failed&&<button type="button" onClick={()=>window.location.reload()} className="mt-2 min-h-11 text-sm font-medium text-[#294A38] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Actualizar y reintentar</button>}</div>
}
function MirrorCard({p,comprasGenerales,checkoutAlias,comprable}:{p:MirrorItem;comprasGenerales:boolean;checkoutAlias?:string;comprable:boolean}){
 const [agotadoObservado,setAgotadoObservado]=useState<MirrorItem|null>(null)
 // A refreshed server snapshot can remove a temporary checkout-time sold-out status.
 const agotado=p.agotado===true||agotadoObservado===p
 return <article data-stock-status={agotado?'agotado':undefined} className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4">
  <Foto producto={p} agotado={agotado}/>
  <p className="mt-3 text-xs font-medium tracking-wide text-[#294A38]">{WHOP_MIRROR_CATEGORY_LABELS[p.categoria]??'Otros productos'}</p>
  <h2 className="mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg">{p.nombre}</h2>
  <p className="mt-auto pt-3 text-base font-semibold tabular-nums text-[#294A38]">{formatearARS(p.precioARS)} <span className="text-xs font-normal">ARS</span></p>
  <div className="sd-catalog-envio-producto"><strong>ENVÍO NO INCLUIDO</strong></div>
  {agotado?<button type="button" disabled className="sd-catalog-stock-action">Sin stock por el momento</button>:(checkoutAlias||comprasGenerales)&&(comprable?<PersonalBuy alias={checkoutAlias} id={p.id} general={!checkoutAlias&&comprasGenerales} onAgotado={()=>setAgotadoObservado(p)}/>:<p className='mt-3 text-xs text-[#746A64]'>Compra no disponible</p>)}
 </article>
}
export default function WhopMirrorCards({productos,comprasGenerales=false,checkoutAlias,checkoutProductIds=[]}:{productos:MirrorItem[];comprasGenerales?:boolean;checkoutAlias?:string;checkoutProductIds?:string[]}){
 return <>{productos.map(p=><MirrorCard key={p.id} p={p} comprasGenerales={comprasGenerales} checkoutAlias={checkoutAlias} comprable={checkoutProductIds.includes(p.id)}/>)}</>
}
