import 'server-only'
import { esCuentaPrueba } from './test-accounts'
import { propietarioPermitidoEnPiloto } from './reto-experience'

// This exception permits commercial QA only. It never changes test-account
// classification, ranking exclusions or the member's ordinary access grants.
export function permitePilotoComercialPrueba(
  id: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const legacy = env.SOCIAS_WHOP_TEST_ACCOUNT_ID
  const list = env.SOCIAS_WHOP_TEST_ACCOUNT_IDS
  return typeof id === 'string'
    && esCuentaPrueba(id)
    && env.SOCIAS_WHOP_TEST_ACCOUNT_ENABLED === 'true'
    && (legacy !== undefined || list !== undefined)
    && (legacy === undefined || esCuentaPrueba(legacy))
    && (list === undefined || list.split(',').every(esCuentaPrueba))
    && propietarioPermitidoEnPiloto(id, legacy, list)
}
