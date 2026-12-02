import 'server-only'
import { esCuentaPrueba } from './test-accounts'

// This exception permits commercial QA only. It never changes test-account
// classification, ranking exclusions or the member's ordinary access grants.
export function permitePilotoComercialPrueba(
  id: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return typeof id === 'string'
    && esCuentaPrueba(id)
    && env.SOCIAS_WHOP_TEST_ACCOUNT_ENABLED === 'true'
    && env.SOCIAS_WHOP_TEST_ACCOUNT_ID === id
}
