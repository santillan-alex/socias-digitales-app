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
 const initialVerified=Boolean(entradaReto.estado==='aprobada'&&afiliacion.estado==='verificada'&&whopConnected&&codigo.record?.state==='revisada'&&codigo.record.binding?.userId===identidad?.userId&&m.muestra?.publica&&codigo.record.showcaseRevision===m.muestra.revision)
 const retoEstado=experienciaNueva&&(automatic||!(estado.estado==='lista'&&estado.elegible))&&(entradaReto.estado==='aprobada'||entradaReto.estado==='pendiente'||entradaReto.estado==='revocada')?entradaReto.estado:undefined
 const enlaceUnico=codigo.enabled&&codigo.eligible
 const soloEnlaceUnico=automatic||enlaceUnico
 const enlacesAnteriores=nativos.links.some(l=>l.state!=='retirada')
 const nativosVisibles=soloEnlaceUnico?enlacesAnteriores:nativos.enabled&&nativos.eligible||enlacesAnteriores
 const anteriores=nativosVisibles&&<NativeLinksOwner initial={nativos.links} products={nativos.products} enabled={!soloEnlaceUnico&&nativos.enabled} eligible={!soloEnlaceUnico&&nativos.eligible} showcaseRevision={m.muestra?.revision??null}/>
 const creacionAutomatica=automatic&&estado.estado==='lista'&&estado.elegible&&!estado.alias&&m.muestra===null&&m.elegible&&m.habilitada
 const muestra=(creacionAutomatica||m.muestra&&(m.elegible||m.muestra.publica))&&<div id="visibilidad-catalogo" className="mx-auto max-w-3xl scroll-mt-24 px-5 pb-8 sm:px-8"><MuestraPersonal key={m.muestra?m.muestra.alias+':'+m.muestra.revision:'catalogo-automatico'} inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada} enlacesHabilitados={codigo.enabled||nativos.enabled} automatic={automatic} catalogoHabilitado={!automatic||initialVerified}/></div>
 // The Reto presents one step at a time. Existing connections stay accessible
 // for withdrawal even if a prerequisite is later removed.
 // Both reads are separate snapshots. Only present consent or Whop activation
 // when the alias and showcase agree; a missing or mismatched read can occur
 // during creation/revocation and must lead to a safe refresh, never a blank page.
 const muestraCoherente=estado.estado==='lista'&&Boolean(estado.alias&&m.muestra&&estado.alias.alias===m.muestra.alias)
 const puedeAutorizar=automatic&&estado.estado==='lista'&&estado.elegible&&m.elegible&&m.habilitada&&!m.muestra?.publica&&(creacionAutomatica||muestraCoherente)
 const ready=estado.estado==='lista'&&estado.elegible&&m.elegible&&m.habilitada&&Boolean(m.muestra?.publica)&&muestraCoherente&&enlaceUnico
 const hasConnection=Boolean(codigo.record&&codigo.record.state!=='retirada')
 const showConnection=automatic?(ready||hasConnection):(enlaceUnico||hasConnection)
 const vinculo=showConnection?<div id="conexion-whop" className="scroll-mt-24"><SingleCodeOwner key={[codigo.record?.ownerId,codigo.record?.revision,codigo.record?.state,m.muestra?.revision,initialVerified,whopConnected,merchant.requested,merchant.available].join(':')} initial={codigo.record} products={codigo.products} enabled={codigo.enabled} eligible={codigo.eligible&&(!automatic||ready)} pilotAvailable={codigo.pilotAvailable} catalogoUrl={m.muestra?.publica?'/catalogo/'+m.muestra.alias:undefined} automatic={automatic} whopAvailable={whopAvailable} whopConnected={whopConnected} initialVerified={initialVerified} merchantAvailable={merchant.available} merchantRequested={merchant.requested} showcaseRevision={m.muestra?.revision}/></div>:null
 const faltaAcceso=automatic&&!ready&&!puedeAutorizar&&<section id="estado-conexion-whop" aria-label="Estado de vinculación" className="mx-auto max-w-3xl scroll-mt-24 px-5 pb-8 sm:px-8"><div role="status" className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm leading-6 text-[#655B56]">{whopConnected?'Tu cuenta de Whop está conectada, pero el próximo paso de tu catálogo no está disponible en este momento. Actualizá para comprobar tu autorización y afiliación.':'La vinculación de tu catálogo no está disponible en este momento. Volvé a cargar la página para comprobar tu acceso.'}<br/><a href="/afiliadas/catalogo-personal" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-2 text-sm font-semibold text-white">Actualizar estado</a></div></section>
 return <div className="min-w-0"><MiCatalogoPersonal key={estado.estado+':'+(estado.estado==='lista'?[estado.alias?.alias,estado.alias?.revision,estado.elegible].join(':'):'')} inicial={estado} enlacesHabilitados={enlaceUnico||nativos.enabled&&nativos.eligible} automatic={automatic} retoEstado={retoEstado}/>{automatic?<>{puedeAutorizar&&muestra}{ready?vinculo:<>{faltaAcceso}{hasConnection&&<details className="mx-auto min-w-0 max-w-3xl pb-8"><summary className="min-h-11 cursor-pointer px-5 py-3 sm:px-8 text-sm font-semibold text-[#294A38]">Gestionar conexión anterior</summary>{vinculo}</details>}</>}{m.muestra?.publica&&muestra&&<details className="mx-auto min-w-0 max-w-3xl pb-8"><summary className="min-h-11 cursor-pointer px-5 py-3 sm:px-8 text-sm font-semibold text-[#294A38]">Visibilidad de mi catálogo</summary>{muestra}</details>}</>:<>{muestra}{vinculo}</>} {soloEnlaceUnico&&enlacesAnteriores?<details open={!automatic} className="mx-auto min-w-0 max-w-3xl pb-8"><summary className="flex min-h-11 cursor-pointer items-center gap-2 px-5 py-3 sm:px-8 text-sm font-semibold text-[#294A38]"><span aria-hidden="true">⌄</span> Enlaces anteriores</summary>{anteriores}</details>:anteriores}</div>
}
