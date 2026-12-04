import {redirect} from 'next/navigation'
import {leerEnlacesNativosAdmin} from '@/lib/whop-personal-native-links-server'
import NativeLinksReview from './NativeLinksReview'
export const dynamic='force-dynamic'
export const metadata={title:'Enlaces personales · Panel de Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function NativeLinksPage(){
 const r=await leerEnlacesNativosAdmin()
 if(r.status===401)redirect('/login')
 return <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8"><h1 className="font-serif text-4xl">Enlaces personales</h1><p className="mt-3 text-sm leading-6">Aprobá únicamente enlaces de Whop que hayas corroborado que pertenecen a la alumna y al producto exacto. La publicación autoriza compartir el enlace aportado, no confirma la atribución de comisiones.</p>{r.status===200?<NativeLinksReview initial={r.links??[]} limited={r.limited===true}/>:<p role="status" className="mt-5 text-sm">Revisión no disponible.</p>}</main>
}
