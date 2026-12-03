'use client'

import { filtrarCatalogoReto, type ProductoPublicoReto } from '@/lib/reto-catalogo'
import { filtrarEspejoWhop, WHOP_MIRROR_CATEGORY_LABELS, type MirrorItem, type WhopMirrorCategory } from '@/lib/whop-public-catalog'

export type CategoriaCatalogoPublico = WhopMirrorCategory | 'todas'

const categorias = ['todas', 'maquillaje', 'carteras', 'perfumes', 'ropa-interior', 'otras'] as const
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

function variante(p: MirrorItem) {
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

// The manual catalogue has no "otras" category; this filter is exclusive to the
// public mirror. Both views reuse the existing search/normalization rules.
export function filtrarCatalogoPublico(
  manual: readonly ProductoPublicoReto[],
  espejo: readonly MirrorItem[],
  busqueda: string,
  categoria: CategoriaCatalogoPublico,
) {
  return {
    manual: categoria === 'otras' ? [] : filtrarCatalogoReto(manual, busqueda, categoria, 'todos'),
    espejo: filtrarEspejoWhop(ordenarVariantesCatalogo(espejo), busqueda, categoria),
  }
}

export default function CatalogoFiltrosPublicos({ busqueda, alBuscar, categoria, alCategoria }: {
  busqueda: string
  alBuscar: (valor: string) => void
  categoria: CategoriaCatalogoPublico
  alCategoria: (valor: CategoriaCatalogoPublico) => void
}) {
  return <section aria-label="Buscar productos">
    <div>
      <label>Buscar
        <input type="search" value={busqueda} maxLength={120} onChange={e => alBuscar(e.target.value)} placeholder="Nombre, categoría o marca" />
      </label>
    </div>
    <div role="group" aria-label="Categorías">
      {categorias.map(valor => <button key={valor} type="button" aria-pressed={categoria === valor} onClick={() => alCategoria(valor)} className="sd-catalog-filter">
        {valor === 'todas' ? 'Todos' : WHOP_MIRROR_CATEGORY_LABELS[valor]}
      </button>)}
    </div>
  </section>
}
