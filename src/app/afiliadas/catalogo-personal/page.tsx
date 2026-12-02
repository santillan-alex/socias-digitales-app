import { redirect } from 'next/navigation'
import MuestraPersonal from './MuestraPersonal'
import { leerMiCatalogoPersonal, leerMiMuestra } from '@/lib/catalogo-personal-server'
import MiCatalogoPersonal from './MiCatalogoPersonal'
import NativeLinksOwner from './NativeLinksOwner'
import {leerMisEnlacesNativos} from '@/lib/whop-personal-native-links-server'
import SingleCodeOwner from './SingleCodeOwner'
import {leerMiCodigoWhop} from '@/lib/whop-single-affiliate-server'
export const metadata={title:'Mi catálogo · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function MiCatalogoPersonalPage(){
 const estado=await leerMiCatalogoPersonal()
 if(estado.estado==='sin_sesion')redirect('/login?next=%2Fafiliadas%2Fcatalogo-personal')
 const [m,nativos,codigo]=await Promise.all([leerMiMuestra(),leerMisEnlacesNativos(),leerMiCodigoWhop()])
 const enlaceUnico=codigo.enabled&&codigo.eligible
 const enlacesAnteriores=nativos.links.some(l=>l.state!=='retirada')
 const nativosVisibles=enlaceUnico?enlacesAnteriores:nativos.enabled&&nativos.eligible||enlacesAnteriores
 const anteriores=nativosVisibles&&<NativeLinksOwner initial={nativos.links} products={nativos.products} enabled={!enlaceUnico&&nativos.enabled} eligible={!enlaceUnico&&nativos.eligible} showcaseRevision={m.muestra?.revision??null}/>
 return <><MiCatalogoPersonal inicial={estado} enlacesHabilitados={enlaceUnico||nativos.enabled&&nativos.eligible}/>{m.muestra&&(m.elegible||m.muestra.publica)&&<div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada} enlacesHabilitados={codigo.enabled||nativos.enabled}/></div>}{(enlaceUnico||codigo.record&&codigo.record.state!=='retirada')&&<SingleCodeOwner initial={codigo.record} products={codigo.products} enabled={codigo.enabled} eligible={codigo.eligible} pilotAvailable={codigo.pilotAvailable} catalogoUrl={m.muestra?.publica?'/catalogo/'+m.muestra.alias:undefined}/>} {enlaceUnico&&enlacesAnteriores?<details open className="mx-auto min-w-0 max-w-3xl px-5 pb-8 sm:px-8"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#294A38]"><span aria-hidden="true">⌄</span> Enlaces anteriores</summary>{anteriores}</details>:anteriores}</>
}
