'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { HitoAgenda } from '@/lib/agenda'

const Contexto = createContext<{ hitos: readonly HitoAgenda[]; error: boolean } | null>(null)
export function AgendaProvider({ inicial, errorInicial, children }: { inicial: HitoAgenda[]; errorInicial: boolean; children: ReactNode }) {
  const [agenda, setAgenda] = useState({ fuente: inicial, errorFuente: errorInicial, hitos: inicial, error: errorInicial })
  // New server-rendered session/month snapshot supersedes previous client state.
  const vigente = agenda.fuente === inicial && agenda.errorFuente === errorInicial ? agenda : { hitos: inicial, error: errorInicial }
  useEffect(() => {
    const controller = new AbortController()
    let enCurso = false
    async function actualizar() {
      if (document.hidden || enCurso) return
      enCurso = true
      try {
        const r = await fetch('/api/agenda', { cache: 'no-store', signal: controller.signal }), data = await r.json()
        if (!r.ok || !Array.isArray(data.hitos)) throw new Error('Agenda no disponible')
        if (!controller.signal.aborted) setAgenda({ fuente: inicial, errorFuente: errorInicial, hitos: data.hitos, error: false })
      } catch { if (!controller.signal.aborted) setAgenda({ fuente: inicial, errorFuente: errorInicial, hitos: [], error: true }) }
      finally { enCurso = false }
    }
    const timer = window.setInterval(() => void actualizar(), 60_000)
    const alVolver = () => { void actualizar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', alVolver) }
  }, [inicial, errorInicial])
  return <Contexto.Provider value={vigente}>{children}</Contexto.Provider>
}
export const useAgenda = () => useContext(Contexto)
