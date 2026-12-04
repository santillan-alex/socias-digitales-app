import 'server-only'
import { randomBytes } from 'node:crypto'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { createAdminClient } from './supabase/admin'
import { esCuentaPrueba } from './test-accounts'
import { permitePilotoComercialPrueba } from './catalogo-test-pilot'
import { aliasCatalogoPersonal,elegibleCatalogoPersonal,entradaAliasPersonal,proyectarCatalogoPersonal,type AliasPersonal,type CatalogoPersonalPublico,type EstadoMiCatalogo,type ProductoVersionadoPublico } from './catalogo-personal'
import { proveedorCatalogoPersonalDisponible,resolverCatalogoPersonalVerificado } from './catalogo-personal-provider-server'
import { CAMPOS_RETO_PRODUCTOS,pilotoRetoHabilitado } from './reto-catalogo-server'
import { idReto,productoRetoPublico,RETO_MAX_PRODUCTOS,versionReto } from './reto-catalogo'

export const HEADERS_CATALOGO_PERSONAL={'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
export const catalogoPersonalHabilitado=()=>process.env.SOCIAS_CATALOGO_PERSONAL_HABILITADO==='true'&&pilotoRetoHabilitado()
type Db=Awaited<ReturnType<typeof createClient>>
type Sesion={db:Db;id:string;confirmada:boolean}
type FallaSesion={estado:'deshabilitado'|'sin_sesion'|'sin_confirmar'|'error'}
function dto(row:unknown,id:string):AliasPersonal|null{
 if(row===null)return null
 if(!row||typeof row!=='object')throw Error()
 const r=row as Record<string,unknown>
 if(r.owner_id!==id||!aliasCatalogoPersonal(r.slug)||typeof r.consentimiento_publico!=='boolean'||!versionReto(r.revision))throw Error()
 return {alias:r.slug,consentimiento:r.consentimiento_publico,revision:r.revision}
}
async function sesion():Promise<Sesion|FallaSesion>{
 try{
  const db=await createClient(),{data:{user},error}=await db.auth.getUser()
  if(error||!user||user.is_anonymous)return {estado:'sin_sesion'}
  // Own reads and withdrawals remain possible when a commercial QA pilot ends.
  // Positive actions still require the separately checked eligibility below.
  if(!idReto(user.id))return {estado:'sin_sesion'}
  return {db,id:user.id,confirmada:Boolean(user.email&&user.email_confirmed_at)}
 }catch(e){unstable_rethrow(e);return {estado:'error'}}
}
async function elegibilidad(db:Db,id:string,preparacion=false):Promise<boolean|null>{
 const permitirCuentaPrueba=permitePilotoComercialPrueba(id)
 if(esCuentaPrueba(id)&&!permitirCuentaPrueba)return false
 const [perfil,afiliada,reto]=await Promise.all([
  db.from('perfiles').select('id,rol,estado,tipo_usuario,desafio_socias_habilitada,desafio_socias_estado,socias_farmaci_habilitada').eq('id',id).maybeSingle(),
  db.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',id).maybeSingle(),
  db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',id).maybeSingle(),
 ])
 if(perfil.error||!perfil.data||perfil.data.id!==id||afiliada.error||reto.error||afiliada.data&&afiliada.data.usuaria_id!==id||reto.data&&reto.data.usuaria_id!==id)return null
 if(preparacion&&reto.data?.estado==='pendiente'&&perfil.data.rol==='alumna'&&perfil.data.estado==='activa'&&await preparacionPendienteReto(db,id))return true
 return elegibleCatalogoPersonal(perfil.data,afiliada.data?.habilitada===true,reto.data?.estado==='aprobada',{permitirCuentaPrueba})
}
async function leerAlias(s:Sesion){
 const lectura=await s.db.from('catalogo_personal_aliases').select('owner_id,slug,consentimiento_publico,revision').eq('owner_id',s.id).maybeSingle()
 if(lectura.error)throw Error()
 return dto(lectura.data,s.id)
}
export async function leerMiCatalogoPersonal():Promise<EstadoMiCatalogo>{
 const s=await sesion();if('estado' in s)return s
 try{
  const alias=await leerAlias(s)
  if(!catalogoPersonalHabilitado()||!s.confirmada){if(alias?.consentimiento)return {estado:'lista',elegible:false,alias,urlPropuesta:null};return {estado:!catalogoPersonalHabilitado()?'deshabilitado':'sin_confirmar'}}
  const elegible=await elegibilidad(s.db,s.id,true)
  if(elegible===null&&!alias?.consentimiento)return {estado:'error'}
  return {estado:'lista',elegible:elegible===true,alias,urlPropuesta:null}
 }catch(e){unstable_rethrow(e);return {estado:catalogoPersonalHabilitado()?'error':'deshabilitado'}}
}
type ResultadoGuardado={status:number;alias?:AliasPersonal;mensaje?:string}
export async function guardarMiAliasPersonal(input:unknown):Promise<ResultadoGuardado>{
 const entrada=entradaAliasPersonal(input)
 if(!entrada)return {status:400,mensaje:'Revisá el alias y la confirmación.'}
 // Private preparation only: no new commercial publication authorization.
 if(entrada.consentimiento)return {status:403,mensaje:'La autorización de publicación todavía no está disponible.'}
 const s=await sesion()
 if('estado' in s)return {status:s.estado==='sin_sesion'?401:s.estado==='sin_confirmar'?403:503,mensaje:'No pudimos comprobar tu acceso.'}
 try{
  const actual=await leerAlias(s)
  const retirar=actual!==null&&!entrada.consentimiento
  // In the guided Reto, only the server assigns a new alias. Old aliases and
  // their withdrawal permissions are not affected by this policy.
  if(!actual&&await inscriptaRetoAutomatico(s.id))return {status:403,mensaje:'El Reto asigna tu enlace automáticamente. Volvé a cargar la página.'}
  if(!retirar&&(!catalogoPersonalHabilitado()||!s.confirmada))return {status:403,mensaje:'Tu acceso no permite reservar el alias.'}
  const elegible=retirar?false:await elegibilidad(s.db,s.id,true)
  if(!retirar&&elegible!==true)return {status:elegible===null?503:403,mensaje:'Tu acceso todavía no permite reservar un alias.'}
  if(actual&&actual.alias!==entrada.alias)return {status:409,mensaje:'El alias reservado no se puede cambiar.'}
  if((actual?.revision??null)!==entrada.esperado)return {status:409,mensaje:'La autorización cambió. Recargá y comprobá.'}
  if(actual&&actual.consentimiento===entrada.consentimiento)return {status:200,alias:actual}
  const revisionEsperada=actual?actual.revision+1:1
  const {data,error}=await createAdminClient().rpc(await preparacionPendienteReto(s.db,s.id)?'guardar_alias_catalogo_personal_reto_inscripta':'guardar_alias_catalogo_personal',{p_actor:s.id,p_alias:entrada.alias,p_consentimiento:entrada.consentimiento,p_esperado:entrada.esperado})
  if(!error&&data==='no_disponible')return {status:409,mensaje:'Ese alias no está disponible. Elegí otro.'}
  if(!error&&data==='sin_acceso')return {status:403,mensaje:'Tu acceso no permite reservar el catálogo.'}
  const confirmado=await leerAlias(s)
  if(!error&&data==='guardado'&&confirmado?.alias===entrada.alias&&confirmado.consentimiento===entrada.consentimiento&&confirmado.revision===revisionEsperada)return {status:200,alias:confirmado}
  return {status:!error&&data==='conflicto'?409:503,mensaje:'No pudimos confirmar el guardado. Recargá y comprobá tu alias antes de reintentar.'}
 }catch(e){unstable_rethrow(e);return {status:503,mensaje:'No pudimos comprobar el guardado. Recargá antes de reintentar.'}}
}
export async function leerCatalogoPersonalPublico(alias:unknown):Promise<CatalogoPersonalPublico|null>{
 if(!catalogoPersonalHabilitado()||!proveedorCatalogoPersonalDisponible()||!aliasCatalogoPersonal(alias))return null
 try{
  const db=createAdminClient(),leerConsentimiento=()=>db.from('catalogo_personal_aliases').select('owner_id,slug,consentimiento_publico,revision').eq('slug',alias).eq('consentimiento_publico',true).maybeSingle()
  const perfil=await leerConsentimiento()
  if(perfil.error||!perfil.data||perfil.data.slug!==alias||perfil.data.consentimiento_publico!==true||!versionReto(perfil.data.revision)||!idReto(perfil.data.owner_id))return null
  const ownerId=perfil.data.owner_id
  if(await elegibilidad(db,ownerId)!==true)return null
  const identidad=await db.auth.admin.getUserById(ownerId),user=identidad.data.user
  if(identidad.error||user?.id!==ownerId||!user.email||!user.email_confirmed_at||user.is_anonymous)return null
  async function publicados():Promise<ProductoVersionadoPublico[]|null>{
   const r=await db.from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS,{count:'exact'}).eq('estado','publicado').order('nombre').order('id').limit(RETO_MAX_PRODUCTOS)
   if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return null
   return r.data.map(row=>{if(!versionReto(row.version))throw Error();return {producto:productoRetoPublico(row),version:row.version}})
  }
  const productos=await publicados();if(!productos?.length)return null
  const verificacion=await resolverCatalogoPersonalVerificado(ownerId,productos);if(!verificacion)return null
  const [consent,actuales,activa,identidadActual]=await Promise.all([leerConsentimiento(),publicados(),elegibilidad(db,ownerId),db.auth.admin.getUserById(ownerId)])
  if(consent.error||consent.data?.owner_id!==ownerId||consent.data?.slug!==alias||consent.data?.consentimiento_publico!==true||consent.data.revision!==perfil.data.revision||identidadActual.error||identidadActual.data.user?.id!==ownerId||!identidadActual.data.user.email||!identidadActual.data.user.email_confirmed_at||identidadActual.data.user.is_anonymous||activa!==true||!actuales?.length||actuales.length!==productos.length)return null
  const versiones=new Map(productos.map(p=>[p.producto.id,p.version]));if(actuales.some(p=>versiones.get(p.producto.id)!==p.version))return null
  return proyectarCatalogoPersonal(alias,ownerId,actuales,verificacion)
 }catch(e){unstable_rethrow(e);return null}
}

// Only this separate explicit gate allows display, never a commercial link.
export const catalogoPersonalAdminHabilitado=()=>process.env.SOCIAS_CATALOGO_PERSONAL_ADMIN_HABILITADO==='true'
// Keep this marker true after the separate migration even when display is disabled,
// so existing showcase consent can still be withdrawn.
const muestraSchemaLista=()=>process.env.SOCIAS_CATALOGO_PERSONAL_MUESTRA_SCHEMA_READY==='true'
export const muestraPersonalHabilitada=()=>muestraSchemaLista()&&catalogoPersonalHabilitado()&&process.env.SOCIAS_CATALOGO_PERSONAL_MUESTRA_HABILITADO==='true'
import { proyectarMuestraPersonal,entradaConsentimientoMuestra,type ConsentimientoMuestra,type CatalogoPersonalMuestra } from './catalogo-personal'
const camposMuestra='owner_id,slug,muestra_publica,revision_muestra,version_consentimiento_muestra'
function dtoMuestra(row:unknown,id:string):ConsentimientoMuestra|null{
 if(!row||typeof row!=='object')return null
 const r=row as Record<string,unknown>
 if(r.owner_id!==id||!aliasCatalogoPersonal(r.slug)||typeof r.muestra_publica!=='boolean'||!versionReto(r.revision_muestra)||r.muestra_publica&&r.version_consentimiento_muestra!==3)return null
 return {alias:r.slug,publica:r.muestra_publica,revision:r.revision_muestra}
}
async function leerMuestra(s:Sesion){const r=await s.db.from('catalogo_personal_aliases').select(camposMuestra).eq('owner_id',s.id).maybeSingle();return r.error?null:dtoMuestra(r.data,s.id)}
const encuestaPropiaReto=()=>process.env.RETO_DICIEMBRE_ENABLED==='true'&&process.env.RETO_ENCUESTA_ENABLED==='true'&&process.env.RETO_ENCUESTA_SCHEMA_READY==='true'
async function encuestaRetoDelActor(id:string){return encuestaPropiaReto()&&(await import('./reto-encuesta-access')).encuestaRetoPara(id)}
async function inscriptaRetoAutomatico(id:string){return await encuestaRetoDelActor(id)&&await (await import('./reto-affiliate-gate-server')).soyInscriptaRetoDiciembreValida(id)}
async function preparacionPendienteReto(db:Db,id:string){
 if(!await encuestaRetoDelActor(id))return false
 const r=await db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',id).maybeSingle()
 return !r.error&&r.data?.usuaria_id===id&&r.data.estado==='pendiente'&&await (await import('./reto-affiliate-gate-server')).soyInscriptaRetoDiciembreValida(id)
}
async function bienvenidaCompletaCatalogo(db:Db,id:string,preparacion=false){
 if(await encuestaRetoDelActor(id)){
  const miembro=await db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',id).maybeSingle()
  if(miembro.error||miembro.data&&miembro.data.usuaria_id!==id)return false
  if(miembro.data?.estado==='aprobada'||preparacion&&miembro.data?.estado==='pendiente'){const {leerCompletitudEncuestaReto}=await import('./reto-encuesta-access');return await leerCompletitudEncuestaReto(db,id)==='completa'}
 }
 const r=await db.from('bienvenida_perfiles').select('usuaria_id,completado_at').eq('usuaria_id',id).maybeSingle();return !r.error&&r.data?.usuaria_id===id&&typeof r.data.completado_at==='string'&&Number.isFinite(Date.parse(r.data.completado_at))
}
export async function leerMiMuestra():Promise<{muestra:ConsentimientoMuestra|null;elegible:boolean;habilitada:boolean}>{
 if(!muestraSchemaLista())return {muestra:null,elegible:false,habilitada:false}
 const s=await sesion(),habilitada=muestraPersonalHabilitada()
 if('estado' in s)return {muestra:null,elegible:false,habilitada:false}
 try{
  const muestra=await leerMuestra(s)
  return {muestra,habilitada,elegible:habilitada&&s.confirmada&&await elegibilidad(s.db,s.id,true)===true&&await bienvenidaCompletaCatalogo(s.db,s.id,true)}
 }catch(e){unstable_rethrow(e);return {muestra:null,elegible:false,habilitada:false}}
}
export async function guardarMiMuestra(input:unknown):Promise<{status:number;muestra?:ConsentimientoMuestra}>{
 const e=entradaConsentimientoMuestra(input);if(!e)return {status:400}
 if(!muestraSchemaLista())return {status:403}
 const s=await sesion();if('estado' in s)return {status:s.estado==='sin_sesion'?401:503}
 try{
  const actual=await leerMuestra(s)
  if(!actual||actual.revision!==e.revision)return {status:409}
  if(e.publica&&(!muestraPersonalHabilitada()||!s.confirmada||await elegibilidad(s.db,s.id,true)!==true||!await bienvenidaCompletaCatalogo(s.db,s.id,true)))return {status:403}
  if(actual.publica===e.publica)return {status:200,muestra:actual}
  const r=await createAdminClient().rpc(await preparacionPendienteReto(s.db,s.id)?'guardar_muestra_catalogo_personal_reto_inscripta':await encuestaRetoDelActor(s.id)?'guardar_muestra_catalogo_personal_con_encuesta_reto':'guardar_muestra_catalogo_personal',{p_actor:s.id,p_publica:e.publica,p_revision:e.revision,p_consent_version:e.consentVersion})
  const confirmada=await leerMuestra(s)
  return !r.error&&r.data==='guardado'&&confirmada?.alias===actual.alias&&confirmada.publica===e.publica&&confirmada.revision===actual.revision+1?{status:200,muestra:confirmada}:{status:409}
 }catch(e){unstable_rethrow(e);return {status:503}}
}
/** A private opaque slug (96 bits of entropy), compatible with the existing
 * letter-only catalogue URLs. It deliberately contains no profile or Whop data. */
function nuevoAliasAutomatico(){return 'socia-'+randomBytes(12).toString('hex').replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)))}
/** One explicit visibility consent action for a new Reto catalogue. Reservation
 * uses the deployed owner/slug-unique RPC; the independent V3 visibility RPC
 * never grants commercial rights. Existing names and all other consents stay
 * intact. A delayed retry cannot republish a subsequently withdrawn catalogue. */
export async function prepararMiCatalogoAutomatico(input:unknown):Promise<{status:number;muestra?:ConsentimientoMuestra}>{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='consentVersion,publica'||(input as Record<string,unknown>).publica!==true||(input as Record<string,unknown>).consentVersion!==3)return {status:400}
 if(!muestraPersonalHabilitada())return {status:403}
 const s=await sesion();if('estado' in s)return {status:s.estado==='sin_sesion'?401:503}
 try{
  const permitido=async()=>muestraPersonalHabilitada()&&s.confirmada&&await inscriptaRetoAutomatico(s.id)&&await elegibilidad(s.db,s.id,true)===true&&await bienvenidaCompletaCatalogo(s.db,s.id,true)
  if(!await permitido())return {status:403}
  const db=createAdminClient()
  let actual=await leerAlias(s)
  for(let intento=0;!actual&&intento<4;intento++){
   const alias=nuevoAliasAutomatico()
   const r=await db.rpc('guardar_alias_catalogo_personal_reto_inscripta',{p_actor:s.id,p_alias:alias,p_consentimiento:false,p_esperado:null})
   actual=await leerAlias(s)
   if(r.error)return {status:503}
   if(r.data==='sin_acceso')return {status:403}
   if(actual){if(!['guardado','conflicto','no_disponible'].includes(r.data))return {status:503};break}
   // Never retry an uncertain write. Only the RPC's definitive collision can
   // safely generate a different name; owner conflicts are resolved by readback.
   if(r.data!=='no_disponible')return {status:409}
  }
  if(!actual)return {status:409}
  const previa=await leerMuestra(s)
  if(!previa||previa.alias!==actual.alias)return {status:503}
  if(!await permitido())return {status:403}
  if(previa.publica)return {status:200,muestra:previa}
  if(previa.revision!==1)return {status:409}
  const r=await db.rpc('guardar_muestra_catalogo_personal_reto_inscripta',{p_actor:s.id,p_publica:true,p_revision:1,p_consent_version:3})
  const confirmada=await leerMuestra(s)
  if(r.data==='sin_acceso'||!await permitido())return {status:403}
  return !r.error&&['guardado','conflicto'].includes(r.data)&&confirmada?.alias===actual.alias&&confirmada.publica&&confirmada.revision===2?{status:200,muestra:confirmada}:{status:409}
 }catch(e){unstable_rethrow(e);return {status:503}}
}
export async function leerMuestraPersonalPublica(alias:unknown):Promise<CatalogoPersonalMuestra|null>{
 if(!muestraPersonalHabilitada()||!aliasCatalogoPersonal(alias))return null
 try{
  const db=createAdminClient()
  const consent=()=>db.from('catalogo_personal_aliases').select(camposMuestra).eq('slug',alias).eq('muestra_publica',true).eq('version_consentimiento_muestra',3).maybeSingle()
  const primera=await consent(),id=primera.data?.owner_id
  if(primera.error||!idReto(id)||esCuentaPrueba(id)&&!permitePilotoComercialPrueba(id))return null
  const a=dtoMuestra(primera.data,id);if(!a?.publica||a.alias!==alias)return null
  const autorizado=async()=>{
   const [acceso,encuesta,auth]=await Promise.all([elegibilidad(db,id),bienvenidaCompletaCatalogo(db,id),db.auth.admin.getUserById(id)])
   const u=auth.data.user
   return acceso===true&&encuesta&&!auth.error&&u?.id===id&&Boolean(u.email&&u.email_confirmed_at&&!u.is_anonymous)
  }
  if(!await autorizado())return null
  const productos=async()=>{
   const r=await db.from('reto_catalogo_productos').select(CAMPOS_RETO_PRODUCTOS,{count:'exact'}).eq('estado','publicado').order('nombre').order('id').limit(RETO_MAX_PRODUCTOS)
   if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return null
   return r.data.map(row=>{if(row.estado!=='publicado'||!versionReto(row.version))throw Error();return {producto:productoRetoPublico(row),version:row.version}})
  }
  const uno=await productos();if(!uno)return null
  const [dos,c,autorizada]=await Promise.all([productos(),consent(),autorizado()])
  if(!dos||c.error||!autorizada||c.data?.owner_id!==id)return null
  const actual=dtoMuestra(c.data,id),versiones=new Map(uno.map(p=>[p.producto.id,p.version]))
  if(!actual?.publica||actual.alias!==alias||actual.revision!==a.revision||dos.length!==uno.length||dos.some(p=>versiones.get(p.producto.id)!==p.version))return null
  return proyectarMuestraPersonal(alias,dos)
 }catch(e){unstable_rethrow(e);return null}
}
