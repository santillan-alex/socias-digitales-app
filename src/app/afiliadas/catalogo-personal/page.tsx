import { redirect } from 'next/navigation'
import MuestraPersonal from './MuestraPersonal'
import { leerMiCatalogoPersonal, leerMiMuestra } from '@/lib/catalogo-personal-server'
import MiCatalogoPersonal from './MiCatalogoPersonal'
import NativeLinksOwner from './NativeLinksOwner'
import {leerMisEnlacesNativos} from '@/lib/whop-personal-native-links-server'
import SingleCodeOwner from './SingleCodeOwner'
import {leerMiCodigoWhop} from '@/lib/whop-single-affiliate-server'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'
import {leerMiIdentidadWhopVerificada,whopOAuthDisponibleParaMi} from '@/lib/whop-oauth-server'
import {retoExperienciaNuevaPara} from '@/lib/reto-experience'
import {leerMiAfiliacionReto,soyInscriptaRetoDiciembreValida} from '@/lib/reto-affiliate-gate-server'
import {leerMiSolicitudAfiliacionWhopReto} from '@/lib/whop-reto-merchant-admin-server'
export const metadata={title:'Mi catálogo · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function MiCatalogoPersonalPage(){
 const estado=await leerMiCatalogoPersonal()
 if(estado.estado==='sin_sesion')redirect('/login?next=%2Fafiliadas%2Fcatalogo-personal')
 const [m,nativos,codigo,entradaReto]=await Promise.all([leerMiMuestra(),leerMisEnlacesNativos(),leerMiCodigoWhop(),estadoRetoDiciembre()])
 const experienciaNueva=Boolean(entradaReto.usuariaId&&retoExperienciaNuevaPara(entradaReto.usuariaId))
 const automatic=experienciaNueva&&(entradaReto.estado==='aprobada'||entradaReto.estado==='pendiente')&&Boolean(entradaReto.usuariaId)&&await soyInscriptaRetoDiciembreValida(entradaReto.usuariaId!)
 const [identidad,whopAvailable,afiliacion]=automatic?await Promise.all([leerMiIdentidadWhopVerificada(),whopOAuthDisponibleParaMi(),leerMiAfiliacionReto()]):[null,false,{estado:'sin_acceso'}] as const
 const whopConnected=Boolean(identidad&&identidad.ownerId===entradaReto.usuariaId)
 const merchant=automatic&&whopConnected?await leerMiSolicitudAfiliacionWhopReto():{requested:false,available:false}
 const initialVerified=Boolean(entradaReto.estado==='aprobada'&&afiliacion.estado==='verificada'&&whopConnected&&codigo.record?.state==='revisada'&&codigo.record.binding?.userId===identidad?.userId)
 const retoEstado=experienciaNueva&&(automatic||!(estado.estado==='lista'&&estado.elegible))&&(entradaReto.estado==='aprobada'||entradaReto.estado==='pendiente'||entradaReto.estado==='revocada')?entradaReto.estado:undefined
 const enlaceUnico=codigo.enabled&&codigo.eligible
 const soloEnlaceUnico=automatic||enlaceUnico
 const enlacesAnteriores=nativos.links.some(l=>l.state!=='retirada')
 const nativosVisibles=soloEnlaceUnico?enlacesAnteriores:nativos.enabled&&nativos.eligible||enlacesAnteriores
 const anteriores=nativosVisibles&&<NativeLinksOwner initial={nativos.links} products={nativos.products} enabled={!soloEnlaceUnico&&nativos.enabled} eligible={!soloEnlaceUnico&&nativos.eligible} showcaseRevision={m.muestra?.revision??null}/>
 const muestra=m.muestra&&(m.elegible||m.muestra.publica)&&<div id="visibilidad-catalogo" className="mx-auto max-w-3xl scroll-mt-6 px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada} enlacesHabilitados={codigo.enabled||nativos.enabled} automatic={automatic} catalogoHabilitado={!automatic||initialVerified}/></div>
 const vinculo=(enlaceUnico||codigo.record&&codigo.record.state!=='retirada')?<div id="conexion-whop" className="scroll-mt-6"><SingleCodeOwner initial={codigo.record} products={codigo.products} enabled={codigo.enabled} eligible={codigo.eligible} pilotAvailable={codigo.pilotAvailable} catalogoUrl={m.muestra?.publica?'/catalogo/'+m.muestra.alias:undefined} automatic={automatic} whopAvailable={whopAvailable} whopConnected={whopConnected} initialVerified={initialVerified} merchantAvailable={merchant.available} merchantRequested={merchant.requested}/></div>:automatic?<section id="conexion-whop" aria-label="Conectar mi enlace" className="mx-auto max-w-3xl scroll-mt-6 px-5 pb-8 sm:px-8"><div role="status" className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm leading-6 text-[#655B56]">{estado.estado==='lista'&&!estado.alias?<><p>Primero elegí el nombre de tu catálogo.</p><a href="#alias-catalogo" className="inline-flex min-h-11 items-center font-semibold text-[#294A38] underline">Elegir nombre</a></>:m.muestra&&!m.muestra.publica?<><p>Autorizá la visibilidad de tu catálogo para conectar tu enlace.</p><a href="#visibilidad-catalogo" className="inline-flex min-h-11 items-center font-semibold text-[#294A38] underline">Revisar visibilidad</a></>:<p>La vinculación de tu catálogo no está disponible en este momento. Volvé a comprobar tu acceso.</p>}</div></section>:null
 return <><MiCatalogoPersonal inicial={estado} enlacesHabilitados={enlaceUnico||nativos.enabled&&nativos.eligible} automatic={automatic} retoEstado={retoEstado}/>{automatic?<>{vinculo}{m.muestra?.publica?<details className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-[#294A38]">Visibilidad de mi catálogo</summary>{muestra}</details>:muestra}</>:<>{muestra}{vinculo}</>} {soloEnlaceUnico&&enlacesAnteriores?<details open className="mx-auto min-w-0 max-w-3xl px-5 pb-8 sm:px-8"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#294A38]"><span aria-hidden="true">⌄</span> Enlaces anteriores</summary>{anteriores}</details>:anteriores}</>
}
