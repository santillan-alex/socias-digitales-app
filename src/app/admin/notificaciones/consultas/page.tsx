import {redirect} from 'next/navigation'
import {autorizarAdmin} from '@/lib/admin-auth'
import {soporteRetoVisible} from '@/lib/reto-soporte-ui'
import BandejaComunicacionNav from '@/components/soporte/BandejaComunicacionNav'
import ConsultasAdmin from './ConsultasAdmin'

export const dynamic='force-dynamic'
export const metadata={title:'Consultas privadas · Panel de Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function ConsultasPrivadasPage(){
 const auth=await autorizarAdmin()
 if(auth.error){if(auth.error.status===401)redirect('/login?next=%2Fadmin%2Fnotificaciones%2Fconsultas');redirect('/inicio')}
 if(auth.user.is_anonymous||!auth.user.email_confirmed_at||!auth.user.id)redirect('/login')
 const perfil=await auth.supabase.from('perfiles').select('id,estado,rol').eq('id',auth.user.id).maybeSingle()
 if(perfil.error||perfil.data?.id!==auth.user.id||perfil.data.rol!=='admin'||perfil.data.estado!=='activa')return <main className="mx-auto max-w-3xl px-5 py-10"><h1 className="text-3xl">Consultas privadas</h1><p role="alert" className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm text-[#7C1D2A]">No pudimos comprobar tu acceso.</p></main>
 return <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-7 sm:px-8 sm:py-10">
  <header><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#294A38]">Comunicación</p><h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">Consultas privadas</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#655B56]">Atendé directamente las consultas de las alumnas del Reto desde esta bandeja, sin mensajes fuera de la plataforma.</p></header>
  <BandejaComunicacionNav actual="consultas"/>
  {soporteRetoVisible()?<ConsultasAdmin/>:<p role="status" className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm text-[#655B56]">El espacio de consultas todavía no está disponible.</p>}
 </main>
}
