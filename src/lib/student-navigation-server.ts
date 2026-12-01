import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { accesoInicio } from './home-access'
import { puedeUsarComunidad } from './community'
import { puedeVerLogros } from './achievements'
import { permisoResultados } from './results-server'
import { permisoMetricas } from './metrics-server'
import { permisoMiDia } from './my-day-server'
import { leerAvisosSinLeer, type ResumenAvisos } from './unread-notices'
import { leerAgendaParaPerfil, puedeEvaluarAgendaGratis } from './agenda-access-server'
import { agendaV2Enabled } from './agenda-store'
import { agendaAfiliadasHabilitada } from './module-access-settings-server'
import type { StudentNavigationData } from './student-navigation'
import { leerAccesoAfiliadas } from './affiliate-access-server'

// Presentación de la sesión propia, nunca una autorización de las páginas/API.
// Sin caché compartida entre cuentas ni cliente privilegiado.
export async function leerNavegacionAlumna(): Promise<StudentNavigationData | null> {
  try {
    const supabase = await createClient()
    const { data: { user }, error: errorSesion } = await supabase.auth.getUser()
    if (errorSesion || !user) return null
    const { data: perfil, error } = await supabase.from('perfiles')
      .select('id,nombre,rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada').eq('id', user.id).maybeSingle()
    if (error || !perfil || perfil.id !== user.id || perfil.rol === 'admin') return null
    const acceso = accesoInicio(perfil)
    const formacion = acceso.formacion
    const farmasi = acceso.farmasi
    const afiliadas = await leerAccesoAfiliadas(supabase, user.id, perfil)
    const soloGratis = !formacion && !afiliadas.habilitada && !farmasi
    if (soloGratis && (afiliadas.error || !puedeEvaluarAgendaGratis(user,perfil))) return null
    // Don't replace the existing layouts of excluded free candidates (including
    // Reto-only and pending Farmasi users) or query their other shell services.
    const agendaGratis = soloGratis ? await leerAgendaParaPerfil(supabase,user,perfil,true) : null
    if (soloGratis && !agendaGratis?.habilitada) return null

    const permiso = async (lectura: () => Promise<{ permitido: boolean; error?: boolean; admin?: boolean }>) => {
      try { const acceso = await lectura(); return acceso.permitido === true && !acceso.error && !acceso.admin }
      catch (cause) { unstable_rethrow(cause); return false }
    }
    const avisos = async (): Promise<ResumenAvisos> => {
      try { return await leerAvisosSinLeer(supabase, user.id) }
      catch (cause) { unstable_rethrow(cause); return { cantidad: 0, ultimoTitulo: null, errorCarga: true } }
    }
    const agenda = async () => {
      try { const datos=await leerAgendaParaPerfil(supabase,user,perfil);return {hitos:datos.hitos,errorAgenda:false} }
      catch (cause) { unstable_rethrow(cause); return { hitos: [], errorAgenda: true } }
    }
    const [resultados, metricas, miDia, resumen, encuentro] = await Promise.all([
      formacion ? permiso(() => permisoResultados(supabase, user.id)) : false, formacion ? permiso(() => permisoMetricas(supabase, user.id)) : false,
      formacion ? permiso(() => permisoMiDia(supabase, user.id)) : false, avisos(), agendaGratis ? {hitos:agendaGratis.hitos,errorAgenda:false} : (formacion || (agendaV2Enabled() && (farmasi || afiliadas.habilitada && agendaAfiliadasHabilitada()))) ? agenda() : { hitos: [], errorAgenda: false },
    ])
    return {
      nombre: typeof perfil.nombre === 'string' && perfil.nombre.trim() ? perfil.nombre.trim().split(/\s+/)[0] : 'Socia',
      formacion, farmasi, conocerSocias: acceso.conocerSocias, afiliadas: afiliadas.habilitada, comunidad: puedeUsarComunidad(perfil),
      herramientas: { resultados, metricas, miDia, logros: formacion && puedeVerLogros(perfil) },
      ahoraInicial: Date.now(), avisos: resumen, ...encuentro,
    }
  } catch (cause) { unstable_rethrow(cause); return null }
}
