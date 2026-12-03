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
export default function RetoPendingDashboard({verificarIngreso=false}:{verificarIngreso?:boolean}={}) {
  return <div data-platform-role="member" className="min-h-dvh bg-[#FAF7F3] text-[#211C19]">
    <header className="border-b border-[#E7DDD5] px-5 py-3 sm:px-8"><div className="mx-auto flex min-h-14 max-w-[1400px] items-center justify-between gap-3">
      <img src="/academy-horizontal-color.png" alt="Socias Digitales Academy" className="h-11 w-auto min-w-0 max-w-[55%] object-contain sm:max-w-[62%]" />
      <Link href="/perfil" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-[#E7DDD5] bg-[#FFFDFA] px-3 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38] sm:px-4"><NavigationIcon name="perfil"/>Mi perfil</Link>
    </div></header>
    <div className="mx-auto max-w-4xl">
      <main className="min-w-0 px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
        <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#294A38]">Socias Reto Diciembre</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">¡Bienvenida al Reto Diciembre!</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Ya estás dentro de tu espacio. Acá vas a encontrar las clases y herramientas que Flor habilite para esta edición.</p>
        <section aria-label="Estado de tu inscripción" className="mt-6 rounded-[24px] border border-[#EC9BB6] bg-[#FFFDFA] p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">{verificarIngreso?'Inscripción · Por comprobar':'Solicitud recibida · Pendiente'}</p><h2 className="mt-2 font-serif text-2xl sm:text-3xl">{verificarIngreso?'No pudimos comprobar tu ingreso.':'Estamos revisando tu inscripción.'}</h2>
          <p role="status" className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">{verificarIngreso?'El Reto es gratuito y no necesita aprobación de inscripción. Volvé a comprobar tu cuenta y encuesta para entrar.':'Cuando Flor acepte tu solicitud, se habilitarán los módulos que correspondan a tu acceso. Por ahora podés revisar tu perfil.'}</p>
          <a href="/reto-diciembre" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]">Comprobar mi acceso</a>
        </section>
        <section aria-labelledby="reto-modulos" className="mt-8 border-t border-[#E7DDD5] pt-6"><h2 id="reto-modulos" className="font-serif text-2xl">Tu espacio de aprendizaje</h2><p className="mt-2 text-sm text-[#655B56]">{verificarIngreso?'Completá tu ingreso y vinculación para habilitar los espacios correspondientes.':'Estos son los espacios disponibles según la habilitación de Flor. Todavía no tenés acceso a ellos.'}</p>
          <ul className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">{modulos.map(modulo=><li key={modulo.id} className="flex min-w-0 items-center gap-3 text-sm text-[#746A64]"><NavigationIcon name={modulo.icon}/><span className="break-words">{modulo.nombre}</span></li>)}</ul>
        </section>
      </main>
    </div>
  </div>
}
