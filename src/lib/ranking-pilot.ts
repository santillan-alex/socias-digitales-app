/** Pilot ranking business rules only; no changes to legacy USD result totals. */
export type RankingCurrency = 'USD' | 'ARS'
export type RankingPolicy = Readonly<{
  version: string
  /** Hundredths of points for exactly one net USD. 100 means 1 point/USD. */
  pointsPerUsdHundredths: number
  /** No automatic exchange or ARS rate until a separate policy is approved. */
  arsPolicy: 'not_scored'
}>
export type RankingEvidence = Readonly<{
  id: string
  ownerId: string
  netMinor: number
  currency: RankingCurrency
  /** This status belongs to the new ranking review, never legacy state alone. */
  status: 'pending' | 'approved' | 'rejected' | 'reversed'
}>
export type RankingLedgerEntry = Readonly<{
  evidenceId: string
  ownerId: string
  policyVersion: string
  deltaHundredths: number
  type: 'approval' | 'reversal'
  reviewId: string
}>
const MAX_MINOR = 100_000_000_000
export function validRankingPolicy(p: RankingPolicy) {
  return Boolean(p.version.trim() && p.arsPolicy === 'not_scored' && Number.isSafeInteger(p.pointsPerUsdHundredths) && p.pointsPerUsdHundredths >= 1 && p.pointsPerUsdHundredths <= 10_000)
}
export function netMinorFromDecimal(value: string): number | null {
  if (!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(value.trim())) return null
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.')
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(minor) && minor > 0 && minor <= MAX_MINOR ? minor : null
}
export function pointsForNetAmount(policy: RankingPolicy, netMinor: number, currency: RankingCurrency): number | null {
  if (!validRankingPolicy(policy) || !Number.isSafeInteger(netMinor) || netMinor <= 0 || netMinor > MAX_MINOR || currency !== 'USD') return null
  // Fixed-point arithmetic. Round down at hundredths of a point when a custom
  // rate has fractions; neither floating FX nor legacy USD totals are used.
  return Math.floor((netMinor * policy.pointsPerUsdHundredths) / 100)
}
export function addApproval(ledger: readonly RankingLedgerEntry[], evidence: RankingEvidence, policy: RankingPolicy, reviewId: string): RankingLedgerEntry[] | null {
  if (evidence.status !== 'approved' || !reviewId) return null
  const points = pointsForNetAmount(policy, evidence.netMinor, evidence.currency)
  if (points === null) return null
  const existingReview = ledger.find(row => row.reviewId === reviewId)
  if (existingReview) return existingReview.evidenceId === evidence.id && existingReview.ownerId === evidence.ownerId && existingReview.type === 'approval' && existingReview.policyVersion === policy.version && existingReview.deltaHundredths === points ? [...ledger] : null
  if (ledger.some(row => row.evidenceId === evidence.id)) return null
  return [...ledger, { evidenceId: evidence.id, ownerId: evidence.ownerId, policyVersion: policy.version, deltaHundredths: points, type: 'approval', reviewId }]
}
export function addReversal(ledger: readonly RankingLedgerEntry[], evidence: RankingEvidence, reviewId: string): RankingLedgerEntry[] | null {
  if (evidence.status !== 'reversed' || !reviewId) return null
  const previous = ledger.find(row => row.reviewId === reviewId)
  if (previous) return previous.evidenceId === evidence.id && previous.ownerId === evidence.ownerId && previous.type === 'reversal' ? [...ledger] : null
  const approval = ledger.find(row => row.evidenceId === evidence.id && row.ownerId === evidence.ownerId && row.type === 'approval')
  if (!approval || ledger.some(row => row.evidenceId === evidence.id && row.type === 'reversal')) return null
  return [...ledger, { ...approval, deltaHundredths: -approval.deltaHundredths, type: 'reversal', reviewId }]
}
export function rankingPoints(ledger: readonly RankingLedgerEntry[], ownerId: string) {
  const sum = ledger.filter(row => row.ownerId === ownerId).reduce((total, row) => total + row.deltaHundredths, 0)
  return Number.isSafeInteger(sum) && sum >= 0 ? sum : null
}
export function formatRankingPoints(hundredths: number) {
  return new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(hundredths / 100)
}
export function rankingPilotAllowed(enabled: string | undefined, allowed: string | undefined, userId: string, isAdmin: boolean) {
  if (enabled !== 'true') return false
  // Individually opted-in controlled cohort. An empty list does not grant any
  // access. Existing Resultados authorization still applies independently.
  return isAdmin || Boolean(userId && allowed?.split(',').map(id => id.trim()).includes(userId))
}
