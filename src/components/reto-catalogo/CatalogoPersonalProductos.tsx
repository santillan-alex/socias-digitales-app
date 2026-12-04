'use client'

import { Fragment, useState, type ReactNode } from 'react'
import CatalogoFiltrosPublicos, { filtrarCatalogoPublico, type CategoriaCatalogoPublico, type OrdenCatalogoPublico } from './CatalogoFiltrosPublicos'
import type { ProductoPublicoReto } from '@/lib/reto-catalogo'
import type { MirrorPublic } from '@/lib/whop-public-catalog'

type Slot = { id: string; tarjeta: ReactNode }

// The route supplies already-projected public products and server-authorized
// card slots. Search never requests or reconstructs any affiliate/checkout URL.
export default function CatalogoPersonalProductos({ manual, espejo, manualCards, espejoCards }: {
  manual: readonly ProductoPublicoReto[]
  espejo: MirrorPublic
  manualCards: readonly Slot[]
  espejoCards: readonly Slot[]
}) {
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState<CategoriaCatalogoPublico>('todas')
  const [orden,setOrden]=useState<OrdenCatalogoPublico>('recomendados')
  const filtrado = filtrarCatalogoPublico(manual, espejo.productos, busqueda, categoria, orden)
  const tarjetasManuales = new Map(manualCards.map(slot => [slot.id, slot.tarjeta]))
  const tarjetasEspejo = new Map(espejoCards.map(slot => [slot.id, slot.tarjeta]))
  const total = filtrado.ordenados.length
  const hayFiltros = Boolean(busqueda || categoria !== 'todas')
  const hayCatalogo = manual.length + espejo.productos.length > 0

  if (!hayCatalogo) return null

  return <>
    <CatalogoFiltrosPublicos busqueda={busqueda} alBuscar={setBusqueda} categoria={categoria} alCategoria={setCategoria} orden={orden} alOrden={setOrden} />
    <div className="sd-catalog-results">
      <p role="status">{espejo.estado === 'lista'
        ? <>{total} {total === 1 ? 'producto' : 'productos'}{hayFiltros ? ' en tu selección' : ' para descubrir'}</>
        : <>{total} {total === 1 ? 'ficha disponible' : 'fichas disponibles'}</>}</p>
    </div>
    <div className="sd-catalog-grid">
      {filtrado.ordenados.map(f => <Fragment key={f.fuente+':'+f.producto.id}>{(f.fuente==='manual'?tarjetasManuales:tarjetasEspejo).get(f.producto.id)}</Fragment>)}
      {!total && <article className="sd-catalog-empty">
        <h2>Sin coincidencias</h2>
        <p>Probá otra búsqueda o categoría.</p>
        <button type="button" className="sd-catalog-primary" onClick={() => { setBusqueda(''); setCategoria('todas') }}>Ver todos los productos</button>
      </article>}
    </div>
  </>
}
