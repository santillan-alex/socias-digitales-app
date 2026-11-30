export const RETO_CATEGORIAS = ['maquillaje', 'carteras', 'perfumes', 'ropa-interior'] as const
export const RETO_ESTADOS = ['borrador', 'publicado', 'archivado'] as const
export const RETO_NOMBRES_CATEGORIA = { maquillaje: 'Maquillaje', carteras: 'Carteras', perfumes: 'Perfumes', 'ropa-interior': 'Ropa interior' } as const
export const RETO_NOMBRES_ESTADO = { borrador: 'Borrador', publicado: 'Publicado', archivado: 'Archivado' } as const
export type CategoriaReto = typeof RETO_CATEGORIAS[number]
export type EstadoReto = typeof RETO_ESTADOS[number]
export const RETO_MAX_PRODUCTOS = 500
export const RUTA_PUBLICA_CATALOGO_RETO = '/catalogo'
// Apex is optional only after its independent routing is verified by the operator.
export function urlCompartirCatalogoReto(origen: unknown) {
  const defaultOrigin = 'https://app.sociasdigitales.com'
  const autorizado = typeof origen === 'string' ? origen.trim().replace(/\/$/, '') : ''
  const elegido = autorizado === 'https://sociasdigitales.com' || autorizado === defaultOrigin ? autorizado : defaultOrigin
  return elegido + RUTA_PUBLICA_CATALOGO_RETO
}
export const RETO_MAX_FOTO_BYTES = 3 * 1024 * 1024
export const RETO_FOTO_FORMATOS = ['image/jpeg', 'image/png', 'image/webp'] as const
export interface DatosProductoReto {
  nombre: string
  descripcion: string
  categoria: CategoriaReto
  marca: string
  opciones: string
  estado: EstadoReto
  foto_ref: string | null
}
export interface ProductoReto extends Omit<DatosProductoReto, 'foto_ref'> {
  id: string
  version: number
  foto: boolean
  // Only included in the authenticated admin projection, never the student DTO.
  foto_ref?: string | null
  actualizado_en: string
}
export type CatalogoReto = { estado: 'lista'; productos: ProductoReto[] } | { estado: 'error'; mensaje: string }
export type ProductoPublicoReto = Pick<ProductoReto, 'id' | 'nombre' | 'descripcion' | 'categoria' | 'marca' | 'opciones' | 'foto'>
export type CatalogoPublicoReto = { estado: 'lista'; productos: ProductoPublicoReto[] } | { estado: 'error'; mensaje: string }
export function idReto(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value) }
export function refFotoReto(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
export function versionReto(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 1 && Number(value) < 1_000_000_000 }
function objeto(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value) }
function texto(value: unknown, campo: string, max: number, multilinea = false) {
  if (typeof value !== 'string') throw new Error(`Revisá ${campo}.`)
  const result = value.replace(/\r\n?/g, '\n').trim()
  const comprobable = multilinea ? result.replace(/[\n\t]/g, '') : result
  if (result.length > max || /\p{Cc}/u.test(comprobable)) throw new Error(`Revisá ${campo}.`)
  return result
}
export function validarProductoReto(input: unknown): DatosProductoReto {
  if (!objeto(input) || Object.keys(input).sort().join(',') !== 'categoria,descripcion,estado,foto_ref,marca,nombre,opciones') throw new Error('Revisá la ficha del producto.')
  const nombre = texto(input.nombre, 'el nombre', 120), descripcion = texto(input.descripcion, 'la descripción', 1200, true), marca = texto(input.marca, 'la marca', 100), opciones = texto(input.opciones, 'las opciones', 300)
  if (!nombre) throw new Error('Ingresá el nombre.')
  if (!RETO_CATEGORIAS.includes(input.categoria as CategoriaReto)) throw new Error('Elegí una categoría.')
  if (!RETO_ESTADOS.includes(input.estado as EstadoReto)) throw new Error('Elegí un estado.')
  if (input.foto_ref !== null && !refFotoReto(input.foto_ref)) throw new Error('Revisá la foto.')
  if (input.estado === 'publicado' && (!descripcion || !input.foto_ref)) throw new Error('Completá la descripción y la foto antes de publicar.')
  return { nombre, descripcion, marca, opciones, categoria: input.categoria as CategoriaReto, estado: input.estado as EstadoReto, foto_ref: input.foto_ref as string | null }
}
export function datosProductoReto(producto: ProductoReto): DatosProductoReto {
  return { nombre: producto.nombre, descripcion: producto.descripcion, marca: producto.marca, opciones: producto.opciones, categoria: producto.categoria, estado: producto.estado, foto_ref: producto.foto_ref ?? null }
}
export function nuevoProductoReto(): DatosProductoReto { return { nombre: '', descripcion: '', marca: '', opciones: '', categoria: 'maquillaje', estado: 'borrador', foto_ref: null } }
export function productoRetoDto(raw: unknown, admin: boolean): ProductoReto {
  if (!objeto(raw) || !idReto(raw.id) || !versionReto(raw.version) || typeof raw.actualizado_en !== 'string' || !Number.isFinite(Date.parse(raw.actualizado_en))) throw new Error('Producto requiere revisión.')
  const datos = validarProductoReto({ nombre: raw.nombre, descripcion: raw.descripcion, marca: raw.marca, opciones: raw.opciones, categoria: raw.categoria, estado: raw.estado, foto_ref: raw.foto_ref })
  if (!admin && datos.estado !== 'publicado') throw new Error('Producto no disponible.')
  const { foto_ref, ...publicos } = datos
  return { id: raw.id, version: raw.version, actualizado_en: raw.actualizado_en, ...publicos, foto: foto_ref !== null, ...(admin ? { foto_ref } : {}) }
}
export function coincideProductoReto(dto: ProductoReto, datos: DatosProductoReto) {
  return Object.entries(datos).every(([clave, valor]) => dto[clave as keyof ProductoReto] === valor)
}
export function esProductoReto(value: unknown, admin: boolean): value is ProductoReto {
  if (!objeto(value) || typeof value.foto !== 'boolean' || (admin ? !(Object.hasOwn(value, 'foto_ref') && value.foto === (value.foto_ref !== null)) : Object.hasOwn(value, 'foto_ref'))) return false
  try { productoRetoDto({ ...value, foto_ref: admin ? value.foto_ref : value.foto ? '0'.repeat(64) : null }, admin); return true } catch { return false }
}
export function esCatalogoReto(value: unknown, admin: boolean): value is CatalogoReto {
  if (!objeto(value)) return false
  if (value.estado === 'error') return typeof value.mensaje === 'string'
  return value.estado === 'lista' && Array.isArray(value.productos) && value.productos.length <= RETO_MAX_PRODUCTOS && value.productos.every(p => esProductoReto(p, admin)) && new Set(value.productos.map((p: ProductoReto) => p.id)).size === value.productos.length
}
const normalizar = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim()
export function filtrarCatalogoReto<T extends ProductoReto | ProductoPublicoReto>(productos: readonly T[], busqueda: string, categoria: CategoriaReto | 'todas', estado: EstadoReto | 'todos') {
  const term = normalizar(busqueda)
  return productos.filter(p => (categoria === 'todas' || p.categoria === categoria) && (estado === 'todos' || 'estado' in p && p.estado === estado) && (!term || normalizar([p.nombre, p.descripcion, p.marca, p.opciones, RETO_NOMBRES_CATEGORIA[p.categoria]].join(' ')).includes(term)))
}
export function productoRetoPublico(raw: unknown): ProductoPublicoReto {
  const p = productoRetoDto(raw, false)
  // Projection is deliberately fixed: no revision, storage reference, timestamp or private data.
  return { id: p.id, nombre: p.nombre, descripcion: p.descripcion, categoria: p.categoria, marca: p.marca, opciones: p.opciones, foto: p.foto }
}
export function esProductoPublicoReto(value: unknown): value is ProductoPublicoReto {
  if (!objeto(value) || Object.keys(value).sort().join(',') !== 'categoria,descripcion,foto,id,marca,nombre,opciones' || !idReto(value.id) || value.foto !== true) return false
  try { validarProductoReto({ nombre: value.nombre, descripcion: value.descripcion, categoria: value.categoria, marca: value.marca, opciones: value.opciones, estado: 'publicado', foto_ref: '0'.repeat(64) }); return true } catch { return false }
}
export function esCatalogoPublicoReto(value: unknown): value is CatalogoPublicoReto {
  if (!objeto(value)) return false
  if (value.estado === 'error') return typeof value.mensaje === 'string'
  return value.estado === 'lista' && Array.isArray(value.productos) && value.productos.length <= RETO_MAX_PRODUCTOS && value.productos.every(esProductoPublicoReto) && new Set(value.productos.map((p: ProductoPublicoReto) => p.id)).size === value.productos.length
}

/** Reconcile an open public detail with a fresh published-only catalogue snapshot. */
export function reconciliarDetalleReto(catalogo: CatalogoPublicoReto, detalleId: string | null): { detalleId: string | null; retirado: boolean } {
  if (!detalleId) return { detalleId: null, retirado: false }
  if (catalogo.estado === 'error') return { detalleId: null, retirado: false }
  return catalogo.productos.some(producto => producto.id === detalleId)
    ? { detalleId, retirado: false }
    : { detalleId: null, retirado: true }
}
