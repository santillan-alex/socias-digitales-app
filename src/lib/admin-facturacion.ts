import { UUID_RESULTADO } from './results'
import { esCuentaPrueba } from './test-accounts'

export type FacturacionTotalSocias =
  | { estado: 'lista'; ars: string; usd: string }
  | { estado: 'sin_comprobar' }

export const FACTURACION_SOCIAS_DESCONOCIDA: FacturacionTotalSocias = { estado: 'sin_comprobar' }

const montoMenor = (value: unknown): bigint | null =>
  typeof value === 'string' && /^(0|[1-9]\d{0,39})$/.test(value) ? BigInt(value) : null

function formatearCentavos(value: bigint): string {
  const entero = value / BigInt(100), centavos = value % BigInt(100)
  return entero.toLocaleString('es-AR') + (centavos === BigInt(0) ? '' : ',' + String(centavos).padStart(2, '0'))
}

/**
 * The canonical ledger projection supplies net verified gross sales, in minor
 * units, after approved reversals and provider holds. Fail closed on truncated
 * reads, duplicate identities or unexpected QA rows. Commission is not gross
 * and the points conversion rate is not a financial exchange rate.
 */
export function totalizarFacturacionReto(data: unknown, count: unknown): FacturacionTotalSocias {
  if (!Array.isArray(data) || !Number.isSafeInteger(count) || count !== data.length) return FACTURACION_SOCIAS_DESCONOCIDA
  const vistos = new Set<string>()
  let ars = BigInt(0), usd = BigInt(0)
  for (const row of data) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.owner_id !== 'string' ||
        !UUID_RESULTADO.test(row.owner_id) || esCuentaPrueba(row.owner_id) || vistos.has(row.owner_id)) return FACTURACION_SOCIAS_DESCONOCIDA
    const a = montoMenor(row.gross_ars_minor), u = montoMenor(row.gross_usd_minor)
    if (a === null || u === null) return FACTURACION_SOCIAS_DESCONOCIDA
    vistos.add(row.owner_id)
    ars += a
    usd += u
  }
  return { estado: 'lista', ars: formatearCentavos(ars), usd: formatearCentavos(usd) }
}
