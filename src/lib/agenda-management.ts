import type { HitoAgenda } from './agenda'

export const AUDIENCIAS_AGENDA = ['desafio', 'socia', 'farmasi', 'reto_diciembre', 'gratuito', 'afiliadas'] as const
export type AudienciaAgenda = typeof AUDIENCIAS_AGENDA[number]
export interface HitoEditable extends HitoAgenda {
  publicado: boolean
  audiencias: AudienciaAgenda[]
}

export function fechaArgentinaHito(dia: unknown, hora: unknown): string {
  if (typeof dia !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(dia) ||
      typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))
    throw new Error('Revisá la fecha y la hora de Argentina.')
  const fecha = `${dia}T${hora}:00-03:00`
  const ms = Date.parse(fecha)
  if (!Number.isFinite(ms) || new Date(ms - 3 * 60 * 60 * 1000).toISOString().slice(0, 16) !== `${dia}T${hora}`)
    throw new Error('Elegí una fecha válida.')
  return fecha
}

export function validarHito(valor: unknown): HitoEditable {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Error('Revisá el encuentro.')
  const x = valor as Record<string, unknown>
  if (Object.keys(x).some(k => !['titulo', 'dia', 'hora', 'enlace', 'publicado', 'audiencias'].includes(k)))
    throw new Error('El encuentro contiene campos no permitidos.')
  if (typeof x.titulo !== 'string' || !x.titulo.trim() || x.titulo.length > 120)
    throw new Error('Escribí un título de hasta 120 caracteres.')
  if (typeof x.enlace !== 'string' || x.enlace.length > 2000) throw new Error('Revisá el enlace.')
  const enlace = x.enlace.trim()
  if (enlace) {
    let url: URL
    try { url = new URL(enlace) } catch { throw new Error('Usá un enlace completo que empiece con https://.') }
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.'))
      throw new Error('Usá un enlace HTTPS sin credenciales.')
  }
  if (typeof x.publicado !== 'boolean' || !Array.isArray(x.audiencias) || !x.audiencias.length ||
      x.audiencias.some(a => !AUDIENCIAS_AGENDA.includes(a)) || new Set(x.audiencias).size !== x.audiencias.length)
    throw new Error('Elegí al menos una audiencia.')
  return {
    id: 'proximo-encuentro', titulo: x.titulo.trim().normalize('NFC'),
    fecha: fechaArgentinaHito(x.dia, x.hora), enlace: enlace || null,
    accion: 'Entrar a la clase', publicado: x.publicado,
    audiencias: x.audiencias as AudienciaAgenda[],
  }
}

export const HITO_INICIAL: HitoEditable = {
  id: 'proximo-encuentro', titulo: 'Clase 2 · Elegí nicho y producto ganador',
  fecha: '2026-10-15T19:30:00-03:00', enlace: null, accion: 'Entrar a la clase',
  publicado: true, audiencias: ['desafio', 'socia'],
}

export function hitoParaAlumna(hito: HitoEditable, perfil: {
  rol?: string; tipo_usuario?: string | null; estado?: string | null; desafio_socias_habilitada?: boolean; socias_farmaci_habilitada?: boolean
}): HitoAgenda[] {
  if (!hito.publicado || perfil.rol === 'admin' || perfil.estado !== 'activa') return []
  // Afiliadas es un acceso independiente: un rol anterior no habilita encuentros de Socias.
  const esSocia = perfil.tipo_usuario === 'socia'
  const permitido = (hito.audiencias.includes('socia') && esSocia) ||
    (hito.audiencias.includes('desafio') && perfil.desafio_socias_habilitada === true) ||
    (hito.audiencias.includes('farmasi') && perfil.socias_farmaci_habilitada === true)
  if (!permitido) return []
  // Solo se serializan los campos visibles; nunca auditoría o borradores.
  return [{ id: hito.id, titulo: hito.titulo, fecha: hito.fecha, enlace: hito.enlace, accion: hito.accion }]
}

export const MAX_HITOS_AGENDA = 50

export function validarColeccionAgenda(valor: unknown): HitoEditable[] {
  if (!Array.isArray(valor) || valor.length > MAX_HITOS_AGENDA) throw new Error('Máximo 50 encuentros.')
  const ids = new Set<string>()
  const hitos = valor.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Revisá el encuentro.')
    const { id, ...campos } = item as Record<string, unknown>
    if (typeof id !== 'string' || !(id === 'proximo-encuentro' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) || ids.has(id.toLowerCase()))
      throw new Error('Identificador de encuentro inválido.')
    const canonico = id.toLowerCase()
    ids.add(canonico)
    return { ...validarHito(campos), id: canonico }
  })
  return hitos.sort((a,b) => Date.parse(a.fecha) - Date.parse(b.fecha) || a.id.localeCompare(b.id))
}

export function hitosParaAlumna(hitos: readonly HitoEditable[], perfil: Parameters<typeof hitoParaAlumna>[1]) {
  return hitos.flatMap(hito => hitoParaAlumna(hito, perfil)).sort((a,b) => Date.parse(a.fecha) - Date.parse(b.fecha) || a.id.localeCompare(b.id))
}

// For server-protected audience sets. New segments require an explicit event
// audience as well as a separately verified account/module permission.
export function hitosParaAudiencias(hitos: readonly HitoEditable[], audiencias: readonly AudienciaAgenda[]): HitoAgenda[] {
  const permitidas=new Set(audiencias)
  return hitos.filter(h=>h.publicado&&h.audiencias.some(a=>permitidas.has(a))).map(h=>({id:h.id,titulo:h.titulo,fecha:h.fecha,enlace:h.enlace,accion:h.accion})).sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha)||a.id.localeCompare(b.id))
}
