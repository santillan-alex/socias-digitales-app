import Link from 'next/link'
import { RUTA_REGISTRO_RETO_DICIEMBRE, RUTA_RETO_DICIEMBRE } from '@/lib/farmasi-registration'
import RetoDiciembreCover from '@/components/RetoDiciembreCover'

type ResultadoMembresia = { data: { estado: unknown } | null; error: unknown } | null

export default function RetoDashboardCard({ resultado, cuentaElegible, inscripcionLibre=false, inscripcionConfirmada=false }: { resultado: ResultadoMembresia; cuentaElegible: boolean; inscripcionLibre?:boolean; inscripcionConfirmada?:boolean }) {
  if (!cuentaElegible || resultado === null) return null
  const estado = resultado.error ? 'error' : resultado.data === null ? 'sin_solicitud' : resultado.data.estado
  const solicitud = estado === 'sin_solicitud'
  const pendiente = estado === 'pendiente'
  const aprobada = estado === 'aprobada'
  const revocada = estado === 'revocada'
  const sinComprobar = !solicitud && !pendiente && !aprobada && !revocada
  const etiqueta = solicitud ? 'Inscripciones abiertas' : pendiente ? inscripcionLibre?(inscripcionConfirmada?'Inscripción confirmada':'Continuá tu inscripción'):'Solicitud enviada' : aprobada ? inscripcionLibre?(inscripcionConfirmada?'Inscripción confirmada':'Continuá tu inscripción'):'Acceso habilitado' : revocada ? 'Acceso no habilitado' : 'Estado sin comprobar'
  const descripcion = solicitud ? inscripcionLibre?'Sumate gratis al Reto Diciembre. Confirmá tus datos y entrá a la bienvenida de Flor. Tus otros accesos no cambian.':'Sumate al desafío de diciembre y accedé a sus clases exclusivas cuando Flor apruebe tu solicitud. Tus otros accesos no cambian.' : pendiente ? inscripcionLibre?'No necesitás una aprobación para inscribirte. Entrá al Reto y vinculá tu cuenta Whop para habilitar tus clases y ventas.':'Flor está revisando tu inscripción. Tus otros accesos no cambian.' : aprobada ? inscripcionLibre?'Entrá al Reto y comprobá tu afiliación para ver tus clases y ventas.':'Tus clases exclusivas de esta edición están disponibles.' : revocada ? 'Consultá con el equipo de Socias Digitales para revisar tu acceso.' : 'No pudimos comprobar tu inscripción. Volvé a cargar esta página antes de solicitar acceso.'
  return <section aria-label="Reto Diciembre" className="mt-6 overflow-hidden rounded-[24px] border border-[#EC9BB6]/55 bg-[#FFFDFA] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <RetoDiciembreCover className="w-full self-start" />
    <div className="flex min-w-0 flex-col items-start justify-center gap-5 p-5 sm:p-6">
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#294A38]">{etiqueta}</p>
      <h2 className="mt-2 font-serif text-2xl">Reto Diciembre.</h2>
      <p role={sinComprobar ? 'alert' : undefined} className="mt-2 max-w-xl text-sm leading-6 text-[#655B56]">{descripcion}</p>
    </div>
    {(solicitud || pendiente || aprobada) && <Link href={solicitud ? RUTA_REGISTRO_RETO_DICIEMBRE : RUTA_RETO_DICIEMBRE} prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">{solicitud ? inscripcionLibre?'Inscribirme gratis':'Solicitar acceso' : pendiente&&!inscripcionLibre ? 'Comprobar mi acceso' : 'Entrar al Reto'}</Link>}
    {sinComprobar && <Link href="/inicio" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38] underline">Reintentar</Link>}
    </div>
  </section>
}
