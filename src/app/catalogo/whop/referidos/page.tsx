import {notFound} from 'next/navigation'
import {createAdminClient} from '@/lib/supabase/admin'
import {espejoWhopHabilitado} from '@/lib/whop-public-catalog-server'
import {WHOP_MIRROR_KEY} from '@/lib/whop-public-catalog'
import {externalPilotConfig,externalPilotProducts} from '@/lib/whop-external-embed-pilot'
import ExternalEmbedTrial from './ExternalEmbedTrial'
export const dynamic='force-dynamic'
export const metadata={title:'Prueba controlada de checkout · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function ExternalEmbedPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const config=externalPilotConfig(await searchParams)
 if(!config||!espejoWhopHabilitado())notFound()
 const r=await createAdminClient().from('whop_catalogo_public_snapshot').select('key,revision,observed_at,items').eq('key',WHOP_MIRROR_KEY).maybeSingle()
 const products=r.error?[]:externalPilotProducts(r.data,config)
 if(!products.length)notFound()
 return <main className="mx-auto min-h-screen max-w-xl px-5 py-8 text-[#211C19]"><h1 className="font-serif text-3xl">Prueba de compra en Whop</h1><p className="mt-3 text-sm leading-6">Prueba interna de envío y disponibilidad de MujerBlack. No completes el pago. La atribución automática de esta modalidad todavía no está comprobada.</p><ExternalEmbedTrial code={config.code} products={products}/></main>
}
