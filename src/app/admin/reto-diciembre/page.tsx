import {redirect} from 'next/navigation'
import {autorizarAdmin} from '@/lib/admin-auth'
import {retoDiciembreHabilitado,claveVideoReto} from '@/lib/reto-diciembre-server'
import {createAdminClient} from '@/lib/supabase/admin'
import RetoAdmin from './RetoAdmin'
export const metadata={title:'Reto Diciembre · Panel de Flor',robots:{index:false,follow:false}}
export default async function AdminReto(){
 const auth=await autorizarAdmin()
 if(auth.error)redirect('/inicio')
 if(!retoDiciembreHabilitado())return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p className="mt-3 text-sm">El módulo todavía no está habilitado.</p></main>
 const db=createAdminClient()
 const [miembros,clases]=await Promise.all([
  db.from('reto_diciembre_membresias').select('usuaria_id,estado,perfil:perfiles!inner(nombre,estado,rol)').order('solicitada_at').order('usuaria_id').limit(1000),
  db.from('reto_diciembre_clases').select('id,titulo,descripcion,orden,activo,video_key').order('orden').order('id').limit(1000)
 ])
 if(miembros.error||clases.error||!miembros.data||!clases.data)return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p role="alert" className="mt-3 text-sm">No pudimos comprobar la información. Volvé a cargar el panel.</p></main>
 if(miembros.data.length>=1000||clases.data.length>=1000)return <main className="p-6"><h1 className="font-serif text-3xl">Reto Diciembre</h1><p role="alert" className="mt-3 text-sm">El listado requiere paginación adicional. No se muestran resultados parciales como si fueran completos.</p></main>
 // Preserve existing bounded roster: read survey completion only for its IDs.
 const encuestas=new Map<string,boolean>()
 const ids=miembros.data.map(m=>m.usuaria_id)
 let encuestasComprobadas=true
 for(let i=0;i<ids.length;i+=100){
  const lote=ids.slice(i,i+100)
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
 const filas=[]
 for(let i=0;i<miembros.data.length;i+=10){
  const lote=await Promise.all(miembros.data.slice(i,i+10).map(async m=>{
   const identidad=await db.auth.admin.getUserById(m.usuaria_id).catch(()=>null)
   const perfil=Array.isArray(m.perfil)?m.perfil[0]:m.perfil
   const user=identidad&&!identidad.error&&identidad.data.user?.id===m.usuaria_id?identidad.data.user:null
   return {id:m.usuaria_id,estado:m.estado,nombre:perfil?.nombre||'Alumna',
     email:user?.email||'Correo no disponible',
     confirmada:user?Boolean(user.email&&user.email_confirmed_at&&!user.is_anonymous):null,
     encuestaCompleta:encuestasComprobadas?encuestas.get(m.usuaria_id)??false:null,
     cuentaActiva:perfil&&typeof perfil.estado==='string'&&typeof perfil.rol==='string'?perfil.estado==='activa'&&perfil.rol!=='admin':null}
  }))
  filas.push(...lote)
 }
 return <RetoAdmin miembros={filas} clases={clases.data.map(c=>({id:c.id,titulo:c.titulo,descripcion:c.descripcion,orden:c.orden,activo:c.activo,tieneVideo:claveVideoReto(c.id,c.video_key)}))}/>
}
