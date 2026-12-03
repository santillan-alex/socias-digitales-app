import { redirect } from 'next/navigation'
import { autorizarAdmin } from '@/lib/admin-auth'
import { retoDiciembreHabilitado } from '@/lib/reto-diciembre-server'
import { encuestaRetoHabilitada } from '@/lib/reto-encuesta-access'
import AdminProgramas from './AdminProgramas'

export const metadata = { title: 'Programas · Panel de Flor', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'
export default async function AdminProgramasPage() {
  const auth = await autorizarAdmin()
  if (auth.error) redirect(auth.error.status === 401 ? '/login?next=%2Fadmin%2Fprogramas' : '/perfil')
  if (auth.user.is_anonymous) redirect('/login')
  return <AdminProgramas retoHabilitado={retoDiciembreHabilitado()} encuestaRetoHabilitada={encuestaRetoHabilitada()} premiosRetoHabilitados={process.env.SOCIAS_RETO_BUSINESS_ENABLED === 'true' && process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY === 'true'} />
}
