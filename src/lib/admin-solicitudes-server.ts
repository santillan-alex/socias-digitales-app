import 'server-only'
import type { autorizarAdmin } from './admin-auth'
import { createAdminClient } from './supabase/admin'
import { retoDiciembreHabilitado } from './reto-diciembre-server'
import { inscripcionGratuitaRetoGeneral } from './reto-experience'
import { FILTRO_CUENTAS_PRUEBA } from './test-accounts'
import { TAMANO_SOLICITUDES, type BandejaSolicitudes, type FiltroSolicitud, type GrupoSolicitud, type TipoSolicitud } from './admin-solicitudes'

type Admin = Extract<Awaited<ReturnType<typeof autorizarAdmin>>, { user: unknown }>
const errorGrupo = (): GrupoSolicitud => ({ estado: 'error', total: null, filas: [] })
const disabledGrupo = (): GrupoSolicitud => ({ estado: 'deshabilitado', total: null, filas: [] })
type PerfilFila = { nombre?: string; estado?: string; rol?: string }
type Fila = { id?: string; usuaria_id?: string; nombre?: string; solicitada_at?: string; created_at?: string; perfil?: PerfilFila | PerfilFila[] }
type Lectura = { data: unknown; count: number | null; error: unknown }

function normalizar(resultado: Lectura, desde: number, soloContador: boolean, tipo: TipoSolicitud): GrupoSolicitud {
  const { count, data, error } = resultado
  if (error || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return errorGrupo()
  if (soloContador) return { estado: 'lista', total: count, filas: [] }
  if (!Array.isArray(data) || data.length !== Math.min(TAMANO_SOLICITUDES, Math.max(0, count - desde))) return errorGrupo()
  const ids = new Set<string>()
  const filas = []
  for (const item of data as Fila[]) {
    if (!item || typeof item !== 'object') return errorGrupo()
    const id = item.id ?? item.usuaria_id
    const fecha = item.created_at ?? item.solicitada_at
    const perfil = Array.isArray(item.perfil) ? item.perfil[0] : item.perfil
    const nombre = item.nombre ?? perfil?.nombre
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || ids.has(id) || typeof fecha !== 'string' || !Number.isFinite(Date.parse(fecha))) return errorGrupo()
    ids.add(id)
    const preparacion = tipo !== 'reto-diciembre' ? undefined : {
      cuentaActiva: typeof perfil?.estado === 'string' && typeof perfil.rol === 'string' ? perfil.estado === 'activa' && perfil.rol !== 'admin' : null,
      correoConfirmado: null, encuestaCompleta: null,
    }
    filas.push({ id, nombre: typeof nombre === 'string' && nombre.trim() ? nombre.trim() : 'Alumna', fecha, ...(preparacion ? { preparacion } : {}) })
  }
  return { estado: 'lista', total: count, filas }
}

// Only the current, verified admin session may initiate these bounded reads.
// No common approval API or entitlement changes are introduced.
export async function leerSolicitudesUnificadas(auth: Admin, filtro: FiltroSolicitud = 'todas', pagina = 1, soloContadores = false): Promise<BandejaSolicitudes> {
  const grupos: BandejaSolicitudes = { farmasi: errorGrupo(), 'reto-diciembre': errorGrupo(), desafio: errorGrupo() }
  if (!auth.user || auth.user.is_anonymous) return grupos
  async function leer(tipo: TipoSolicitud): Promise<GrupoSolicitud> {
    const soloContador = soloContadores || (filtro !== 'todas' && filtro !== tipo)
    const desde = filtro === tipo ? (pagina - 1) * TAMANO_SOLICITUDES : 0
    const options = { count: 'exact' as const, head: soloContador }
    try {
      if (tipo === 'farmasi') {
        const q = auth.supabase.from('solicitudes_socias_farmasi').select('usuaria_id,solicitada_at,perfil:perfiles!inner(nombre,estado,rol)', options)
          .not('usuaria_id', 'in', FILTRO_CUENTAS_PRUEBA).order('solicitada_at').order('usuaria_id')
        return normalizar(await (soloContador ? q : q.range(desde, desde + TAMANO_SOLICITUDES - 1)), desde, soloContador, tipo)
      }
      if (tipo === 'reto-diciembre') {
        if (!retoDiciembreHabilitado()) return disabledGrupo()
        if(inscripcionGratuitaRetoGeneral())return {estado:'inscripcion_libre',total:0,filas:[]}
        const q = auth.supabase.from('reto_diciembre_membresias').select('usuaria_id,solicitada_at,perfil:perfiles!inner(nombre,estado,rol)', options)
          .eq('estado', 'pendiente').not('usuaria_id', 'in', FILTRO_CUENTAS_PRUEBA).order('solicitada_at').order('usuaria_id')
        return normalizar(await (soloContador ? q : q.range(desde, desde + TAMANO_SOLICITUDES - 1)), desde, soloContador, tipo)
      }
      const q = auth.supabase.from('perfiles').select('id,nombre,created_at', options)
        .not('id', 'in', FILTRO_CUENTAS_PRUEBA).neq('rol', 'admin').eq('tipo_usuario', 'desafio')
        .eq('desafio_socias_estado', 'pendiente').eq('desafio_socias_habilitada', false)
        .order('created_at').order('id')
      return normalizar(await (soloContador ? q : q.range(desde, desde + TAMANO_SOLICITUDES - 1)), desde, soloContador, tipo)
    } catch { return errorGrupo() }
  }
  const [farmasi, reto, desafio] = await Promise.all([leer('farmasi'), leer('reto-diciembre'), leer('desafio')])
  return { farmasi, 'reto-diciembre': reto, desafio }
}

// Read only the identities actually returned by the bounded, pending roster.
// No Auth directory listing, email disclosure, broad permission or mutation.
export async function leerPreparacionSolicitudes(auth: Admin, grupos: BandejaSolicitudes): Promise<BandejaSolicitudes> {
  if (!auth.user || auth.user.is_anonymous) return grupos
  const filas = grupos['reto-diciembre'].filas
  if (!filas.length || filas.length > TAMANO_SOLICITUDES) return grupos
  try {
    const admin = createAdminClient()
    const ids = [...new Set(filas.filter(fila => fila.preparacion?.cuentaActiva === true).map(fila => fila.id))]
    const correos = new Map<string, boolean | null>()
    for (let i = 0; i < ids.length; i += 10) {
      await Promise.all(ids.slice(i, i + 10).map(async id => {
        try {
          const lectura = await admin.auth.admin.getUserById(id)
          const user = lectura.data?.user
          correos.set(id, !lectura.error && user?.id === id ? Boolean(user.email && user.email_confirmed_at && !user.is_anonymous) : null)
        } catch { correos.set(id, null) }
      }))
    }
    const encuestas = new Map<string, boolean>()
    const flujos = new Map<string, boolean|null>()
    const retoIds = grupos['reto-diciembre'].filas.map(fila => fila.id)
    let encuestaVerificada = false
    if (retoIds.length) {
      try {
        const nueva=process.env.RETO_DICIEMBRE_ENABLED==='true'&&process.env.RETO_ENCUESTA_ENABLED==='true'&&process.env.RETO_ENCUESTA_SCHEMA_READY==='true'
        const scope=nueva?(await import('./reto-encuesta-access')).encuestaRetoPara:()=>false
        for(const id of retoIds)flujos.set(id,scope(id))
        const grupos=[{propia:false,ids:retoIds.filter(id=>!scope(id))},{propia:true,ids:retoIds.filter(id=>scope(id))}]
        encuestaVerificada=true
        for(const grupo of grupos){
          if(!grupo.ids.length)continue
          let consulta=auth.supabase.from(grupo.propia?'reto_encuesta_respuestas':'bienvenida_perfiles').select('usuaria_id,completado_at',{count:'exact'})
          if(grupo.propia)consulta=consulta.eq('edicion','reto-diciembre-2026')
          const resultado=await consulta.in('usuaria_id',grupo.ids).range(0,grupo.ids.length-1)
          if(resultado.error||!Array.isArray(resultado.data)||resultado.count!==resultado.data.length||resultado.data.length>grupo.ids.length){encuestaVerificada=false;break}
          for(const fila of resultado.data){
            if(!grupo.ids.includes(fila.usuaria_id)||encuestas.has(fila.usuaria_id)||!(fila.completado_at===null||typeof fila.completado_at==='string'&&Number.isFinite(Date.parse(fila.completado_at)))){encuestaVerificada=false;break}
            encuestas.set(fila.usuaria_id,Boolean(fila.completado_at))
          }
          if(!encuestaVerificada)break
        }
      } catch { encuestaVerificada = false }
    }
    const enriquecer = (): GrupoSolicitud => {
      const grupo = grupos['reto-diciembre']
      if (grupo.estado !== 'lista') return grupo
      return { ...grupo, filas: grupo.filas.map(fila => ({ ...fila, preparacion: {
        cuentaActiva: fila.preparacion?.cuentaActiva ?? null,
        correoConfirmado: correos.get(fila.id) ?? null,
        encuestaCompleta: encuestaVerificada ? encuestas.get(fila.id) ?? false : null,
        flujoWhop: flujos.get(fila.id) ?? null,
      }})) }
    }
    return { ...grupos, 'reto-diciembre': enriquecer() }
  } catch { return grupos }
}
