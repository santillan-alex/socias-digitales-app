import Link from 'next/link'
import AprobarSolicitud from './AprobarSolicitud'
import { SOLICITUDES_META, TIPOS_SOLICITUD, TAMANO_SOLICITUDES, totalSolicitudes, urlSolicitudes, type BandejaSolicitudes as Datos, type FiltroSolicitud } from '@/lib/admin-solicitudes'
const fechaAR = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' })
const filtros = ['todas', ...TIPOS_SOLICITUD] as const
const boton = 'inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'

export default function BandejaSolicitudes({ grupos, filtro, pagina }: { grupos: Datos; filtro: FiltroSolicitud; pagina: number }) {
  const total = totalSolicitudes(grupos)
  const retoLibre=grupos['reto-diciembre'].estado==='inscripcion_libre'
  return <main className="mx-auto min-w-0 max-w-5xl px-4 py-7 text-[#171413] sm:px-8 lg:px-10">
    <header>
      <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Panel de Flor</p>
      <h1 className="mt-2 font-serif text-4xl">Solicitudes de acceso.</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">{retoLibre?'Revisá los accesos pendientes de Farmasi y Desafío. Las inscripciones al Reto Diciembre son gratuitas y no necesitan aprobación.':'Todas las inscripciones pendientes en un solo lugar. Aprobá las inscripciones del Reto Diciembre desde acá. Farmasi y Desafío conservan su revisión específica.'}</p>
      {retoLibre&&<Link href="/admin/reto-diciembre#inscripciones" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38] underline">Ver inscriptas al Reto Diciembre ↗</Link>}
    </header>
    <nav aria-label="Filtrar solicitudes" className="mt-6 flex flex-wrap gap-2">
      {filtros.filter(tipo=>!retoLibre||tipo!=='reto-diciembre').map(tipo => {
        const grupo = tipo === 'todas' ? null : grupos[tipo]
        const nombre = tipo === 'todas' ? 'Todas' : SOLICITUDES_META[tipo].nombre
        const cantidad = grupo ? grupo.estado === 'deshabilitado' ? 'No habilitado' : grupo.total ?? 'Sin comprobar' : total ?? 'Sin comprobar'
        return <Link key={tipo} href={urlSolicitudes(tipo)} aria-current={tipo === filtro ? 'page' : undefined} className={`inline-flex min-h-11 flex-wrap items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] ${tipo===filtro?'border-[#294A38] bg-[#294A38] text-white':'border-[#E7DDD5] bg-[#FFFDFA] text-[#294A38]'}`}><span>{nombre}</span><span className="text-xs">{cantidad}</span></Link>
      })}
    </nav>
    <p className="mt-3 text-xs leading-5 text-[#655B56]">Los números cuentan solicitudes, no personas: una alumna puede tener más de un acceso pendiente.</p>
    <div className="mt-7 space-y-5">
      {TIPOS_SOLICITUD.filter(tipo => (!retoLibre||tipo!=='reto-diciembre')&&(filtro === 'todas' || filtro === tipo)).map(tipo => {
        const grupo = grupos[tipo], meta = SOLICITUDES_META[tipo]
        const paginaActual = filtro === 'todas' ? 1 : pagina
        return <section key={tipo} className="min-w-0 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-6" aria-labelledby={`titulo-${tipo}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h2 id={`titulo-${tipo}`} className="font-serif text-2xl">{meta.nombre}</h2><p className="mt-1 text-xs leading-5 text-[#655B56]">{meta.requisito}</p></div>
            {grupo.estado!=='deshabilitado'&&<Link className={boton} href={meta.href}>Revisar {meta.nombre}</Link>}
          </div>
          {grupo.estado === 'error' ? <p role="alert" className="mt-4 text-sm text-[#7C1D2A]">No pudimos verificar este listado. <Link className="underline" href={urlSolicitudes(tipo, paginaActual)}>Volver a comprobar</Link></p>
            : grupo.estado === 'deshabilitado' ? <p className="mt-4 text-sm text-[#655B56]">Este módulo no está habilitado.</p>
            : grupo.total===0 ? <p className="mt-4 text-sm text-[#655B56]">No hay solicitudes pendientes.</p>
            : <><p className="mt-4 text-sm text-[#655B56]">{grupo.total} {grupo.total===1?'solicitud pendiente':'solicitudes pendientes'}</p>
              {grupo.filas.length > 0 ? <ul className="mt-2 divide-y divide-[#E7DDD5]">{grupo.filas.map(fila => <li key={fila.id} className="flex min-w-0 flex-col gap-2 py-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="break-words font-medium">{fila.nombre}</p><time className="text-xs text-[#655B56]" dateTime={fila.fecha}>{tipo === 'desafio' ? 'Cuenta creada: ' : 'Solicitud: '}{fechaAR.format(new Date(fila.fecha))}</time></div><span className="rounded-full bg-[#F4CAD8] px-3 py-1 text-xs text-[#211C19]">Pendiente</span></div>{tipo==='reto-diciembre'&&<AprobarSolicitud fila={fila}/>}</li>)}</ul> : <p className="mt-3 text-sm text-[#655B56]">No hay solicitudes en esta página.</p>}
              {filtro==='todas' && grupo.total>TAMANO_SOLICITUDES && <Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38] underline" href={urlSolicitudes(tipo)}>Ver todas las solicitudes de {meta.nombre}</Link>}
              {filtro!=='todas'&&(paginaActual>1||grupo.total>paginaActual*TAMANO_SOLICITUDES)&&<nav aria-label={`Páginas de ${meta.nombre}`} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {paginaActual>1&&<Link className="inline-flex min-h-11 items-center text-[#294A38] underline" href={urlSolicitudes(tipo,paginaActual-1)}>Anteriores</Link>}
                <span>Página {paginaActual}</span>
                {grupo.total>paginaActual*TAMANO_SOLICITUDES&&<Link className="inline-flex min-h-11 items-center text-[#294A38] underline" href={urlSolicitudes(tipo,paginaActual+1)}>Siguientes</Link>}
              </nav>}
            </>}
        </section>
      })}
    </div>
  </main>
}
