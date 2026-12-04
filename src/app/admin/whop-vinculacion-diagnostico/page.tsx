import {redirect} from 'next/navigation'
import {autorizarDiagnosticoPiloto,codigoDiagnosticoPiloto} from '@/lib/whop-affiliate-pilot-diagnostic-server'
import Diagnostico from './Diagnostico'
import HostedPreflight from './HostedPreflight'
import {preflightHostedEnabled} from '@/lib/whop-hosted-checkout-preflight-server'
export const dynamic='force-dynamic'
export const metadata={title:'Diagnóstico privado de afiliación · Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page(){
 const auth=await autorizarDiagnosticoPiloto()
 if(auth.status===401)redirect('/login?next=%2Fadmin%2Fwhop-vinculacion-diagnostico')
 if(auth.status===403)redirect('/inicio')
 if(auth.status!==200)return <main className="mx-auto max-w-2xl p-5"><p role="alert">No se pudo comprobar el acceso.</p></main>
 return <main className="mx-auto max-w-2xl p-5 sm:p-8"><p className="text-xs font-medium text-[#294A38]">MujerBlack · Control privado</p><h1 className="mt-2 font-serif text-3xl">Verificar afiliación del piloto</h1><p className="mt-3 text-sm leading-6 text-[#746A64]">Consulta únicamente al proveedor sobre el vínculo del piloto configurado. No aprueba afiliaciones, no cambia datos ni genera compras.</p><Diagnostico habilitado={!!codigoDiagnosticoPiloto()}/><HostedPreflight habilitado={preflightHostedEnabled()}/></main>
}
