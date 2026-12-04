import {leerEnvioPedidoUI,type EnvioPedido,type ModalidadEnvio} from './pedidos-datos-envio-ui'
export {comprobanteEnvioValidoUI,type ModalidadEnvio} from './pedidos-datos-envio-ui'
/** UI contract only. The backend independently checks account, provider payment,
 * physical products, exact attribution and optimistic revision on every write. */
export const ESTADOS_SEGUIMIENTO_PEDIDO = {
  recibido: 'Recibido',
  envio_pago_pendiente: 'Pago de envío pendiente',
  envio_pago_informado: 'Pago de envío informado',
  preparando: 'Preparando',
  listo_para_retirar: 'Listo para retirar',
  enviado: 'Enviado',
  en_camino: 'En camino',
  entregado: 'Entregado',
  incidencia: 'Incidencia',
} as const
export type EstadoSeguimientoPedido = keyof typeof ESTADOS_SEGUIMIENTO_PEDIDO
type BaseSeguimiento = { id: string; estado: EstadoSeguimientoPedido; revision: number; actualizadoAt: string | null; enlacePagoEnvio: string | null; comprobanteDisponible: boolean; envio:EnvioPedido }
export type SeguimientoAdminPedido = BaseSeguimiento & { editable: boolean; comprobanteRevisado: boolean; afiliada: { nombre: string; whatsapp: string | null } | null }
export type PedidoGuardadoAdmin = SeguimientoAdminPedido & { fecha: string; producto: { titulo: string | null } }
export type PedidoPropio = BaseSeguimiento & { fecha: string; producto: { titulo: string | null } }

const obj = (x: unknown): Record<string, unknown> | null => x !== null && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : null
const texto = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max && !!x.trim() && !/[\x00-\x1f\x7f]/.test(x)
const idPago = (x: unknown): x is string => typeof x === 'string' && /^pay_[A-Za-z0-9]{1,80}$/.test(x)
const idVenta = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x)
const timestamp = (x: unknown): x is string => typeof x === 'string' && x.length <= 45 && /^\d{4}-\d{2}-\d{2}T/.test(x) && Number.isFinite(Date.parse(x))
const fechaPedido = (x: unknown): x is string => {
  if (timestamp(x)) return true
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const date = new Date(x + 'T12:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === x
}
export const estadoSeguimientoPedido = (x: unknown): x is EstadoSeguimientoPedido =>
  typeof x === 'string' && Object.hasOwn(ESTADOS_SEGUIMIENTO_PEDIDO, x)
const exactas = (x: Record<string, unknown>, keys: string) => Object.keys(x).sort().join(',') === keys

/** Mirrors the server's explicitly allowed carrier origins. No credentials,
 * ports, query/hash or unverified alternate payment domains. */
export function enlacePagoEnvioUI(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 25 || value.length > 500 || !/^https:\/\/(?:www\.)?andreani\.com\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?$/.test(value)) return null
  return value
}

function base(raw: unknown, admin: boolean): BaseSeguimiento | null {
  const x = obj(raw)
  if (!x || !(admin ? idPago(x.id) : idVenta(x.id)) || !estadoSeguimientoPedido(x.estado) ||
    typeof x.revision !== 'number' || !Number.isSafeInteger(x.revision) || x.revision < 0 || x.revision > 1_000_000_000 ||
    (x.revision === 0 ? x.actualizadoAt !== null || x.estado !== 'recibido' || x.enlacePagoEnvio !== null : !timestamp(x.actualizadoAt))) return null
  const envio=leerEnvioPedidoUI(x.envio);if(!envio||envio.revision>x.revision)return null
  const link = x.enlacePagoEnvio === null ? null : enlacePagoEnvioUI(x.enlacePagoEnvio)
  if (typeof x.comprobanteDisponible !== 'boolean' || (x.revision === 0 && x.comprobanteDisponible) || (x.enlacePagoEnvio !== null && !link) || (x.estado !== 'envio_pago_pendiente' && link !== null)) return null
  return { id: x.id as string, estado: x.estado, revision: x.revision, actualizadoAt: x.actualizadoAt as string | null, enlacePagoEnvio: link, comprobanteDisponible: x.comprobanteDisponible, envio }
}
function afiliada(raw: unknown): SeguimientoAdminPedido['afiliada'] | undefined {
  if (raw === null) return null
  const x = obj(raw)
  if (!x || !exactas(x, 'nombre,whatsapp') || !texto(x.nombre, 160) || !(x.whatsapp === null || texto(x.whatsapp, 80))) return undefined
  return {nombre: x.nombre, whatsapp: x.whatsapp as string | null}
}
function producto(raw: unknown): {titulo: string | null} | null {
  const x = obj(raw)
  return x && exactas(x, 'titulo') && (x.titulo === null || texto(x.titulo, 200)) ? {titulo: x.titulo as string | null} : null
}
export function leerSeguimientoAdminUI(raw: unknown, esperado?: string): SeguimientoAdminPedido | null {
  const x = obj(raw), b = base(raw, true)
  if (!x || !b || esperado && b.id !== esperado || typeof x.editable !== 'boolean' || typeof x.comprobanteRevisado !== 'boolean' || x.comprobanteRevisado && !b.comprobanteDisponible) return null
  const a = afiliada(x.afiliada)
  return a === undefined ? null : {...b, editable: x.editable, comprobanteRevisado: x.comprobanteRevisado, afiliada: a}
}
/** Save response contains persisted status/revision. Attribution always comes
 * from the separately read admin projection, only replaced if new verified DTO. */
export function confirmarSeguimientoAdminUI(raw: unknown, previo: SeguimientoAdminPedido, deseado: EstadoSeguimientoPedido, enlaceDeseado: string | null, confirmarComprobante = false,datosGuardados=false,nuevoComprobante=false,coberturaNueva?:boolean): SeguimientoAdminPedido | null {
  const x = obj(raw), b = base(raw, true)
  if (!x || !b || b.id !== previo.id || b.estado !== deseado || b.revision !== previo.revision + 1 || !b.actualizadoAt || b.enlacePagoEnvio !== enlaceDeseado || b.comprobanteDisponible !== (previo.comprobanteDisponible||nuevoComprobante) || typeof x.comprobanteRevisado !== 'boolean' || x.comprobanteRevisado !== (!nuevoComprobante&&!datosGuardados&&(previo.comprobanteRevisado || confirmarComprobante)) || (datosGuardados?(b.envio.estado!=='completo'||b.envio.revision!==b.revision):(b.envio.estado!==previo.envio.estado||b.envio.revision!==previo.envio.revision))||b.envio.cubiertoPorFlor!==(coberturaNueva??previo.envio.cubiertoPorFlor)||b.envio.modalidad!==previo.envio.modalidad) return null
  if (Object.hasOwn(x, 'editable') || Object.hasOwn(x,'afiliada')) return leerSeguimientoAdminUI(x, previo.id)
  return {...previo, ...b, comprobanteRevisado:x.comprobanteRevisado}
}
export function leerSeguimientosGuardadosUI(raw: unknown): PedidoGuardadoAdmin[] | null {
  const x = obj(raw)
  if (!x || x.estado !== 'lista' || !Array.isArray(x.pedidos) || x.pedidos.length > 1000) return null
  const seen = new Set<string>(), rows: PedidoGuardadoAdmin[] = []
  for (const row of x.pedidos) {
    const y = obj(row), s = leerSeguimientoAdminUI(row), p = producto(y?.producto)
    if (!y || !s || !p || !fechaPedido(y.fecha) || s.revision < 1 || s.envio.datos!==null || s.envio.referenciaWhop!==null || seen.has(s.id)) return null
    seen.add(s.id); rows.push({...s, fecha: y.fecha, producto: p})
  }
  return rows
}
/** Own endpoint must never contain buyer/merchant payment identifiers or PII.
 * Reject unknown fields rather than rendering a partially guessed payload. */
function leerPedidosPropios(raw: unknown,detalle=false): PedidoPropio[] | null {
  const x = obj(raw)
  if (!x || !exactas(x, 'estado,pedidos') || x.estado !== 'lista' || !Array.isArray(x.pedidos) || x.pedidos.length > 1000) return null
  const seen = new Set<string>(), rows: PedidoPropio[] = []
  for (const row of x.pedidos) {
    const y = obj(row), b = base(row, false), p = producto(y?.producto)
    if (!y || !exactas(y, 'actualizadoAt,comprobanteDisponible,enlacePagoEnvio,envio,estado,fecha,id,producto,revision') || !b || !p || !fechaPedido(y.fecha) || (!detalle&&(b.envio.datos!==null||b.envio.referenciaWhop!==null)) || seen.has(b.id)) return null
    seen.add(b.id); rows.push({...b, fecha: y.fecha, producto: p})
  }
  return rows
}
export function leerPedidosPropiosUI(raw:unknown):PedidoPropio[]|null{return leerPedidosPropios(raw)}
export function leerPedidoPropioDetalleUI(raw:unknown,id:string):PedidoPropio|null{
 const x=obj(raw);if(!x||!exactas(x,'estado,pedido')||x.estado!=='lista')return null
 const rows=leerPedidosPropios({estado:'lista',pedidos:[x.pedido]},true);const p=rows?.[0]
 return p?.id===id&&(p.envio.modalidad==='vendedora'?p.envio.datos===null&&p.envio.referenciaWhop===null:p.envio.estado!=='completo'||!!p.envio.datos)?p:null
}
export function leerPedidoAdminDetalleUI(raw:unknown,id:string):SeguimientoAdminPedido|null{
 const x=obj(raw);if(!x||!exactas(x,'estado,pedido')||x.estado!=='lista')return null
 const p=leerSeguimientoAdminUI(x.pedido,id);return p&&(p.envio.estado!=='completo'||!!p.envio.datos)?p:null
}
export const envioResumenUI=(envio:EnvioPedido):EnvioPedido=>({...envio,datos:null,referenciaWhop:null})
export const requiereDatosDespachoUI=(p:SeguimientoAdminPedido,estado:EstadoSeguimientoPedido)=>p.envio.modalidad!=='vendedora'&&estado!==p.estado&&['preparando','enviado','en_camino'].includes(estado)&&(p.envio.estado!=='completo'||!p.comprobanteDisponible&&!p.envio.cubiertoPorFlor)
export const requiereEntregaPreviaUI=(p:SeguimientoAdminPedido,estado:EstadoSeguimientoPedido)=>estado==='entregado'&&!['listo_para_retirar','enviado','en_camino','entregado'].includes(p.estado)
const estadoInicialEnvio=(p:PedidoPropio)=>p.estado==='recibido'||p.estado==='envio_pago_pendiente'
export const puedeElegirModalidadEnvioUI=(p:PedidoPropio)=>p.envio.modalidad===null&&(estadoInicialEnvio(p)||p.estado==='envio_pago_informado')
export const puedeElegirVendedoraEnvioUI=(p:PedidoPropio)=>puedeElegirModalidadEnvioUI(p)&&estadoInicialEnvio(p)&&p.envio.estado==='incompleto'&&p.envio.revision===0&&!p.comprobanteDisponible&&!p.envio.cubiertoPorFlor
export function puedeInformarPagoEnvioUI(p: PedidoPropio): boolean { return estadoInicialEnvio(p)&&p.envio.modalidad!=='vendedora'&&!puedeElegirVendedoraEnvioUI(p) }
export function confirmarModalidadEnvioUI(raw:unknown,previo:PedidoPropio,modalidad:ModalidadEnvio):PedidoPropio|null{
 const x=obj(raw),y=obj(x?.seguimiento),b=base(y,false)
 if(!x||!exactas(x,'seguimiento')||!y||!exactas(y,'actualizadoAt,comprobanteDisponible,enlacePagoEnvio,envio,estado,id,revision')||!b||!puedeElegirModalidadEnvioUI(previo)||b.id!==previo.id||b.revision!==previo.revision+1||!b.actualizadoAt||b.envio.modalidad!==modalidad||b.envio.revision!==previo.envio.revision||b.envio.estado!==previo.envio.estado||b.envio.datos!==null||b.envio.referenciaWhop!==null||b.envio.cubiertoPorFlor!==previo.envio.cubiertoPorFlor||b.comprobanteDisponible!==previo.comprobanteDisponible)return null
 if(modalidad==='vendedora'?(!puedeElegirVendedoraEnvioUI(previo)||b.estado!=='recibido'||b.enlacePagoEnvio!==null):(b.estado!==previo.estado||b.enlacePagoEnvio!==previo.enlacePagoEnvio))return null
 return {...previo,...b}
}
export const requiereRevisionComprobanteUI = (p: SeguimientoAdminPedido, estado: EstadoSeguimientoPedido) => p.envio.modalidad!=='vendedora'&&estado!==p.estado&&['preparando','enviado','en_camino'].includes(estado) && !p.envio.cubiertoPorFlor && !p.comprobanteRevisado && p.comprobanteDisponible
/** A receipt is evidence for Flor's review, not verified payment. */
export function confirmarPagoInformadoUI(raw: unknown, previo: PedidoPropio): PedidoPropio | null {
  const x = obj(raw), y = obj(x?.seguimiento), b = base(y,false)
  if (!x || !exactas(x,'seguimiento') || !y || !exactas(y,'actualizadoAt,comprobanteDisponible,enlacePagoEnvio,envio,estado,id,revision') || !b ||
    !puedeInformarPagoEnvioUI(previo) || !b.comprobanteDisponible&&!b.envio.cubiertoPorFlor || b.envio.cubiertoPorFlor!==previo.envio.cubiertoPorFlor || b.envio.modalidad!==previo.envio.modalidad || b.id !== previo.id || b.estado !== 'envio_pago_informado' ||
    b.revision !== previo.revision + 1 || b.enlacePagoEnvio !== null || !b.actualizadoAt || b.envio.estado!=='completo' || b.envio.revision!==b.revision) return null
  return {...previo,...b}
}
export function fechaSeguimientoUI(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('/')
  return new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(value))
}
export function fechaHoraSeguimientoUI(value: string) {
  return new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value))
}
/** Only create a WhatsApp link if country code was actually provided. */
export function urlWhatsappAfiliadaUI(value: string | null): string | null {
  if (!value || !/^\+[0-9 ()-]{7,27}$/.test(value)) return null
  const digits = value.replace(/[^0-9]/g,'')
  return /^[1-9]\d{7,14}$/.test(digits) ? 'https://wa.me/' + digits : null
}
