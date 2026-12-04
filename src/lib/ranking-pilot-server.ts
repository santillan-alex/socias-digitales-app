import 'server-only'
import { rankingPilotAllowed } from './ranking-pilot'
import { capturaPertenece, claveCaptura, UUID_RESULTADO } from './results'

export type RankingPreviewProof = Readonly<{ id: string; label: string }>
const shortMonth: Readonly<Record<string, string>> = {
  enero: 'Ene.', febrero: 'Feb.', marzo: 'Mar.', abril: 'Abr.', mayo: 'May.', junio: 'Jun.',
  julio: 'Jul.', agosto: 'Ago.', septiembre: 'Sep.', octubre: 'Oct.', noviembre: 'Nov.', diciembre: 'Dic.',
}
function proofLabel(mes: string | null | undefined, number: number) {
  const period = mes?.trim().toLowerCase().match(/^([a-z]+) ((?:19|20)\d{2})$/)
  const month = period && Object.hasOwn(shortMonth, period[1]) ? shortMonth[period[1]] : null
  return `${month && period ? `${month} ${period[2]}` : 'Sin mes'} · N.º ${number}`
}
export function rankingPreviewEnabled(userId: string, admin: boolean) {
  // No NEXT_PUBLIC flags: the current session and existing Results gate are
  // checked by the caller before this server-only opt-in is evaluated.
  return rankingPilotAllowed(process.env.SOCIAS_RANKING_PREVIEW_ENABLED, process.env.SOCIAS_RANKING_PREVIEW_USERS, userId, admin)
}
export function rankingPreviewProofs(rows: ReadonlyArray<{ id: string; alumna_id?: string; archivo_url?: string|null; estado: string; mes?: string|null }>, userId: string, storageOrigin: string | undefined): RankingPreviewProof[] {
  if (!storageOrigin || !UUID_RESULTADO.test(userId)) return []
  return rows.flatMap((row, index) => {
    if (row.alumna_id !== userId || row.estado !== 'aprobado' || !row.archivo_url || !UUID_RESULTADO.test(row.id)) return []
    const key = claveCaptura(row.archivo_url, storageOrigin)
    if (!key || !capturaPertenece(key, userId, row.id)) return []
    // This is linkage of an approved Resultados record, not a fresh proof of
    // net sale or entitlement to points. Never serialize the capture key/URL.
    return [{ id: row.id, label: proofLabel(row.mes, index + 1) }]
  })
}
