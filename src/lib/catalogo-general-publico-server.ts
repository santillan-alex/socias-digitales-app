import 'server-only'
import { leerCatalogoRetoPublico } from '@/lib/reto-catalogo-server'
import { leerEspejoWhopPublico } from '@/lib/whop-public-catalog-server'
import { esCatalogoPublicoReto, type CatalogoPublicoReto } from '@/lib/reto-catalogo'
import { esMirrorPublico, type MirrorPublic } from '@/lib/whop-public-catalog'

const manualError:CatalogoPublicoReto={estado:'error',mensaje:'No pudimos cargar los productos. Volvé a intentar.'}
const mirrorError:MirrorPublic={estado:'error',productos:[],consultadoEn:null}

/** Same published-only DTOs for unauthenticated SSR and browser refresh.
 * No owner, alias, affiliate reference, private inventory or administrative
 * projection is read or returned; the personal checkout is a separate route. */
export async function leerCatalogoGeneralPublico():Promise<{catalogo:CatalogoPublicoReto;espejo:MirrorPublic}>{
 const [manual,mirror]=await Promise.allSettled([leerCatalogoRetoPublico(),leerEspejoWhopPublico()])
 const catalogo=manual.status==='fulfilled'&&esCatalogoPublicoReto(manual.value)&&manual.value.estado==='lista'
  ? {estado:'lista' as const,productos:manual.value.productos}:manualError
 const espejo=mirror.status==='fulfilled'&&esMirrorPublico(mirror.value)?mirror.value:mirrorError
 return {catalogo,espejo}
}
