import {redirect} from 'next/navigation'
import {readAffiliateClaimsAdmin} from '@/lib/whop-affiliate-claim-server'
import ClaimReview from './ClaimReview'
export const dynamic='force-dynamic'
export const metadata={title:'Afiliaciones Whop · Panel de Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function WhopAffiliateReview(){
 const r=await readAffiliateClaimsAdmin()
 if(r.status===401)redirect('/login?next=%2Fadmin%2Fwhop-afiliaciones')
 return <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8"><h1 className="font-serif text-4xl">Afiliaciones Whop</h1><p className="mt-3 max-w-2xl text-sm leading-6">Las solicitudes contienen códigos declarados por las alumnas, no identidades verificadas por Whop. Comprobá la aprobación del portal de MujerBlack, pero no la tomes como prueba de que ese código corresponde a la usuaria. Revisar una solicitud no permite publicar enlaces ni liquidar comisiones.</p>{r.status===200?<ClaimReview initial={r.claims??[]} limited={r.limited??false}/>:<p role="status" className="mt-6 text-sm">Las solicitudes no están disponibles.</p>}</main>
}
