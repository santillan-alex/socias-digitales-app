import {redirect} from 'next/navigation'
import {autorizarAdmin} from '@/lib/admin-auth'
import GestionModulos from './GestionModulos'

export const metadata={title:'Gestión de módulos · Panel de Flor',robots:{index:false,follow:false}}
export default async function GestionModulosPage(){
  const auth=await autorizarAdmin()
  if(auth.error)redirect(auth.error.status===401?'/login?next=%2Fadmin%2Fmodulos-accesos':'/inicio')
  return <GestionModulos/>
}
