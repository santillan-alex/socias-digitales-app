'use client'
import { useId, useState } from 'react'
import { formatRankingPoints, netMinorFromDecimal, pointsForNetAmount, type RankingCurrency } from '@/lib/ranking-pilot'
import type { RankingPreviewProof } from '@/lib/ranking-pilot-server'

export default function RankingPilotPreview({ admin = false, proofs = [], incomplete = false }: { admin?: boolean; proofs?: readonly RankingPreviewProof[]; incomplete?: boolean }) {
  const titleId = useId(), amountId = useId(), rateId = useId(), currencyId = useId(), proofId = useId()
  const [proof, setProof] = useState('')
  const [currency, setCurrency] = useState<RankingCurrency>('USD')
  const [amount, setAmount] = useState('')
  const [rate, setRate] = useState('1')
  const netMinor = netMinorFromDecimal(amount)
  const rateHundredths = netMinorFromDecimal(rate)
  const validRate = rateHundredths !== null && rateHundredths <= 10000
  const canSimulate = admin || proofs.some(item => item.id === proof)
  const points = canSimulate && validRate && netMinor !== null ? pointsForNetAmount({version:'preview', pointsPerUsdHundredths: rateHundredths, arsPolicy:'not_scored'}, netMinor, currency) : null
  const field = 'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-3 py-2 text-base text-[#211C19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
  return <section aria-labelledby={titleId} className="mt-6 rounded-[22px] border border-[#E7DDD5] bg-[#FAF7F3] p-5 sm:p-7">
    <p className="text-xs font-medium text-[#294A38]">Vista previa privada</p>
    <h2 id={titleId} className="mt-2 text-xl font-semibold text-[#211C19]">Desafío de ventas</h2>
    <p className="mt-2 text-sm leading-6 text-[#746A64]">Piloto en preparación. Los puntos se calcularían sobre el ingreso neto verificado por Flor, no sobre el precio del producto. Esta simulación no guarda resultados, concede puntos ni publica posiciones.</p>
    {!admin && incomplete ? <p role="alert" className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm leading-6 text-[#B01B30]">No pudimos comprobar el historial completo. Volvé a intentar antes de simular.</p> : !admin && !proofs.length ? <p className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm leading-6 text-[#746A64]">No hay comprobantes aprobados vinculables para esta vista previa. Tus resultados anteriores siguen igual.</p> : <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
      {!admin && <div className="sm:col-span-2"><label htmlFor={proofId} className="text-sm font-medium">Comprobante propio aprobado</label><select id={proofId} className={field} value={proof} onChange={e=>setProof(e.target.value)}><option value="">Elegí un comprobante</option>{proofs.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select><p className="mt-2 text-xs leading-5 text-[#746A64]">Vincularlo a la simulación no convierte una comisión histórica en una venta nueva.</p></div>}
      <div><label htmlFor={amountId} className="text-sm font-medium">Importe neto de ejemplo</label><input id={amountId} className={field} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} maxLength={13} placeholder="0,00" aria-describedby={`${amountId}-help`} /><p id={`${amountId}-help`} className="mt-2 text-xs leading-5 text-[#746A64]">Hasta dos decimales. No cargues datos de compradoras.</p></div>
      <div><label htmlFor={currencyId} className="text-sm font-medium">Moneda</label><select id={currencyId} className={field} value={currency} onChange={e=>setCurrency(e.target.value as RankingCurrency)}><option value="USD">USD</option><option value="ARS">ARS</option></select></div>
      {admin ? <div className="sm:col-span-2"><label htmlFor={rateId} className="text-sm font-medium">Puntos por USD neto (simulación)</label><input id={rateId} className={field} inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)} maxLength={7} aria-describedby={`${rateId}-help`} /><p id={`${rateId}-help`} className="mt-2 text-xs leading-5 text-[#746A64]">Valor de prueba: 1 punto por USD. No modifica reglas ni saldos.</p>{!validRate && <p role="alert" className="mt-2 text-sm text-[#B01B30]">Elegí entre 0,01 y 100 puntos por USD.</p>}</div> : <p className="text-sm leading-6 text-[#746A64] sm:col-span-2">Propuesta a validar: 1 punto por USD neto aprobado.</p>}
      <div className="min-w-0 rounded-[20px] bg-[#294A38] p-5 text-white sm:col-span-2" aria-live="polite"><p className="text-sm">Puntos estimados</p><p className="mt-1 break-words font-impact text-3xl font-semibold tabular-nums">{points === null ? '—' : formatRankingPoints(points)}</p><p className="mt-2 text-sm leading-6">{currency === 'ARS' ? 'Conversión ARS pendiente de una regla aprobada. No se asignan puntos.' : !canSimulate ? 'Elegí un comprobante para simular.' : amount && netMinor === null ? 'Revisá el importe.' : 'No suma puntos reales ni modifica el histórico.'}</p></div>
    </div>}
  </section>
}
