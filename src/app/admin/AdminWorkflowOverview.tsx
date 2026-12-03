const actionClass = 'flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-3 py-2 text-sm font-semibold leading-5 text-[#294A38] transition hover:border-[#EC9BB6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'

/** Daily management starts in a few stable sections; all program-specific
 * operations and enrollment links now have a single home in Programas. */
export default function AdminWorkflowOverview({ retoHabilitado }: { retoHabilitado: boolean }) {
  const links = [
    { href: '/admin/programas', label: 'Programas', caption: `Socias Digitales, Desafío Socias y Farmasi${retoHabilitado ? ' · Reto Diciembre' : ''}` },
    { href: '/admin/alumnas', label: 'Todas las alumnas', caption: 'Fichas y accesos de cada alumna' },
    { href: '/admin/solicitudes', label: 'Solicitudes de acceso', caption: 'Revisar inscripciones y permisos' },
  ] as const
  return <section aria-labelledby="admin-quick-title" className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
    <h2 id="admin-quick-title" className="font-serif text-2xl font-semibold text-[#211C19]">Gestión diaria</h2>
    <div className="mt-4 grid gap-2 sm:grid-cols-3">{links.map(l => <a key={l.href} href={l.href} className={`${actionClass}${l.href === '/admin/programas' ? ' border-[#EC9BB6] bg-[#F4CAD8]' : ''}`}><span className="min-w-0"><span className="block">{l.label}</span><span className="mt-1 block text-xs font-normal text-[#746A64]">{l.caption}</span></span><span aria-hidden="true" className="shrink-0 text-lg leading-none">→</span></a>)}</div>
  </section>
}
