import { redirect } from 'next/navigation'
import { autorizarAdmin } from '@/lib/admin-auth'
import AgendaAdmin from './AgendaAdmin'
import AgendaAdminLegacy from './AgendaAdminLegacy'
import { agendaV2Enabled,agendaCutoverEnabled } from '@/lib/agenda-store'
import {agendaAfiliadasHabilitada} from '@/lib/module-access-settings-server'

export default async function AgendaPage() {
  const auth = await autorizarAdmin()
  if (auth.error) redirect('/login')
  return agendaV2Enabled() ? <AgendaAdmin afiliadasDisponible={agendaAfiliadasHabilitada()} corteDisponible={agendaCutoverEnabled()} /> : <AgendaAdminLegacy />
}
