'use client'

import { useState } from 'react'
import { RUTA_FARMASI, RUTA_REGISTRO_RETO_DICIEMBRE } from '@/lib/farmasi-registration'

const origin = 'https://app.sociasdigitales.com'
const programas = [
  { id: 'socias', nombre: 'Socias Digitales', descripcion: 'Formación completa, seguimiento y estado de las socias.', registro: '/registro/socias', principal: { href: '/admin/socias', label: 'Seguimiento de socias' }, acciones: [{ href: '/admin/alumnas', label: 'Fichas y accesos' }, { href: '/admin/classroom', label: 'Clases y contenidos' }, { href: '/admin/lanzamiento', label: 'Progreso de alumnas' }] },
  { id: 'desafio', nombre: 'Desafío Socias', descripcion: 'Inscripciones, permisos y formación del desafío.', registro: '/registro/desafio', principal: { href: '/admin/desafio', label: 'Gestionar participantes' }, acciones: [{ href: '/admin/solicitudes?tipo=desafio', label: 'Solicitudes pendientes' }, { href: '/admin/classroom', label: 'Clases y contenidos' }, { href: '/admin/invitar', label: 'Invitaciones por email' }] },
  { id: 'farmasi', nombre: 'Farmasi', descripcion: 'Solicitudes de acceso y formación Farmasi.', registro: RUTA_FARMASI, principal: { href: '/admin/solicitudes?tipo=farmasi', label: 'Revisar solicitudes Farmasi' }, acciones: [{ href: '/admin/alumnas', label: 'Alumnas y sus accesos' }, { href: '/admin/classroom', label: 'Clases Farmasi' }, { href: '/admin/invitar', label: 'Inscripciones e invitaciones' }] },
  { id: 'reto', nombre: 'Reto Diciembre', descripcion: 'Inscripciones, bienvenida, afiliación Whop y ventas del reto.', registro: RUTA_REGISTRO_RETO_DICIEMBRE, principal: { href: '/admin/reto-diciembre', label: 'Gestionar edición' }, acciones: [{ href: '/admin/reto-diciembre#inscripciones', label: 'Inscripciones' }, { href: '/admin/reto-diciembre#clases', label: 'Clases del Reto' }, { href: '/admin/whop-single-code', label: 'Solicitudes de afiliación' }, { href: '/admin/reto-diciembre/ventas', label: 'Ventas y ranking' }, { href: '/admin/reto-diciembre/encuesta', label: 'Encuesta del Reto' }, { href: '/admin/reto-diciembre/premios', label: 'Premios del ranking' }, { href: '/admin/reto-catalogo', label: 'Catálogo del Reto' }] },
] as const
const primario = 'flex min-h-11 min-w-0 items-center justify-center rounded-full bg-[#294A38] px-4 py-2.5 text-center text-sm font-semibold leading-5 text-white transition hover:bg-[#203a2c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
const secundario = 'flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E7DDD5] bg-[#FAF7F3] px-3 py-2 text-sm font-medium leading-5 text-[#294A38] transition hover:border-[#EC9BB6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'

export default function AdminProgramas({ retoHabilitado, encuestaRetoHabilitada, premiosRetoHabilitados }: { retoHabilitado: boolean; encuestaRetoHabilitada: boolean; premiosRetoHabilitados: boolean }) {
  const [copia, setCopia] = useState<{ id: string; estado: 'ok' | 'error' } | null>(null)
  async function copiar(id: string, path: string) {
    setCopia(null)
    try { await navigator.clipboard.writeText(origin + path); setCopia({ id, estado: 'ok' }) }
    catch { setCopia({ id, estado: 'error' }) }
  }
  return <main className="mx-auto max-w-[1160px] min-w-0 space-y-6 px-5 py-7 text-[#211C19] sm:px-8 lg:px-10">
    <header><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#294A38]">Panel de Flor</p><h1 className="mt-2 font-serif text-4xl font-semibold tracking-[-.04em] sm:text-5xl">Programas</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Gestioná la inscripción, los accesos y el contenido de cada programa desde un solo lugar.</p></header>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {programas.map(p => { const habilitado = p.id !== 'reto' || retoHabilitado; const url = origin + p.registro; return <article key={p.id} className={`min-w-0 rounded-[24px] border p-4 sm:p-5 ${p.id === 'reto' ? 'border-[#EC9BB6] bg-[#F4CAD8]' : 'border-[#E7DDD5] bg-[#FFFDFA]'}`}>
        <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 break-words font-serif text-2xl font-semibold">{p.nombre}</h2>{p.id === 'reto' && <span className="rounded-full bg-[#FFFDFA] px-3 py-1 text-xs font-medium text-[#294A38]">Edición {habilitado ? 'habilitada' : 'no habilitada'}</span>}</div>
        <p className="mt-2 text-sm leading-6 text-[#655B56]">{p.descripcion}</p>
        {habilitado ? <>
          <section aria-label={`Inscripción a ${p.nombre}`} className="mt-4 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-3">
            <label htmlFor={`registro-${p.id}`} className="text-xs font-semibold text-[#294A38]">Enlace oficial de inscripción</label><input id={`registro-${p.id}`} readOnly value={url} onFocus={e => e.currentTarget.select()} className="mt-2 min-h-11 w-full min-w-0 rounded-lg border border-[#E7DDD5] bg-white px-3 text-base text-[#294A38] focus-visible:outline-2 focus-visible:outline-[#EC9BB6]" />
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => void copiar(p.id, p.registro)} aria-label={`Copiar enlace de ${p.nombre}`} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{copia?.id === p.id && copia.estado === 'ok' ? 'Copiado ✓' : 'Copiar enlace'}</button><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 py-2 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Abrir</a></div>
            <div role="status" aria-live="polite" className="mt-1 text-xs leading-5 text-[#294A38]">{copia?.id === p.id ? copia.estado === 'ok' ? 'Enlace copiado para compartir.' : 'Seleccioná el enlace y copialo manualmente.' : ''}</div>
          </section>
          <a href={p.principal.href} className={`${primario} mt-4`}>{p.principal.label}</a>
          <details className="group mt-2 min-w-0"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Más gestiones <span aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">⌄</span></summary><div className="mt-1 grid min-w-0 gap-2">{p.acciones.filter(a => (a.href !== '/admin/reto-diciembre/encuesta' || encuestaRetoHabilitada) && (a.href !== '/admin/reto-diciembre/premios' || premiosRetoHabilitados)).map(a => <a key={a.href} href={a.href} className={secundario}><span className="min-w-0 break-words">{a.label}</span><span aria-hidden="true" className="shrink-0">→</span></a>)}</div></details>
        </> : <><p className="mt-4 rounded-xl bg-[#FFFDFA] p-3 text-sm leading-6 text-[#655B56]">Esta edición no está habilitada. No compartas su enlace de inscripción hasta que se active.</p><a href={p.principal.href} className={`${secundario} mt-3`}><span>Consultar edición</span><span aria-hidden="true">→</span></a></>}
      </article> })}
    </div>
    <section className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5"><h2 className="font-serif text-2xl font-semibold">Inscripciones y gestión general</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">Para altas gratuitas, invitaciones por email o revisar todas las solicitudes, usá los accesos generales.</p><div className="mt-3 grid gap-2 sm:grid-cols-3"><a href="/admin/solicitudes" className={secundario}>Bandeja de solicitudes <span aria-hidden="true">→</span></a><a href="/admin/alumnas" className={secundario}>Todas las alumnas <span aria-hidden="true">→</span></a><a href="/admin/invitar" className={secundario}>Invitaciones y registro gratuito <span aria-hidden="true">→</span></a></div></section>
  </main>
}
