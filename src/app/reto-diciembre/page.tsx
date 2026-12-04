import {redirect,unstable_rethrow} from 'next/navigation'
import {leerMensajeDiarioReto} from '@/lib/reto-mensaje-diario-server'
import {avatarPropioReto} from '@/lib/reto-avatar'
import {esCuentaDemoEnviosFlor} from '@/lib/reto-envios-demo-server'
import {esCuentaDemoEnviosAlex} from '@/lib/reto-envios-demo-alex-server'
import {envioClienteLinkHabilitado} from '@/lib/reto-envio-cliente-link-server'
import {soporteRetoHabilitado} from '@/lib/reto-support-server'
import {leerGrupoWhatsAppReto} from '@/lib/reto-whatsapp-group-server'
import {estadoRetoDiciembre,retoAprendizajeHabilitado} from '@/lib/reto-diciembre-server'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {esUuid} from '@/lib/class-management'
import {esPerfilBaseReto} from '@/lib/reto-diciembre-segment'
import {leerAccesoAfiliadas} from '@/lib/affiliate-access-server'
import {DESTINO_INGRESO_RETO_DICIEMBRE} from '@/lib/farmasi-registration'
import SolicitarReto from '../registro/reto-diciembre/SolicitarReto'
import RetoClassroom from './RetoClassroom'
import LegacyRetoClassroom from './LegacyRetoClassroom'
import {retoExperienciaNuevaPara} from '@/lib/reto-experience'
import RetoPendingDashboard from './RetoPendingDashboard'
import {leerAgendaParaPerfil} from '@/lib/agenda-access-server'
import AgendaSegmento from '@/components/AgendaSegmento'
import {encuestaRetoPara} from '@/lib/reto-encuesta-access'
import {leerMiAfiliacionReto,soyInscriptaRetoDiciembreValida} from '@/lib/reto-affiliate-gate-server'
import {leerProgresoReto} from '@/lib/reto-learning-server'
import {leerMiNegocioReto,leerRankingNegocioReto} from '@/lib/reto-business-server'
import {negocioRetoDesconocido} from '@/lib/reto-business'
import {leerMiMuestra} from '@/lib/catalogo-personal-server'
import {aliasCatalogoPersonal} from '@/lib/catalogo-personal'
import {autorizarComunidad} from '@/lib/community-server'
import RetoVentasCliente from '@/components/reto/RetoVentasCliente'
import RetoRanking from '@/components/reto/RetoRanking'
import RetoPremios from '@/components/reto/RetoPremios'
import RetoVideo from './RetoVideo'
import type {ClaseRetoPublica,OnboardingReto} from './RetoClassroom'
import {leerModulosReto} from '@/lib/reto-modulos-server'
import type {ModuloReto} from '@/lib/reto-modulos'
type ClasesOrganizadasReto={clases:ClaseRetoPublica[];modulos:ModuloReto[]|null|undefined}
export const metadata={title:'Reto Diciembre · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
// Server snapshot only: client then maintains the clock for upcoming events.
function fechaAgendaServidor(){return Date.now()}
async function leerClasesReto(aprendizaje:boolean):Promise<ClasesOrganizadasReto|null>{
 try{
  const db=createAdminClient()
  const q=aprendizaje?db.from('reto_diciembre_clases').select('id,titulo,descripcion,orden,activo,tipo,modulo_id',{count:'exact'}):db.from('reto_diciembre_clases').select('id,titulo,descripcion,orden,activo',{count:'exact'})
  const [r,modulos]=await Promise.all([q.eq('activo',true).order('orden').order('id').limit(1000),aprendizaje?leerModulosReto(db):Promise.resolve(undefined)])
  const porId=new Map((modulos??[]).map(m=>[m.id,m]))
  if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return null
  const seen=new Set<string>(),clases:ClaseRetoPublica[]=[]
  for(const raw of r.data){
   const c=raw as Record<string,unknown>
   if(!esUuid(c.id)||seen.has(c.id)||typeof c.titulo!=='string'||!c.titulo.trim()||c.titulo.length>180||c.descripcion!==null&&typeof c.descripcion!=='string'||typeof c.descripcion==='string'&&c.descripcion.length>3000||typeof c.orden!=='number'||!Number.isInteger(c.orden)||c.orden<0||c.orden>9999||c.activo!==true||aprendizaje&&c.tipo!=='bienvenida'&&c.tipo!=='clase')return null
   if(aprendizaje&&c.tipo==='clase'&&!modulos){seen.add(c.id);continue}
   if(aprendizaje&&(c.tipo==='bienvenida'?c.modulo_id!==null:!esUuid(c.modulo_id)||!porId.has(c.modulo_id)))return null
   const mod=typeof c.modulo_id==='string'?porId.get(c.modulo_id):undefined
   seen.add(c.id);clases.push({id:c.id,titulo:c.titulo,descripcion:typeof c.descripcion==='string'?c.descripcion:'',orden:c.orden,activo:true,...(aprendizaje?{tipo:c.tipo as 'bienvenida'|'clase',moduloId:mod?.id??null,...(mod?{moduloAcceso:mod.acceso}:{})}:{})})
  }
  return clases.filter(c=>c.tipo==='bienvenida').length>1?null:{clases,modulos:aprendizaje?modulos??null:undefined}
 }catch(e){unstable_rethrow(e);return null}
}
// Preserve the existing classroom while the new OAuth-dependent experience is
// accepted in its explicit pilot. No new business/provider reads in this branch.
async function aulaAnterior(usuariaId:string){
 const supabase=await createClient()
 const [{data:clases,error},perfil]=await Promise.all([
  supabase.from('reto_diciembre_clases').select('id,titulo,descripcion,orden,activo').eq('activo',true).order('orden').order('id'),
  supabase.from('perfiles').select('rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada').eq('id',usuariaId).maybeSingle(),
 ])
 const mostrarUpgrade=!perfil.error&&Boolean(perfil.data)&&perfil.data?.tipo_usuario!=='socia'
 const afiliadas=perfil.data?await leerAccesoAfiliadas(supabase,usuariaId,perfil.data):{habilitada:false,error:true}
 const exclusivo=!perfil.error&&esPerfilBaseReto(perfil.data)&&!afiliadas.habilitada&&!afiliadas.error
 let calendario=null
 if(perfil.data&&process.env.SOCIAS_MODULE_ACCESS_ENABLED==='true'){
  try{const {data:{user}}=await supabase.auth.getUser();if(user?.id===usuariaId){const agenda=await leerAgendaParaPerfil(supabase,user,perfil.data);if(agenda.habilitada)calendario=<AgendaSegmento hitos={agenda.hitos} error={false} desde={fechaAgendaServidor()}/>}}
  catch(e){unstable_rethrow(e);calendario=<p role="alert" className="mt-5 text-sm">No pudimos comprobar tu calendario. Volvé a intentar.</p>}
 }
 return <LegacyRetoClassroom clases={clases} error={Boolean(error)} mostrarUpgrade={mostrarUpgrade} exclusivo={exclusivo} calendario={calendario}/>
}
export default async function RetoPage({searchParams}:{searchParams?:Promise<Record<string,string|string[]|undefined>>}={}){
 const {estado,usuariaId}=await estadoRetoDiciembre()
 if(estado==='sin_sesion')redirect(DESTINO_INGRESO_RETO_DICIEMBRE)
 if(estado==='encuesta')redirect(usuariaId&&encuestaRetoPara(usuariaId)?'/reto-diciembre/encuesta':'/bienvenida')
 const piloto=Boolean(usuariaId&&retoExperienciaNuevaPara(usuariaId))
 if(estado==='pendiente'&&usuariaId&&!piloto)return <RetoPendingDashboard/>
 if((estado!=='aprobada'&&!(estado==='pendiente'&&piloto))||!usuariaId)return <SolicitarReto inicial={estado}/>
 if(!retoExperienciaNuevaPara(usuariaId))return aulaAnterior(usuariaId)
 if(estado==='pendiente'&&!await soyInscriptaRetoDiciembreValida(usuariaId))return <RetoPendingDashboard verificarIngreso/>
 const supabase=await createClient()
 const perfil=await supabase.from('perfiles').select('id,nombre,rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada,avatar_url').eq('id',usuariaId).maybeSingle()
 if(perfil.error||perfil.data?.id!==usuariaId||perfil.data.rol!=='alumna'||perfil.data.estado!=='activa')return <main className="p-6"><h1>Reto Diciembre</h1><p role="alert">No pudimos comprobar tu acceso. Volvé a intentar.</p></main>
 const perfilVerificado=perfil.data
 const aprendizaje=retoAprendizajeHabilitado()
 // This profile was already verified above. Run only independent reads together;
 // class progress still awaits the validated class IDs and financial reads still
 // await a verified affiliation. All initial reads finish before the final gate.
 const clasesYProgreso=async()=>{
  const organizadas=await leerClasesReto(aprendizaje),clasesBase=organizadas?.clases??null
  const progreso=clasesBase&&aprendizaje?await leerProgresoReto(clasesBase.filter(c=>estado==='aprobada'||c.tipo==='bienvenida').map(c=>c.id)):{estado:'deshabilitado' as const,completadas:[]}
  return {clasesBase,progreso,modulos:organizadas?.modulos??(aprendizaje?null:undefined)}
 }
 const negocioYRanking=async()=>{
  const afiliacion=await leerMiAfiliacionReto()
  const conectada=estado==='aprobada'&&afiliacion.estado==='verificada'
  const [negocio,ranking]=await Promise.all([
   conectada?leerMiNegocioReto():Promise.resolve({estado:'denegado' as const,negocio:negocioRetoDesconocido()}),
   conectada?leerRankingNegocioReto():Promise.resolve({estado:'denegado' as const,filas:[]}),
  ])
  return {negocio,ranking}
 }
 const leerAgenda=async()=>{
  let agenda:Awaited<ReturnType<typeof leerAgendaParaPerfil>>|null=null,agendaError=false
  if(process.env.SOCIAS_MODULE_ACCESS_ENABLED==='true'){
   try{const {data:{user}}=await supabase.auth.getUser();if(user?.id===usuariaId)agenda=await leerAgendaParaPerfil(supabase,user,perfilVerificado,false,true)}
   catch(e){unstable_rethrow(e);agendaError=true}
  }
  return {agenda,agendaError}
 }
 const [{clasesBase,progreso,modulos},{negocio,ranking},muestra,comunidad,afiliadas,{agenda,agendaError}]=await Promise.all([
  clasesYProgreso(),negocioYRanking(),leerMiMuestra(),autorizarComunidad(),leerAccesoAfiliadas(supabase,usuariaId,perfilVerificado),leerAgenda(),
 ])
 const completadas=new Set(progreso.completadas),clases=clasesBase?.map(c=>({...c,...(progreso.estado==='lista'&&(estado==='aprobada'||c.tipo==='bienvenida')?{completada:completadas.has(c.id)}:{})}))??null
 const bienvenida=clases?.find(c=>c.tipo==='bienvenida')??null
 const mostrarUpgrade=!perfil.error && Boolean(perfil.data) && perfil.data?.tipo_usuario!=='socia'
 const exclusivo = !perfil.error && esPerfilBaseReto(perfil.data) && !afiliadas.habilitada && !afiliadas.error
 const agendaNegocio=agendaError?{hitos:[],error:true,desde:fechaAgendaServidor(),habilitada:false}:agenda?.habilitada?{hitos:agenda.hitos,error:false,desde:fechaAgendaServidor(),habilitada:true}:{hitos:[],error:false,desde:fechaAgendaServidor(),habilitada:false}
 const [actual,afiliacionActual]=await Promise.all([estadoRetoDiciembre(),leerMiAfiliacionReto()])
 if((actual.estado!=='aprobada'&&actual.estado!=='pendiente')||actual.usuariaId!==usuariaId||!retoExperienciaNuevaPara(usuariaId)||actual.estado==='pendiente'&&!await soyInscriptaRetoDiciembreValida(usuariaId))return <SolicitarReto inicial={actual.estado==='pendiente'?'error':actual.estado}/>
 const activa=actual.estado==='aprobada'&&afiliacionActual.estado==='verificada'
 const mensajeDiario=activa?await leerMensajeDiarioReto(perfilVerificado.nombre):undefined
 const onboarding:OnboardingReto={estado:activa?'activa':afiliacionActual.estado==='sin_conectar'?'sin_conectar':afiliacionActual.estado==='pendiente'?'pendiente':'error',enlaceUrl:'/afiliadas/catalogo-personal',...(activa&&muestra.elegible&&muestra.muestra?.publica&&aliasCatalogoPersonal(muestra.muestra.alias)?{catalogoUrl:'/catalogo/'+muestra.muestra.alias}:{})}
 const paso=(await searchParams)?.paso,pasoInicial=typeof paso==='string'&&['bienvenida','afiliacion','whatsapp','clases','negocio'].includes(paso)?paso:undefined
 return <RetoClassroom pasoInicial={pasoInicial} mensajeDiario={mensajeDiario} ayudaHabilitada={soporteRetoHabilitado()} grupoWhatsAppUrl={leerGrupoWhatsAppReto()} modulos={modulos} clases={clases} error={clases===null} mostrarUpgrade={mostrarUpgrade} exclusivo={exclusivo} agendaNegocio={activa?agendaNegocio:undefined} avatar={activa?avatarPropioReto(perfilVerificado.avatar_url,usuariaId,process.env.NEXT_PUBLIC_SUPABASE_URL):null} nombre={activa&&typeof perfilVerificado.nombre==='string'?perfilVerificado.nombre:undefined} onboarding={onboarding} bienvenida={bienvenida} videoBienvenida={bienvenida?<RetoVideo id={bienvenida.id} registro={progreso.estado==='lista'} completada={bienvenida.completada} bienvenida/>:undefined} registroProgreso={progreso.estado==='lista'} secuencia={aprendizaje&&process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED==='true'} negocio={activa?negocio.negocio:negocioRetoDesconocido()} premios={activa&&negocio.estado==='listo'?<RetoPremios/>:undefined} ventas={activa?<RetoVentasCliente mostrarResumen={false} ayudaHabilitada={soporteRetoHabilitado()} demoEnvios={esCuentaDemoEnviosFlor(usuariaId)||esCuentaDemoEnviosAlex(usuariaId)} formularioClienteHabilitado={envioClienteLinkHabilitado()} seguimientoHabilitado={process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED==='true'&&process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY==='true'} comisionesInternas={negocio.estado==='listo'&&process.env.SOCIAS_RETO_COMISION_INTERNA_ENABLED==='true'}/>:undefined} ranking={activa?<RetoRanking lectura={ranking} vistaPrevia={negocio.estado==='vista_previa'}/>:undefined} comunidad={{habilitada:!('error' in comunidad)&&!comunidad.admin&&comunidad.userId===usuariaId}} brochureUrl="/socias/reto-diciembre"/>
}
