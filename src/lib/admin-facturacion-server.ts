import 'server-only'
import { createAdminClient, isAdminSupabaseConfigured } from './supabase/admin'
import { comprobarLecturaFinancieraWhopReto, negocioRetoHabilitado } from './reto-business-server'
import { FACTURACION_SOCIAS_DESCONOCIDA, totalizarFacturacionReto, type FacturacionTotalSocias } from './admin-facturacion'

/** Read only the existing authoritative gross-sales projection; no payment,
 * commission, legacy declarations, raw receipt or customer data is exposed.
 * AdminPage checks verified active administrative identity before this read.
 */
export async function leerFacturacionSociasVerificada(adminVerificada: boolean): Promise<FacturacionTotalSocias> {
  if (!adminVerificada || !negocioRetoHabilitado() || !isAdminSupabaseConfigured()) return FACTURACION_SOCIAS_DESCONOCIDA
  try {
    const db = createAdminClient()
    if (!await comprobarLecturaFinancieraWhopReto(db)) return FACTURACION_SOCIAS_DESCONOCIDA
    // RPC returns one row per eligible real Reto owner. A complete empty
    // result is known zero; a bounded or failed read is never zero.
    const r = await db.rpc('reto_business_totals', {}, { count: 'exact' }).limit(1000)
    if (r.error) return FACTURACION_SOCIAS_DESCONOCIDA
    return totalizarFacturacionReto(r.data, r.count)
  } catch { return FACTURACION_SOCIAS_DESCONOCIDA }
}
