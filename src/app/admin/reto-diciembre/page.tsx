import {redirect} from 'next/navigation'
import {autorizarAdmin} from '@/lib/admin-auth'
import {retoDiciembreHabilitado,retoAprendizajeHabilitado,claveVideoReto} from '@/lib/reto-diciembre-server'
import {createAdminClient} from '@/lib/supabase/admin'
import {encuestaRetoHabilitada,encuestaRetoPara,leerCompletitudEncuestaReto} from '@/lib/reto-encuesta-access'
import RetoAdmin from './RetoAdmin'
import {esCuentaPrueba} from '@/lib/test-accounts'
import {inscripcionGratuitaRetoGeneral} from '@/lib/reto-experience'
type ClaseAdmin={id:string;titulo:string;descripcion:string;orden:number;activo:boolean;video_key:string|null;tipo?:'bienvenida'|'clase'}
function claseAdmin(value:unknown,tipada:boolean):value is ClaseAdmin{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const c=value as Record<string,unknown>
 return typeof c.id==='string'&&typeof c.titulo==='string'&&typeof c.descripcion==='string'&&typeof c.orden==='number'&&Number.isInteger(c.orden)&&typeof c.activo==='boolean'&&(c.video_key===null||typeof c.video_key==='string')&&(!tipada||c.tipo==='bienvenida'||c.tipo==='clase')
}
export const metadata={title:'Reto Diciembre · Panel de Flor',robots:{index:false,follow:false}}
export default async function AdminReto(){
 const auth=await autorizarAdmin()
 if(auth.error)redirect('/inicio')
 if(!retoDiciembreHabilitado())return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p className="mt-3 text-sm">El módulo todavía no está habilitado.</p></main>
 const db=createAdminClient()
 const aprendizaje=retoAprendizajeHabilitado()
 const [miembros,clases]=await Promise.all([
  db.from('reto_diciembre_membresias').select('usuaria_id,estado,perfil:perfiles!inner(nombre,estado,rol)').order('solicitada_at').order('usuaria_id').limit(1000),
  db.from('reto_diciembre_clases').select(aprendizaje?'id,titulo,descripcion,orden,activo,video_key,tipo':'id,titulo,descripcion,orden,activo,video_key').order('orden').order('id').limit(1000)
 ])
 if(miembros.error||clases.error||!miembros.data||!clases.data)return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p role="alert" className="mt-3 text-sm">No pudimos comprobar la información. Volvé a cargar el panel.</p></main>
 if(miembros.data.length>=1000||clases.data.length>=1000)return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p role="alert" className="mt-3 text-sm">El listado requiere paginación adicional. No se muestran resultados parciales como si fueran completos.</p></main>
 const clasesRaw:unknown=clases.data
 if(!Array.isArray(clasesRaw)||!clasesRaw.every((c):c is ClaseAdmin=>claseAdmin(c,aprendizaje)))return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p role="alert" className="mt-3 text-sm">No pudimos comprobar la organización de las clases. Volvé a cargar el panel.</p></main>
 // Preserve existing bounded roster: read survey completion only for its IDs.
 const encuestas=new Map<string,boolean>()
 const ids=miembros.data.map(m=>m.usuaria_id)
 const nuevas=new Map<string,boolean|null>(),idsNuevos=ids.filter(id=>encuestaRetoPara(id)),idsAnteriores=ids.filter(id=>!encuestaRetoPara(id))
 let encuestasComprobadas=true
 for(let i=0;i<idsNuevos.length;i+=10){
  const results=await Promise.all(idsNuevos.slice(i,i+10).map(async id=>({id,estado:await leerCompletitudEncuestaReto(db,id).catch(()=> 'error' as const)})))
  for(const r of results)nuevas.set(r.id,r.estado==='error'||r.estado==='deshabilitada'?null:r.estado==='completa')
 }
 for(let i=0;i<idsAnteriores.length;i+=100){
  const lote=idsAnteriores.slice(i,i+100)
  try{
   const resultado=await db.from('bienvenida_perfiles').select('usuaria_id,completado_at',{count:'exact'}).in('usuaria_id',lote).range(0,lote.length-1)
   if(resultado.error||!Array.isArray(resultado.data)||resultado.count!==resultado.data.length||resultado.data.length>lote.length){encuestasComprobadas=false;break}
   for(const fila of resultado.data){
    if(!lote.includes(fila.usuaria_id)||encuestas.has(fila.usuaria_id)||!(fila.completado_at===null||typeof fila.completado_at==='string'&&Number.isFinite(Date.parse(fila.completado_at)))){encuestasComprobadas=false;break}
    encuestas.set(fila.usuaria_id,Boolean(fila.completado_at))
   }
   if(!encuestasComprobadas)break
  }catch{encuestasComprobadas=false;break}
 }
 // Only the known edition roster is read, never buyer or provider IDs.
 const estadosWhop=new Map<string,'pendiente'|'revisada'|'rechazada'|'retirada'>()
 let whopComprobado=process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY==='true'
 const usuariosWhop=idsNuevos
 if(whopComprobado)for(let i=0;i<usuariosWhop.length;i+=100){
  const lote=usuariosWhop.slice(i,i+100)
  try{
   const r=await db.from('whop_single_affiliate_connections').select('owner_id,state',{count:'exact'}).in('owner_id',lote).range(0,lote.length-1)
   if(r.error||!Array.isArray(r.data)||r.count!==r.data.length||r.data.length>lote.length){whopComprobado=false;break}
   for(const x of r.data){
    if(!lote.includes(x.owner_id)||estadosWhop.has(x.owner_id)||!['pendiente','revisada','rechazada','retirada'].includes(x.state)){whopComprobado=false;break}
    estadosWhop.set(x.owner_id,x.state as 'pendiente'|'revisada'|'rechazada'|'retirada')
   }
   if(!whopComprobado)break
  }catch{whopComprobado=false;break}
 }
 const filas=[]
 for(let i=0;i<miembros.data.length;i+=10){
  const lote=await Promise.all(miembros.data.slice(i,i+10).map(async m=>{
   const identidad=await db.auth.admin.getUserById(m.usuaria_id).catch(()=>null)
   const perfil=Array.isArray(m.perfil)?m.perfil[0]:m.perfil
   const user=identidad&&!identidad.error&&identidad.data.user?.id===m.usuaria_id?identidad.data.user:null
   const flujoWhop=encuestaRetoPara(m.usuaria_id)
   const whopEstado:'pendiente'|'revisada'|'rechazada'|'retirada'|'sin_vincular'|null=flujoWhop&&whopComprobado?estadosWhop.get(m.usuaria_id)??'sin_vincular':null
   return {id:m.usuaria_id,estado:m.estado,nombre:perfil?.nombre||'Alumna',esPrueba:esCuentaPrueba(m.usuaria_id),flujoWhop,whopEstado,
     email:user?.email||'Correo no disponible',
     confirmada:user?Boolean(user.email&&user.email_confirmed_at&&!user.is_anonymous):null,
     encuestaCompleta:encuestaRetoPara(m.usuaria_id)?nuevas.get(m.usuaria_id)??null:encuestasComprobadas?encuestas.get(m.usuaria_id)??false:null,
     cuentaActiva:perfil&&typeof perfil.estado==='string'&&typeof perfil.rol==='string'?perfil.estado==='activa'&&perfil.rol!=='admin':null}
  }))
  filas.push(...lote)
 }
 return <RetoAdmin miembros={filas} inscripcionLibre={inscripcionGratuitaRetoGeneral()} encuestaRetoActiva={encuestaRetoHabilitada()} aprendizajeHabilitado={aprendizaje} clases={clasesRaw.map(c=>({id:c.id,titulo:c.titulo,descripcion:c.descripcion,orden:c.orden,activo:c.activo,...(aprendizaje?{tipo:c.tipo}:{}),tieneVideo:claveVideoReto(c.id,c.video_key)}))}/>
}
