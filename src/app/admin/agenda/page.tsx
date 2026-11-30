import { redirect } from 'next/navigation'
import { autorizarAdmin } from '@/lib/admin-auth'
import AgendaAdmin from './AgendaAdmin'
import AgendaAdminLegacy from './AgendaAdminLegacy'
import { agendaV2Enabled } from '@/lib/agenda-store'

export default async function AgendaPage() {
  const auth = await autorizarAdmin()
  if (auth.error) redirect('/login')
  return agendaV2Enabled() ? <AgendaAdmin /> : <AgendaAdminLegacy />
}
