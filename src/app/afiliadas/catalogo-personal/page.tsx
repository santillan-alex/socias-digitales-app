import { redirect } from 'next/navigation'
import MuestraPersonal from './MuestraPersonal'
import { leerMiCatalogoPersonal, leerMiMuestra } from '@/lib/catalogo-personal-server'
import MiCatalogoPersonal from './MiCatalogoPersonal'
import NativeLinksOwner from './NativeLinksOwner'
import {leerMisEnlacesNativos} from '@/lib/whop-personal-native-links-server'
export const metadata={title:'Mi catálogo · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function MiCatalogoPersonalPage(){
 const estado=await leerMiCatalogoPersonal()
 if(estado.estado==='sin_sesion')redirect('/login?next=%2Fafiliadas%2Fcatalogo-personal')
 const [m,nativos]=await Promise.all([leerMiMuestra(),leerMisEnlacesNativos()])
 return <><MiCatalogoPersonal inicial={estado} enlacesHabilitados={nativos.enabled&&nativos.eligible}/>{m.muestra&&(m.elegible||m.muestra.publica)&&<div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada} enlacesHabilitados={nativos.enabled}/></div>}{(nativos.enabled&&nativos.eligible||nativos.links.some(l=>l.state!=='retirada'))&&<NativeLinksOwner initial={nativos.links} products={nativos.products} enabled={nativos.enabled} eligible={nativos.eligible}/>}</>
}
