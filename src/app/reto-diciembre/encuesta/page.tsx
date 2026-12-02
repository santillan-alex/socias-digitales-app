import {redirect} from 'next/navigation'
import Link from 'next/link'
import {encuestaRetoHabilitada,leerMiEncuestaReto} from '@/lib/reto-encuesta-server'
import EncuestaRetoForm from './EncuestaRetoForm'
export const dynamic='force-dynamic'
export const metadata={title:'Tu bienvenida al Reto',robots:{index:false,follow:false}}
export default async function EncuestaRetoPage({searchParams}:{searchParams?:Promise<{editar?:string|string[]}>}){
 if(!encuestaRetoHabilitada())redirect('/bienvenida?despues=reto-diciembre')
 const r=await leerMiEncuestaReto(),editar=(await searchParams)?.editar==='1'
 if(r.status===404)redirect('/bienvenida?despues=reto-diciembre')
 if(r.status===401)redirect('/login?next=%2Fregistro%2Freto-diciembre')
 if(r.status!==200||!r.version||!r.userId)return <main className="min-h-dvh bg-[#F4EFEA] px-5 py-10 text-[#211C19]"><div className="mx-auto max-w-xl rounded-3xl border border-[#E7DDD5] bg-[#FFFDFA] p-7"><h1 className="font-serif text-3xl">Tu bienvenida al Reto.</h1><p role="alert" className="mt-4 text-sm leading-6">{r.status===403?'Ingresá con tu cuenta activa y confirmá tu email para continuar.':'No pudimos cargar tu encuesta. Actualizá para volver a intentar.'}</p><Link href="/reto-diciembre/encuesta" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm text-white">Volver a intentar</Link></div></main>
 if(r.respuesta?.completadoAt&&!editar)redirect('/registro/reto-diciembre')
 return <EncuestaRetoForm version={r.version} inicial={r.respuesta??null} userId={r.userId} nombreInicial={r.nombreInicial??''} editar={editar}/>
}
