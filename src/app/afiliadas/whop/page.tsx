import { redirect } from 'next/navigation'
import {readMyAffiliateClaim} from '@/lib/whop-affiliate-claim-server'
import ClaimPanel from './ClaimPanel'
export const dynamic='force-dynamic'
export const metadata={title:'Mi afiliación en Whop · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function MiWhop(){
 const r=await readMyAffiliateClaim()
 if(r.status===401)redirect('/login?next=%2Fafiliadas%2Fwhop')
 if(r.status===403)redirect('/inicio')
 if(r.status!==200)return <main className="p-5"><p role="alert">No pudimos comprobar tu acceso.</p></main>
 return <ClaimPanel initial={r.claim??null} enabled={r.enabled} elegible={r.elegible}/>
}
