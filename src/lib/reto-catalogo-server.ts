import 'server-only'
import { createHash } from 'node:crypto'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { createAdminClient } from './supabase/admin'
import { origenMetricasPermitido } from './metrics'
import { pedirR2, r2Configurado } from './r2-upload'
import { ImagenDemasiadoGrande, leerImagenAcotada } from './class-cover-server'
import { coincideProductoReto, idReto, productoRetoDto, productoRetoPublico, refFotoReto, RETO_FOTO_FORMATOS, RETO_MAX_FOTO_BYTES, RETO_MAX_PRODUCTOS, urlCompartirCatalogoReto, validarProductoReto, versionReto, type CatalogoReto, type CatalogoPublicoReto, type DatosProductoReto, type ProductoReto } from './reto-catalogo'

export class ErrorRetoCatalogo extends Error { constructor(public status: number, mensaje: string) { super(mensaje) } }
export const HEADERS_RETO_CATALOGO = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }
export const CAMPOS_RETO_PRODUCTOS = 'id,nombre,descripcion,categoria,marca,opciones,estado,foto_ref,version,actualizado_en'
export type SesionRetoCatalogo = { supabase: Awaited<ReturnType<typeof createClient>>; userId: string; admin: boolean }
type ErrorAcceso = { error: { status: number; mensaje: string } }
const sinAcceso = (): ErrorAcceso => ({ error: { status: 403, mensaje: 'Solo el equipo de Flor puede gestionar el catálogo.' } })
const fallo = (mensaje = 'No pudimos completar la operación. Volvé a intentar.') => new ErrorRetoCatalogo(503, mensaje)
export function obtenerUrlCompartirCatalogoReto() { return urlCompartirCatalogoReto(process.env.SOCIAS_CATALOGO_PUBLIC_ORIGIN) }
export function pilotoRetoHabilitado() { return process.env.SOCIAS_RETO_CATALOGO_HABILITADO === 'true' }
export async function autorizarRetoCatalogo(): Promise<SesionRetoCatalogo | ErrorAcceso> {
  if (!pilotoRetoHabilitado()) return { error: { status: 503, mensaje: 'El catálogo del Reto todavía está en preparación.' } }
  try {
    const supabase = await createClient(), { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return { error: { status: 401, mensaje: 'Iniciá sesión para ver el catálogo.' } }
    const perfil = await supabase.from('perfiles').select('id,rol,estado').eq('id', user.id).maybeSingle()
    if (perfil.error || !perfil.data || perfil.data.id !== user.id) return { error: { status: 503, mensaje: 'No pudimos comprobar tu acceso.' } }
    return perfil.data.rol === 'admin' ? { supabase, userId: user.id, admin: true } : sinAcceso()
  } catch (e) { unstable_rethrow(e); return { error: { status: 503, mensaje: 'No pudimos comprobar tu acceso.' } } }
}
export function responderRetoCatalogo(body: unknown, status = 200) { return Response.json(body, { status, headers: HEADERS_RETO_CATALOGO }) }
export async function ejecutarRetoCatalogo(request: Request, escritura: boolean, fn: (auth: SesionRetoCatalogo) => Promise<Response>) {
  if (escritura && !origenMetricasPermitido(request.headers.get('origin'), request.url, request.headers.get('host'))) return responderRetoCatalogo({ error: 'Solicitud no válida.' }, 403)
  if (new URL(request.url).search) return responderRetoCatalogo({ error: 'Consulta no válida.' }, 400)
  const auth = await autorizarRetoCatalogo()
  if ('error' in auth) return responderRetoCatalogo({ error: auth.error.mensaje }, auth.error.status)
  try { return await fn(auth) } catch (e) { unstable_rethrow(e); return responderRetoCatalogo({ error: e instanceof ErrorRetoCatalogo ? e.message : 'No pudimos completar la operación. Reintentá.' }, e instanceof ErrorRetoCatalogo ? e.status : 503) }
}
export async function leerJsonRetoCatalogo(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') throw new ErrorRetoCatalogo(415, 'Usá una solicitud JSON válida.')
  try { const bytes = await leerImagenAcotada(request, 16_000); return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown }
  catch (e) { unstable_rethrow(e); if (e instanceof ImagenDemasiadoGrande) throw new ErrorRetoCatalogo(413, 'El envío supera el tamaño permitido.'); throw new ErrorRetoCatalogo(400, 'Revisá los datos del envío.') }
}
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
function exigirAdmin(auth: SesionRetoCatalogo) { if (!auth.admin) throw new ErrorRetoCatalogo(403, 'Solo el equipo de Flor puede gestionar el Reto.') }
function campoCompleto(data: unknown, count: number | null) { return Array.isArray(data) && Number.isSafeInteger(count) && count === data.length }
export async function leerCatalogoReto(auth: SesionRetoCatalogo): Promise<CatalogoReto> {
  try {
    exigirAdmin(auth)
    const { data, error, count } = await auth.supabase.from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS, { count: 'exact' }).order('nombre').order('id').limit(RETO_MAX_PRODUCTOS)
    if (error || !campoCompleto(data, count)) throw Error()
    const productos = data!.map(p => productoRetoDto(p, true))
    if (new Set(productos.map(p => p.id)).size !== productos.length) throw Error()
    return { estado: 'lista', productos }
  } catch (e) { unstable_rethrow(e); return { estado: 'error', mensaje: 'No pudimos cargar el catálogo completo. Volvé a intentar.' } }
}
// A separate read-only projection for the public share link. No user/profile/grant lookup.
export async function leerCatalogoRetoPublico(): Promise<CatalogoPublicoReto> {
  if (!pilotoRetoHabilitado()) return { estado: 'error', mensaje: 'El catálogo del Reto todavía está en preparación.' }
  try {
    const { data, error, count } = await createAdminClient().from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS, { count: 'exact' }).eq('estado', 'publicado').order('nombre').order('id').limit(RETO_MAX_PRODUCTOS)
    if (error || !campoCompleto(data, count)) throw Error()
    const productos = data!.map(productoRetoPublico)
    if (new Set(productos.map(p => p.id)).size !== productos.length) throw Error()
    return { estado: 'lista', productos }
  } catch (e) { unstable_rethrow(e); return { estado: 'error', mensaje: 'No pudimos cargar el catálogo completo. Volvé a intentar.' } }
}
export async function ejecutarRetoCatalogoPublico(request: Request, fn: () => Promise<Response>) {
  if (!pilotoRetoHabilitado()) return responderRetoCatalogo({ error: 'El catálogo del Reto todavía está en preparación.' }, 503)
  if (new URL(request.url).search) return responderRetoCatalogo({ error: 'Consulta no válida.' }, 400)
  try { return await fn() } catch (e) { unstable_rethrow(e); return responderRetoCatalogo({ error: e instanceof ErrorRetoCatalogo ? e.message : 'No pudimos completar la operación. Reintentá.' }, e instanceof ErrorRetoCatalogo ? e.status : 503) }
}
function claveFotoReto(id: string, ref: string) {
  if (!idReto(id) || !refFotoReto(ref)) throw new ErrorRetoCatalogo(400, 'Foto no válida.')
  return `reto-catalogo/fotos/${id}/${ref}.webp`
}
function fotoRetoValida(r: Response, ref: string) {
  const bytes = Number(r.headers.get('content-length'))
  return r.ok && r.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'image/webp' && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= RETO_MAX_FOTO_BYTES && r.headers.get('x-amz-meta-sha256') === ref
}
const almacenamiento = () => { if (!r2Configurado()) throw fallo('El almacenamiento del catálogo no está configurado.') }
async function comprobarFoto(id: string, referencia: string) {
  almacenamiento()
  const response = await pedirR2('HEAD', claveFotoReto(id, referencia), {}, '', undefined, undefined, { timeoutMs: 7000 })
  if (response.status === 404) throw new ErrorRetoCatalogo(400, 'Terminá de cargar la foto antes de guardar.')
  if (!fotoRetoValida(response, referencia)) throw fallo('No pudimos comprobar la foto. Reintentá.')
}
export async function prepararFotoReto(auth: SesionRetoCatalogo, id: string, request: Request) {
  exigirAdmin(auth); almacenamiento()
  if (!idReto(id)) throw new ErrorRetoCatalogo(400, 'Producto no válido.')
  const mime = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (!RETO_FOTO_FORMATOS.some(t => t === mime)) throw new ErrorRetoCatalogo(415, 'Elegí una foto JPG, PNG o WebP.')
  let entrada: Uint8Array
  try { entrada = await leerImagenAcotada(request, RETO_MAX_FOTO_BYTES) } catch (e) { unstable_rethrow(e); if (e instanceof ImagenDemasiadoGrande) throw new ErrorRetoCatalogo(413, 'La foto admite hasta 3 MB.'); throw fallo('No pudimos leer la foto.') }
  if (!entrada.length) throw new ErrorRetoCatalogo(400, 'La foto está vacía.')
  let normalizada: Uint8Array<ArrayBuffer>
  try {
    const { default: sharp } = await import('sharp')
    const image = sharp(Buffer.from(entrada), { failOn: 'warning', limitInputPixels: 16_000_000, animated: false })
    const info = await image.metadata()
    if (!info.width || !info.height || info.width * info.height > 16_000_000 || (info.pages ?? 1) > 1 || `image/${info.format}` !== mime) throw Error()
    // Reencode as a bounded private WebP. Keep product proportions and strip metadata.
    normalizada = Uint8Array.from(await image.rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 3 }).timeout({ seconds: 8 }).toBuffer())
  } catch (e) { unstable_rethrow(e); throw new ErrorRetoCatalogo(422, 'No pudimos preparar la foto. Elegí otra JPG, PNG o WebP sin animación.') }
  if (!normalizada.byteLength || normalizada.byteLength > RETO_MAX_FOTO_BYTES) throw new ErrorRetoCatalogo(413, 'Elegí una foto más liviana.')
  const referencia = createHash('sha256').update(normalizada).digest('hex')
  const result = await pedirR2('PUT', claveFotoReto(id, referencia), {}, normalizada, 'image/webp', { 'If-None-Match': '*' }, { timeoutMs: 12000, metadatos: { sha256: referencia } })
  if (!result.ok && result.status !== 409 && result.status !== 412) throw fallo('No pudimos guardar la foto. Reintentá.')
  await comprobarFoto(id, referencia)
  return { foto_ref: referencia }
}
const leerProducto = (auth: SesionRetoCatalogo, id: string) => auth.supabase.from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS).eq('id', id).maybeSingle()
function errorGuardado(error: { code?: string } | null): never {
  if (error?.code === '42501') throw new ErrorRetoCatalogo(403, 'Tu permiso cambió. Volvé a ingresar.')
  if (['22023', '23514', '23503', '23502'].includes(error?.code ?? '')) throw new ErrorRetoCatalogo(400, 'Revisá los datos ingresados.')
  if (error?.code === '23505') throw new ErrorRetoCatalogo(409, 'La ficha cambió. Actualizá antes de editar.')
  throw fallo('No pudimos confirmar el guardado. Conservá el formulario y reintentá el mismo envío.')
}
export async function guardarProductoReto(auth: SesionRetoCatalogo, input: unknown, id?: string): Promise<ProductoReto> {
  exigirAdmin(auth)
  const editar = id !== undefined
  if (!objeto(input) || Object.keys(input).sort().join(',') !== (editar ? 'producto,version' : 'id,producto')) throw new ErrorRetoCatalogo(400, 'Revisá la ficha.')
  const productoId = id ?? input.id
  if (!idReto(productoId) || editar && !versionReto(input.version)) throw new ErrorRetoCatalogo(400, 'Revisá el producto y su versión.')
  let datos: DatosProductoReto
  try { datos = validarProductoReto(input.producto) } catch (e) { throw new ErrorRetoCatalogo(400, e instanceof Error ? e.message : 'Revisá la ficha.') }
  const esperada = editar ? Number(input.version) + 1 : 1
  const coincide = (row: unknown) => { try { const p = productoRetoDto(row, true); return p.id === productoId && p.version === esperada && coincideProductoReto(p, datos) } catch { return false } }
  const previa = await leerProducto(auth, productoId)
  if (previa.error) errorGuardado(previa.error)
  if (coincide(previa.data)) return productoRetoDto(previa.data, true)
  if (editar && !previa.data) throw new ErrorRetoCatalogo(404, 'Producto no disponible.')
  if (previa.data && (!editar || previa.data.version !== input.version)) throw new ErrorRetoCatalogo(409, 'La ficha cambió. Actualizá antes de editar.')
  if (!editar) {
    const cupo = await auth.supabase.from('reto_catalogo_productos').select('id', { count: 'exact', head: true })
    if (cupo.error || !Number.isSafeInteger(cupo.count) || Number(cupo.count) < 0) throw fallo('No pudimos comprobar el cupo del catálogo.')
    if (Number(cupo.count) >= RETO_MAX_PRODUCTOS) throw new ErrorRetoCatalogo(400, `El piloto admite hasta ${RETO_MAX_PRODUCTOS} fichas en total, incluidas las archivadas. Podés editar las existentes.`)
  }
  if (datos.foto_ref && (datos.estado === 'publicado' || previa.data?.foto_ref !== datos.foto_ref)) await comprobarFoto(productoId, datos.foto_ref)
  const query = editar ? auth.supabase.from('reto_catalogo_productos').update(datos).eq('id', productoId).eq('version', input.version as number) : auth.supabase.from('reto_catalogo_productos').insert({ ...datos, id: productoId })
  const saved = await query.select(CAMPOS_RETO_PRODUCTOS).maybeSingle()
  if (!saved.error && coincide(saved.data)) return productoRetoDto(saved.data, true)
  const confirmed = await leerProducto(auth, productoId)
  if (!confirmed.error && coincide(confirmed.data)) return productoRetoDto(confirmed.data, true)
  if (!saved.error || editar && confirmed.data && confirmed.data.version !== input.version) throw new ErrorRetoCatalogo(409, 'La ficha cambió. Actualizá antes de reintentar.')
  errorGuardado(saved.error)
}
export async function leerFotoReto(auth: SesionRetoCatalogo, id: string) {
  exigirAdmin(auth)
  if (!idReto(id)) throw new ErrorRetoCatalogo(404, 'Foto no disponible.')
  const result = await leerProducto(auth, id)
  if (result.error) throw fallo()
  if (!result.data) throw new ErrorRetoCatalogo(404, 'Foto no disponible.')
  return servirFotoReto(id, productoRetoDto(result.data, true))
}
export async function leerFotoRetoPublica(id: string) {
  if (!pilotoRetoHabilitado()) throw fallo('El catálogo del Reto todavía está en preparación.')
  if (!idReto(id)) throw new ErrorRetoCatalogo(404, 'Foto no disponible.')
  const result = await createAdminClient().from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS).eq('id', id).eq('estado', 'publicado').maybeSingle()
  if (result.error) throw fallo()
  if (!result.data || result.data.estado !== 'publicado') throw new ErrorRetoCatalogo(404, 'Foto no disponible.')
  return servirFotoReto(id, productoRetoDto(result.data, true))
}
async function servirFotoReto(id: string, p: ProductoReto) {
  if (p.id !== id || !p.foto_ref) throw new ErrorRetoCatalogo(404, 'Foto no disponible.')
  almacenamiento()
  const media = await pedirR2('GET', claveFotoReto(id, p.foto_ref), {}, '', undefined, undefined, { timeoutMs: 10000 })
  if (media.status === 404) { await media.body?.cancel(); throw new ErrorRetoCatalogo(404, 'Foto no disponible.') }
  if (!media.body || !fotoRetoValida(media, p.foto_ref)) { await media.body?.cancel(); throw fallo() }
  return new Response(media.body, { headers: { ...HEADERS_RETO_CATALOGO, 'Content-Type': 'image/webp', 'Content-Length': media.headers.get('content-length')!, 'Content-Security-Policy': "default-src 'none'; sandbox" } })
}
