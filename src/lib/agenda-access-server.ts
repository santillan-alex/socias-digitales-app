import 'server-only'
import type {createClient} from './supabase/server'
import type {PerfilClases} from './class-access'
import {agendaV2Enabled,leerAgendaVisible} from './agenda-store'
import {hitosParaAudiencias,type AudienciaAgenda} from './agenda-management'
import {calendarioEfectivo} from './module-access-settings'
import {leerConfiguracionModulos,modulosAccesoHabilitado,agendaAfiliadasHabilitada} from './module-access-settings-server'
import type {HitoAgenda} from './agenda'
type Sesion=Awaited<ReturnType<typeof createClient>>
type Usuaria={id:string;email_confirmed_at?:string|null;is_anonymous?:boolean}

function perfilPosibleGratis(perfil:PerfilClases) {
  return perfil.rol==='alumna'&&perfil.estado==='activa'&&perfil.tipo_usuario==='gratuito'&&!perfil.desafio_socias_habilitada&&!perfil.socias_farmaci_habilitada
}

// A candidate, not an entitlement. The protected reader verifies all other
// cohort exclusions and the persisted Calendar setting before returning data.
export function puedeEvaluarAgendaGratis(user:Usuaria,perfil:PerfilClases) {
  return modulosAccesoHabilitado()&&agendaV2Enabled()&&Boolean(user.id&&user.email_confirmed_at)&&!user.is_anonymous&&perfilPosibleGratis(perfil)
}

// Called only with a verified own Auth user and protected profile. No caller-
// supplied segment or request flag grants an event. All projections use this.
export async function leerAgendaParaPerfil(supabase:Sesion,user:Usuaria,perfil:PerfilClases,soloGratis=false,soloReto=false):Promise<{habilitada:boolean;hitos:HitoAgenda[]}>{
  if(!user.id||perfil.rol==='admin'||perfil.estado!=='activa')return {habilitada:false,hitos:[]}
  const v2=agendaV2Enabled(), matriz=modulosAccesoHabilitado(), retoActivo=process.env.RETO_DICIEMBRE_ENABLED==='true',afiliadasActivo=agendaAfiliadasHabilitada()
  const posibleGratis=perfilPosibleGratis(perfil)
  if(soloReto&&soloGratis||soloGratis&&!puedeEvaluarAgendaGratis(user,perfil))return {habilitada:false,hitos:[]}
  const hayAnterior=perfil.tipo_usuario==='socia'||perfil.desafio_socias_habilitada===true||(v2&&perfil.socias_farmaci_habilitada===true)
  const hayNuevo=matriz&&v2&&!user.is_anonymous&&Boolean(user.email_confirmed_at)&&(retoActivo||posibleGratis||afiliadasActivo)
  if(!hayAnterior&&!hayNuevo)return {habilitada:false,hitos:[]}
  // Once adopted, persisted restrictions to old audiences are honored even if
  // admin editing/new audiences are subsequently gated off. Never cache this read.
  const permisos=calendarioEfectivo(await leerConfiguracionModulos(),matriz,v2,retoActivo,afiliadasActivo)
  const audiencias:AudienciaAgenda[]=[]
  if(!soloReto&&permisos.academy&&perfil.tipo_usuario==='socia')audiencias.push('socia')
  if(!soloReto&&permisos.desafio&&perfil.desafio_socias_habilitada===true)audiencias.push('desafio')
  if(!soloReto&&permisos.farmasi&&perfil.socias_farmaci_habilitada===true)audiencias.push('farmasi')
  if(hayNuevo&&!soloReto&&!soloGratis&&permisos.afiliadas){
    const {data,error}=await supabase.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',user.id).maybeSingle()
    if(error||(data&&data.usuaria_id!==user.id))throw new Error('No pudimos comprobar la audiencia del encuentro.')
    if(data?.habilitada===true)audiencias.push('afiliadas')
  }
  if(hayNuevo&&(permisos.reto_diciembre||(!soloReto&&permisos.gratuito&&posibleGratis))){
    const {data:miembro,error}=await supabase.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',user.id).maybeSingle()
    if(error||(miembro&&miembro.usuaria_id!==user.id))throw new Error('No pudimos comprobar la audiencia del encuentro.')
    if(!soloGratis&&permisos.reto_diciembre&&miembro?.estado==='aprobada'){
      if(process.env.RETO_ENCUESTA_ENABLED==='true'&&process.env.RETO_ENCUESTA_SCHEMA_READY==='true'&&(await import('./reto-encuesta-access')).encuestaRetoPara(user.id)){
        const {leerCompletitudEncuestaReto}=await import('./reto-encuesta-access'),completitud=await leerCompletitudEncuestaReto(supabase,user.id)
        if(completitud==='error'||completitud==='deshabilitada')throw new Error('No pudimos comprobar la encuesta del encuentro.')
        if(completitud==='completa')audiencias.push('reto_diciembre')
      }else{
      const {data:bienvenida,error:fallo}=await supabase.from('bienvenida_perfiles').select('completado_at').eq('usuaria_id',user.id).maybeSingle()
      if(fallo)throw new Error('No pudimos comprobar la audiencia del encuentro.')
      if(bienvenida?.completado_at)audiencias.push('reto_diciembre')
      }
    }
    if(!soloReto&&permisos.gratuito&&posibleGratis&&!miembro){
      const {data:afiliada,error:fallo}=await supabase.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',user.id).maybeSingle()
      if(fallo||(afiliada&&afiliada.usuaria_id!==user.id))throw new Error('No pudimos comprobar la audiencia del encuentro.')
      if(afiliada?.habilitada!==true){
        const {data:solicitud,error:falloFarmasi}=await supabase.from('solicitudes_socias_farmasi').select('usuaria_id').eq('usuaria_id',user.id).maybeSingle()
        if(falloFarmasi||(solicitud&&solicitud.usuaria_id!==user.id))throw new Error('No pudimos comprobar la audiencia del encuentro.')
        if(!solicitud)audiencias.push('gratuito')
      }
    }
  }
  if(!audiencias.length)return {habilitada:false,hitos:[]}
  return {habilitada:true,hitos:hitosParaAudiencias((await leerAgendaVisible()).hitos,audiencias)}
}
