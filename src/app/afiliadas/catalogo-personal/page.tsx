import { redirect } from 'next/navigation'
import MuestraPersonal from './MuestraPersonal'
import { leerMiCatalogoPersonal, leerMiMuestra } from '@/lib/catalogo-personal-server'
import MiCatalogoPersonal from './MiCatalogoPersonal'
import NativeLinksOwner from './NativeLinksOwner'
import {leerMisEnlacesNativos} from '@/lib/whop-personal-native-links-server'
import SingleCodeOwner from './SingleCodeOwner'
import {leerEstadoOAuthOwner} from '@/lib/whop-oauth-owner-server'
import {leerMiCodigoWhop} from '@/lib/whop-single-affiliate-server'
export const metadata={title:'Mi catálogo · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function MiCatalogoPersonalPage(){
 const estado=await leerMiCatalogoPersonal()
 if(estado.estado==='sin_sesion')redirect('/login?next=%2Fafiliadas%2Fcatalogo-personal')
 const [m,nativos,codigo,oauth]=await Promise.all([leerMiMuestra(),leerMisEnlacesNativos(),leerMiCodigoWhop(),leerEstadoOAuthOwner()])
 return <><MiCatalogoPersonal inicial={estado} enlacesHabilitados={nativos.enabled&&nativos.eligible}/>{m.muestra&&(m.elegible||m.muestra.publica)&&<div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada} enlacesHabilitados={nativos.enabled}/></div>}{(codigo.enabled&&codigo.eligible||codigo.record&&codigo.record.state!=='retirada')&&<SingleCodeOwner initial={codigo.record} products={codigo.products} enabled={codigo.enabled} eligible={codigo.eligible} pilotAvailable={codigo.pilotAvailable} oauthEnabled={oauth.enabled} oauthVerified={oauth.verified}/>} {(nativos.enabled&&nativos.eligible&&!codigo.enabled||nativos.links.some(l=>l.state!=='retirada'))&&<NativeLinksOwner initial={nativos.links} products={nativos.products} enabled={nativos.enabled&&!codigo.enabled} eligible={nativos.eligible}/>}</>
}
