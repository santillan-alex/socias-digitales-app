import {redirect} from 'next/navigation'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'
import {RUTA_BIENVENIDA_RETO_DICIEMBRE,RUTA_RETO_DICIEMBRE} from '@/lib/farmasi-registration'
import RegistroPage from '../page'
import SolicitarReto from './SolicitarReto'
export const metadata={title:'Reto Diciembre · Socias Digitales',robots:{index:false,follow:false}}
export default async function RegistroReto(){
 const {estado}=await estadoRetoDiciembre()
 if(estado==='sin_sesion')return <RegistroPage/>
 if(estado==='encuesta')redirect(RUTA_BIENVENIDA_RETO_DICIEMBRE)
 if(estado==='aprobada'||estado==='pendiente')redirect(RUTA_RETO_DICIEMBRE)
 return <SolicitarReto inicial={estado} autoSolicitar={estado==='sin_solicitud'}/>
}
