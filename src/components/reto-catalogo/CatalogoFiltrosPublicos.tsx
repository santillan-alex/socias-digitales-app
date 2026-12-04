'use client'

import { filtrarCatalogoReto, type ProductoPublicoReto } from '@/lib/reto-catalogo'
import { filtrarEspejoWhop, WHOP_MIRROR_CATEGORY_LABELS, type MirrorItem, type WhopMirrorCategory } from '@/lib/whop-public-catalog'

export type CategoriaCatalogoPublico = WhopMirrorCategory | 'todas'

const categorias = ['todas', 'carteras', 'perfumes', 'maquillaje', 'ropa-interior', 'otras'] as const
const ORDENES = {recomendados:'Recomendados', 'mayor-precio':'Mayor precio', 'menor-precio':'Menor precio', az:'A–Z'} as const
export type OrdenCatalogoPublico = keyof typeof ORDENES
export type FilaCatalogoPublico = {fuente:'manual'; producto:ProductoPublicoReto} | {fuente:'espejo'; producto:MirrorItem}
const ordenTalles = { XS: 0, S: 1, M: 2, L: 3, XL: 4 } as const
type Talle = keyof typeof ordenTalles

// Exact variants verified against the inventory's product rows. In particular,
// the XL black/rose model has a different title prefix from its M and L siblings.
// Group identity affects display order only: it never changes a product or link.
const gruposRevisados = [
  ['prod_bGVXvMdXS1CDu', 'prod_QsCghz7akJ2b5'], // 396, 397
  ['prod_z0ecaQb8STHws', 'prod_3IBM9iEDeejwi'], // 418, 419
  ['prod_zd2L17SrN3Z8F', 'prod_zi6eWXrDlTcU7', 'prod_zGsxh9dgytH4w'], // 425–427
  ['prod_eff1x8h7SQ5AF', 'prod_46d2o7Cf2Qhpc'], // 435, 436
  ['prod_rhTVj6lsEJ2xr', 'prod_XHjxI42xCivEb', 'prod_g33Q6pmTyDh9j'], // 453–455
  ['prod_pgLdtS43h2a1v', 'prod_cWUnqouK4dkka', 'prod_XA1pZKP4At70K'], // 458–460
] as const
const grupoPorId = new Map<string, string>(gruposRevisados.flatMap((ids, indice) =>
  ids.map(id => [id, `revisado:${indice}`] as const)))

function variante(p: Pick<MirrorItem,'id'|'nombre'|'categoria'>) {
  // Strip only the exact trailing size label. Do not normalize the model itself
  // (case, punctuation, color, brand or other descriptive words).
  const coincidencia = p.nombre.match(/^(.+) – TALLE (XS|S|M|L|XL)$/)
  if (!coincidencia) return null
  const talle = coincidencia[2] as Talle
  return {
    clave: grupoPorId.get(p.id) ?? `nombre:${p.categoria}\u0000${coincidencia[1]}`,
    orden: ordenTalles[talle],
  }
}

export function ordenarVariantesCatalogo(productos: readonly MirrorItem[]): MirrorItem[] {
  const grupos = new Map<string, { items: { producto: MirrorItem; orden: number; indice: number }[]; talles: Set<number> }>()
  const variantes = productos.map(variante)
  productos.forEach((producto, indice) => {
    const v = variantes[indice]
    if (!v) return
    const grupo = grupos.get(v.clave) ?? { items: [], talles: new Set<number>() }
    grupo.items.push({ producto, orden: v.orden, indice })
    grupo.talles.add(v.orden)
    grupos.set(v.clave, grupo)
  })
  const vistos = new Set<string>()
  const resultado: MirrorItem[] = []
  productos.forEach((producto, indice) => {
    const v = variantes[indice]
    const grupo = v && grupos.get(v.clave)
    // Singletons and repeated copies of only one size remain in their original
    // positions; the rule is specifically for different sizes of a model.
    if (!v || !grupo || grupo.talles.size < 2) {
      resultado.push(producto)
      return
    }
    if (vistos.has(v.clave)) return
    vistos.add(v.clave)
    resultado.push(...grupo.items.sort((a, b) => a.orden - b.orden || a.indice - b.indice).map(x => x.producto))
  })
  return resultado
}

// Editorial order only: never change catalogue categories, products, plans,
// identifiers, price, stock, permissions or affiliate/checkout destinations.
const normalizar = (nombre:string) => nombre.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es')
const alfabetico = new Intl.Collator('es-AR',{sensitivity:'base',numeric:true})
export function prioridadCatalogoPublico(p: FilaCatalogoPublico['producto']): number {
  const t=normalizar(p.nombre)
  if (p.categoria==='ropa-interior') return 6
  if (p.categoria==='perfumes'||/\b(perfumes?|parfum|fragancias?|colonia|fragrance)\b/.test(t)) return 3
  // Jewelry names can mention a bag charm; match the actual accessory first.
  if (/\b(pulseras?|charms?|aritos?|aretes?|aros?|joyas?|joyeria|collares?|anillos?|bracelets?|earrings?|necklaces?|jewelry|jewellery|relojes?|llaveros?|accesorios?)\b/.test(t)) return 4
  if (/\b(mochilas?|backpacks?|rucksacks?)\b/.test(t)) return 1
  if (/\b(billeteras?|monederos?|wallets?|cardholders?|tarjeter[ao]s?)\b/.test(t)) return 2
  if (p.categoria==='carteras'||/\b(carteras?|bolsos?|crossbody|crossbag|shoulderbags?|handbags?|totebags?|totes?|bags?|shopper)\b/.test(t)) return 0
  if (p.categoria==='maquillaje'||/\b(cremas?|skincare|cosmeticos?|belleza|maquillaje|labiales?|labios|lip|gloss|makeup|mascara)\b/.test(t)) return 5
  return 7
}
// Recognizable brand names prioritize the photographed bags as an editorial
// choice, not a claim about their intrinsic quality or authenticity.
function marcaBolso(p: FilaCatalogoPublico['producto']) {
  const t=normalizar(p.nombre+('marca' in p?' '+p.marca:''))
  return /\bmichael kors\b/.test(t)?0:/\bguess\b/.test(t)?1:/\btommy(?: hilfiger)?\b/.test(t)?2:3
}
const tieneFoto=(p:FilaCatalogoPublico['producto'])=>p.foto===true||p.foto==='disponible'
function precioConocido(fila:FilaCatalogoPublico):number|null {
  // Manual information-only cards have no public price. Never fabricate one.
  if(fila.fuente!=='espejo'||typeof fila.producto.precioARS!=='string'||!/^\d{1,10}(?:\.\d{1,6})?$/.test(fila.producto.precioARS))return null
  const n=Number(fila.producto.precioARS)
  return Number.isFinite(n)&&n>0?n:null
}
type Ordenada = {fila:FilaCatalogoPublico; indice:number; variante:ReturnType<typeof variante>; precio:number|null}
type Bloque = {items:Ordenada[]; indice:number; prioridad:number; foto:number; marca:number; nombre:string; precio:number|null}
function crearBloque(items:Ordenada[]):Bloque {
  const primer=items[0]
  const prioridad=prioridadCatalogoPublico(primer.fila.producto)
  const nombres=items.map(x=>items.length>1?x.fila.producto.nombre.replace(/ – TALLE (XS|S|M|L|XL)$/,''):x.fila.producto.nombre)
  return {items,indice:primer.indice,prioridad,foto:items.some(x=>tieneFoto(x.fila.producto))?0:1,marca:prioridad===0?Math.min(...items.map(x=>marcaBolso(x.fila.producto))):0,nombre:nombres.sort(alfabetico.compare)[0],precio:primer.precio}
}
export function ordenarCatalogoPublico(filas:readonly FilaCatalogoPublico[],orden:OrdenCatalogoPublico='recomendados'):FilaCatalogoPublico[] {
  const porPrecio=orden==='mayor-precio'||orden==='menor-precio'
  const items=filas.map((fila,indice):Ordenada=>({fila,indice,variante:variante(fila.producto),precio:precioConocido(fila)}))
  const grupos=new Map<string,Ordenada[]>()
  const clave=(item:Ordenada)=>item.variante?`${item.fila.fuente}:${item.variante.clave}${porPrecio?':'+String(item.precio):''}`:null
  for(const item of items){const k=clave(item);if(k){const grupo=grupos.get(k)??[];grupo.push(item);grupos.set(k,grupo)}}
  const vistos=new Set<string>(),bloques:Bloque[]=[]
  for(const item of items){
    const k=clave(item),grupo=k?grupos.get(k):undefined
    if(!k||!grupo||new Set(grupo.map(x=>x.variante!.orden)).size<2){bloques.push(crearBloque([item]));continue}
    if(vistos.has(k))continue
    vistos.add(k)
    const bloque=crearBloque(grupo)
    // All variants retain original identity, stable duplicates, and XS–XL.
    bloque.items=grupo.slice().sort((a,b)=>a.variante!.orden-b.variante!.orden||a.indice-b.indice)
    bloques.push(bloque)
  }
  bloques.sort((a,b)=>{
    if(porPrecio){
      // Unpriced cards go last in either direction. Keep same-price model
      // variants adjacent; different prices must respect the global order.
      if(a.precio===null||b.precio===null)return (a.precio===null?1:0)-(b.precio===null?1:0)||a.indice-b.indice
      return (orden==='mayor-precio'?b.precio-a.precio:a.precio-b.precio)||a.indice-b.indice
    }
    if(orden==='az')return alfabetico.compare(a.nombre,b.nombre)||a.indice-b.indice
    return a.prioridad-b.prioridad||a.foto-b.foto||a.marca-b.marca||a.indice-b.indice
  })
  return bloques.flatMap(b=>b.items.map(x=>x.fila))
}

// The manual catalogue has no "otras" category; preserve existing search and
// category semantics, then order the already authorized cards across sources.
export function filtrarCatalogoPublico(
  manual: readonly ProductoPublicoReto[],
  espejo: readonly MirrorItem[],
  busqueda: string,
  categoria: CategoriaCatalogoPublico,
  orden: OrdenCatalogoPublico='recomendados',
) {
  const fichasManuales=categoria==='otras'?[]:filtrarCatalogoReto(manual,busqueda,categoria,'todos')
  const fichasEspejo=filtrarEspejoWhop(espejo,busqueda,categoria)
  const ordenados=ordenarCatalogoPublico([
    ...fichasManuales.map(producto=>({fuente:'manual' as const,producto})),
    ...fichasEspejo.map(producto=>({fuente:'espejo' as const,producto})),
  ],orden)
  return {manual:ordenados.flatMap(f=>f.fuente==='manual'?[f.producto]:[]),espejo:ordenados.flatMap(f=>f.fuente==='espejo'?[f.producto]:[]),ordenados}
}

export default function CatalogoFiltrosPublicos({ busqueda, alBuscar, categoria, alCategoria, orden, alOrden }: {
  busqueda: string
  alBuscar: (valor: string) => void
  categoria: CategoriaCatalogoPublico
  alCategoria: (valor: CategoriaCatalogoPublico) => void
  orden: OrdenCatalogoPublico
  alOrden: (valor: OrdenCatalogoPublico) => void
}) {
  return <section aria-label="Buscar productos">
    <div className="sd-catalog-search-controls">
      <label>Buscar
        <input type="search" value={busqueda} maxLength={120} onChange={e => alBuscar(e.target.value)} placeholder="Nombre, categoría o marca" />
      </label>
      <label>Ordenar
        <select value={orden} onChange={e=>{const value=e.target.value;if(Object.hasOwn(ORDENES,value))alOrden(value as OrdenCatalogoPublico)}}>
          {(Object.entries(ORDENES) as [OrdenCatalogoPublico,string][]).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
    <div role="group" aria-label="Categorías">
      {categorias.map(valor => <button key={valor} type="button" aria-pressed={categoria === valor} onClick={() => alCategoria(valor)} className="sd-catalog-filter">
        {valor === 'todas' ? 'Todos' : WHOP_MIRROR_CATEGORY_LABELS[valor]}
      </button>)}
    </div>
  </section>
}
