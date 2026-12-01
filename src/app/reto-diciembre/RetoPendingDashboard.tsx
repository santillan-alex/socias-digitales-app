import Link from 'next/link'
import NavigationIcon from '@/components/NavigationIcon'
import { MODULOS_SOCIAS } from '@/lib/modules'

const modulos = [
  { id: 'clases', nombre: 'Clases del Reto', descripcion: 'Las clases que Flor habilite para esta edición.', icon: 'clases' },
  { id: 'calendario', nombre: 'Calendario', descripcion: 'Encuentros y fechas de la edición.', icon: 'calendario' },
  { id: 'materiales', nombre: 'Materiales', descripcion: 'Recursos y documentos de tus clases.', icon: 'clases' },
  { id: 'estrategia', nombre: 'Estrategia', descripcion: 'Etapas y tareas de tu camino digital.', icon: 'lanzamiento' },
  { id: 'afiliadas', nombre: 'Afiliadas', descripcion: 'Tu espacio de campañas y ventas.', icon: 'productos' },
  ...MODULOS_SOCIAS,
  { id: 'academy', nombre: 'Socias Digitales Academy', descripcion: 'Formación y acompañamiento completo.', icon: 'clases' },
] as const

// This is a static preview of module labels only, not an entitlement or a data
// reader. Pending learners never mount a real module, agenda or private asset.
export default function RetoPendingDashboard() {
  return <div data-platform-role="member" className="min-h-dvh bg-[#FAF7F3] text-[#211C19]">
    <header className="border-b border-[#E7DDD5] px-5 py-3 sm:px-8"><div className="mx-auto flex min-h-14 max-w-[1400px] items-center justify-between gap-3">
      <img src="/academy-horizontal-color.png" alt="Socias Digitales Academy" className="h-11 w-auto max-w-[62%] object-contain" />
      <Link href="/perfil" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E7DDD5] bg-[#FFFDFA] px-4 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]"><NavigationIcon name="perfil"/>Mi perfil</Link>
    </div></header>
    <div className="mx-auto grid max-w-[1400px] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden border-r border-[#E7DDD5] px-5 py-7 lg:block" aria-label="Vista previa del menú">
        <p className="px-3 text-[10px] font-semibold uppercase tracking-[.22em] text-[#746A64]">Mi espacio</p>
        <div className="mt-4 flex min-h-11 items-center gap-3 rounded-xl bg-[#F4CAD8] px-3 py-3 text-sm font-semibold"><NavigationIcon name="inicio"/>Inicio</div>
        <ul className="mt-2 space-y-1" aria-label="Módulos bloqueados">{modulos.map(modulo=><li key={modulo.id} className="flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#746A64]"><NavigationIcon name={modulo.icon}/><span className="min-w-0 flex-1 break-words">{modulo.nombre}</span><NavigationIcon name="bloqueo"/><span className="sr-only">Bloqueado</span></li>)}</ul>
      </aside>
      <main className="min-w-0 px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
        <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#294A38]">Socias Reto Diciembre</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">¡Bienvenida al Reto Diciembre!</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Ya estás dentro de tu espacio. Acá vas a encontrar las clases y herramientas que Flor habilite para esta edición.</p>
        <section aria-label="Estado de tu inscripción" className="mt-6 rounded-[24px] border border-[#EC9BB6] bg-[#FFFDFA] p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Solicitud recibida · Pendiente</p><h2 className="mt-2 font-serif text-2xl sm:text-3xl">Estamos revisando tu inscripción.</h2>
          <p role="status" className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Cuando Flor acepte tu solicitud, se habilitarán los módulos que correspondan a tu acceso. Por ahora podés recorrer esta vista previa y revisar tu perfil.</p>
          <a href="/reto-diciembre" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]">Comprobar mi acceso</a>
        </section>
        <section aria-labelledby="reto-modulos" className="mt-8"><h2 id="reto-modulos" className="font-serif text-2xl">Tu espacio de aprendizaje</h2><p className="mt-2 text-sm text-[#655B56]">Los módulos que se muestran a continuación todavía están bloqueados.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{modulos.map(modulo=><li key={modulo.id} className="min-w-0 rounded-[20px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><div className="flex items-center justify-between gap-3 text-[#294A38]"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4CAD8]/60"><NavigationIcon name={modulo.icon}/></span><span className="inline-flex items-center gap-1 text-xs text-[#655B56]"><NavigationIcon name="bloqueo"/>Bloqueado</span></div><h3 className="mt-4 break-words text-sm font-semibold">{modulo.nombre}</h3><p className="mt-1 text-xs leading-5 text-[#746A64]">{modulo.descripcion}</p></li>)}</ul>
        </section>
      </main>
    </div>
  </div>
}
