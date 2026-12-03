import { redirect } from 'next/navigation'
import { autorizarAdmin } from '@/lib/admin-auth'
import { filtroSolicitud, paginaSolicitud } from '@/lib/admin-solicitudes'
import { leerSolicitudesUnificadas, leerPreparacionSolicitudes } from '@/lib/admin-solicitudes-server'
import BandejaSolicitudes from './BandejaSolicitudes'

export const metadata = { title: 'Solicitudes · Panel de Flor', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'
export default async function SolicitudesPage({ searchParams }: { searchParams: Promise<{ tipo?: string | string[]; pagina?: string | string[] }> }) {
  const auth = await autorizarAdmin()
  if (auth.error) redirect(auth.error.status === 401 ? '/login?next=%2Fadmin%2Fsolicitudes' : '/perfil')
  if (auth.user.is_anonymous) redirect('/login')
  const params = await searchParams
  const filtro = filtroSolicitud(params.tipo)
  const pagina = filtro === 'todas' ? 1 : paginaSolicitud(params.pagina)
  const grupos = await leerPreparacionSolicitudes(auth, await leerSolicitudesUnificadas(auth, filtro, pagina))
  if(filtro==='reto-diciembre'&&grupos['reto-diciembre'].estado==='inscripcion_libre')redirect('/admin/reto-diciembre#inscripciones')
  return <BandejaSolicitudes grupos={grupos} filtro={filtro} pagina={pagina}/>
}
