import {redirect} from 'next/navigation'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'
import {createClient} from '@/lib/supabase/server'
import {esPerfilBaseReto} from '@/lib/reto-diciembre-segment'
import {leerAccesoAfiliadas} from '@/lib/affiliate-access-server'
import {DESTINO_INGRESO_RETO_DICIEMBRE} from '@/lib/farmasi-registration'
import SolicitarReto from '../registro/reto-diciembre/SolicitarReto'
import RetoClassroom from './RetoClassroom'
export const metadata={title:'Reto Diciembre · Socias Digitales',robots:{index:false,follow:false}}
export default async function RetoPage(){
 const {estado,usuariaId}=await estadoRetoDiciembre()
 if(estado==='sin_sesion')redirect(DESTINO_INGRESO_RETO_DICIEMBRE)
 if(estado==='encuesta')redirect('/bienvenida')
 if(estado!=='aprobada'||!usuariaId)return <SolicitarReto inicial={estado}/>
 const supabase=await createClient()
 const {data:clases,error}=await supabase.from('reto_diciembre_clases').select('id,titulo,descripcion,orden,activo').eq('activo',true).order('orden').order('id')
 const perfil=await supabase.from('perfiles').select('rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada').eq('id',usuariaId).maybeSingle()
 const mostrarUpgrade=!perfil.error && Boolean(perfil.data) && perfil.data?.tipo_usuario!=='socia'
 const afiliadas = perfil.data ? await leerAccesoAfiliadas(supabase,usuariaId,perfil.data) : {habilitada:false,error:true}
 const exclusivo = !perfil.error && esPerfilBaseReto(perfil.data) && !afiliadas.habilitada && !afiliadas.error
 return <RetoClassroom clases={clases} error={Boolean(error)} mostrarUpgrade={mostrarUpgrade} exclusivo={exclusivo}/>
}
