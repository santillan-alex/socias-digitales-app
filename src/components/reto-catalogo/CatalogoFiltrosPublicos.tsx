'use client'

import { filtrarCatalogoReto, type ProductoPublicoReto } from '@/lib/reto-catalogo'
import { filtrarEspejoWhop, WHOP_MIRROR_CATEGORY_LABELS, type MirrorItem, type WhopMirrorCategory } from '@/lib/whop-public-catalog'

export type CategoriaCatalogoPublico = WhopMirrorCategory | 'todas'

const categorias = ['todas', 'maquillaje', 'carteras', 'perfumes', 'ropa-interior', 'otras'] as const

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
    espejo: filtrarEspejoWhop(espejo, busqueda, categoria),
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
