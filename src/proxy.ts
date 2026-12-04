import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { obtenerRutaInicio } from '@/lib/access'
import { necesitaBienvenida } from '@/lib/perfil-preguntas'
import { FLUJO_FARMASI, RUTA_BIENVENIDA_FARMASI, RUTA_FARMASI, RUTA_REGISTRO_RETO_DICIEMBRE, RUTA_RETO_DICIEMBRE, RUTA_ENCUESTA_RETO_DICIEMBRE, RUTA_BIENVENIDA_RETO_DICIEMBRE, DESTINO_INGRESO_RETO_DICIEMBRE } from '@/lib/farmasi-registration'
import { puedeVerClasesPrivadas, type PerfilClases } from '@/lib/class-access'
import { esPerfilBaseReto, esMembresiaReto } from '@/lib/reto-diciembre-segment'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // The exact anonymous delivery form never reads member auth, cookies, or PII.
  if(pathname==='/envio/confirmar'||pathname==='/api/envio/confirmar'){
    const publicResponse=NextResponse.next({request})
    publicResponse.headers.set('Cache-Control','private, no-store');publicResponse.headers.set('Referrer-Policy','no-referrer');publicResponse.headers.set('X-Robots-Tag','noindex, nofollow');publicResponse.headers.set('Content-Security-Policy',"frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'");return publicResponse
  }

  // Legacy preview URLs are redirects only. Never publish QA fixtures or
  // skip the real destination's authentication. Reject all other preview paths.
  if (pathname === '/preview' || pathname.startsWith('/preview/')) {
    const destinoPreview = pathname === '/preview/admin' ? '/admin'
      : pathname === '/preview/usuario' ? '/inicio'
      : pathname === '/preview/lanzamiento' ? '/lanzamiento' : null
    return destinoPreview ? NextResponse.redirect(new URL(destinoPreview, request.url))
      : new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
  }

  let supabaseResponse = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub
  const userMetadata = claimsData?.claims?.user_metadata as { password_set?: boolean } | undefined

  function redirectConCookies(path: string) {
    const response = NextResponse.redirect(new URL(path, request.url))
    supabaseResponse.cookies.getAll().forEach(cookie => response.cookies.set(cookie))
    for (const header of ['cache-control', 'expires', 'pragma']) {
      const value = supabaseResponse.headers.get(header)
      if (value) response.headers.set(header, value)
    }
    return response
  }

  // Rutas que requieren login
  const rutasProtegidas = ['/bienvenida', '/inicio', '/perfil', '/admin', '/metricas', '/classroom', '/clases', '/socias', '/productos', '/ranking', '/logros', '/comunidad', '/resultados', '/checklist', '/objetivos', '/lanzamiento', '/notificaciones', RUTA_RETO_DICIEMBRE]
  if (!userId && pathname === RUTA_RETO_DICIEMBRE) return redirectConCookies(DESTINO_INGRESO_RETO_DICIEMBRE)
  if (!userId && rutasProtegidas.some(r => pathname.startsWith(r))) {
    const destino = `${pathname}${request.nextUrl.search}`
    return redirectConCookies(`/login?next=${encodeURIComponent(destino)}`)
  }

  let perfil: (PerfilClases & { plan: string | null }) | null = null
  if (userId) {
    const { data } = await supabase.from('perfiles').select('rol, plan, tipo_usuario, estado, desafio_socias_habilitada, socias_farmaci_habilitada').eq('id', userId).maybeSingle()
    perfil = data
  }

  // Las invitaciones deben definir la contraseña antes de abrir cualquier panel.
  const debeCrearContrasena = userMetadata?.password_set === false
  const rutasExentas = ['/crear-contrasena', '/auth/callback']
  if (userId && debeCrearContrasena && !rutasExentas.some(r => pathname.startsWith(r))) {
    return redirectConCookies('/crear-contrasena')
  }

  if (userId && pathname === '/login' && request.nextUrl.searchParams.get('next') === RUTA_REGISTRO_RETO_DICIEMBRE)
    return redirectConCookies(RUTA_REGISTRO_RETO_DICIEMBRE)

  if (userId && pathname === '/login' && request.nextUrl.searchParams.get('next') === RUTA_FARMASI)
    return redirectConCookies(RUTA_FARMASI)

  // The edition has its own answers. A route expresses enrollment intent only;
  // shared routes use the real cohort row, never editable auth metadata.
  const encuestaPropiaReto=process.env.RETO_DICIEMBRE_ENABLED==='true'&&process.env.RETO_ENCUESTA_ENABLED==='true'&&process.env.RETO_ENCUESTA_SCHEMA_READY==='true'&&typeof userId==='string'&&(await import('@/lib/reto-encuesta-access')).encuestaRetoPara(userId)
  let contextoEncuestaReto=false
  let cohorteEncuestaRevocada=false
  if(encuestaPropiaReto&&userId&&perfil?.rol!=='admin'){
    contextoEncuestaReto=pathname===RUTA_REGISTRO_RETO_DICIEMBRE||pathname===RUTA_RETO_DICIEMBRE||pathname.startsWith(RUTA_RETO_DICIEMBRE+'/')||pathname==='/bienvenida'&&request.nextUrl.searchParams.get('despues')==='reto-diciembre'
    const compartida=['/inicio','/perfil','/notificaciones','/comunidad','/afiliadas/catalogo-personal','/login','/bienvenida'].some(r=>pathname===r||pathname.startsWith(r+'/'))
    const farmasiExplicita=request.nextUrl.searchParams.get('despues')===FLUJO_FARMASI||request.nextUrl.searchParams.get('next')===RUTA_FARMASI
    if(!contextoEncuestaReto&&compartida&&!farmasiExplicita&&esPerfilBaseReto(perfil)){
      const membresia=await supabase.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',userId).maybeSingle()
      if(membresia.error||membresia.data&&membresia.data.usuaria_id!==userId)return new NextResponse('No pudimos comprobar tu inscripción.',{status:503})
      contextoEncuestaReto=esMembresiaReto(membresia.data?.estado)
      cohorteEncuestaRevocada=membresia.data?.estado==='revocada'
    }
    if(contextoEncuestaReto&&(pathname===RUTA_REGISTRO_RETO_DICIEMBRE||pathname===RUTA_RETO_DICIEMBRE||pathname.startsWith(RUTA_RETO_DICIEMBRE+'/'))){
      const miembro=await supabase.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',userId).maybeSingle()
      if(miembro.error||miembro.data&&miembro.data.usuaria_id!==userId)return new NextResponse('No pudimos comprobar tu inscripción.',{status:503})
      cohorteEncuestaRevocada=miembro.data?.estado==='revocada'
    }
    if(cohorteEncuestaRevocada&&pathname!==RUTA_RETO_DICIEMBRE)return redirectConCookies(RUTA_RETO_DICIEMBRE)
    if(contextoEncuestaReto&&pathname==='/bienvenida')return redirectConCookies(RUTA_ENCUESTA_RETO_DICIEMBRE)
  }

  // Toda alumna completa la encuesta antes del panel; las exenciones antiguas
  // no permiten saltearla. Completarla no habilita clases ni administración.
  if (userId && perfil?.rol !== 'admin' && pathname !== '/bienvenida' && pathname !== RUTA_ENCUESTA_RETO_DICIEMBRE
    && (rutasProtegidas.some(r => pathname.startsWith(r)) || ['/login','/registro','/registro/desafio','/registro/socias', RUTA_REGISTRO_RETO_DICIEMBRE].includes(pathname))) {
    if(contextoEncuestaReto&&!cohorteEncuestaRevocada){
      const {leerCompletitudEncuestaReto}=await import('@/lib/reto-encuesta-access')
      const encuesta=await leerCompletitudEncuestaReto(supabase,userId)
      if(encuesta==='error'||encuesta==='deshabilitada')return new NextResponse('No pudimos cargar tu encuesta del Reto.',{status:503})
      if(encuesta!=='completa')return redirectConCookies(RUTA_ENCUESTA_RETO_DICIEMBRE)
    }else if(!cohorteEncuestaRevocada){
    const { data: bienvenida, error } = await supabase.from('bienvenida_perfiles').select('exenta,completado_at').eq('usuaria_id',userId).maybeSingle()
    if (error) return new NextResponse('No pudimos cargar tu perfil. Intentá nuevamente.', { status:503 })
    if (necesitaBienvenida(bienvenida,perfil?.rol)) {
      const aulaFarmasi = pathname === '/classroom' && request.nextUrl.searchParams.get('espacio') === FLUJO_FARMASI
      return redirectConCookies(pathname === RUTA_REGISTRO_RETO_DICIEMBRE ? RUTA_BIENVENIDA_RETO_DICIEMBRE : aulaFarmasi ? RUTA_BIENVENIDA_FARMASI : '/bienvenida')
    }
    }
  }

  // Si ya está logueada, llevarla al espacio asignado.
  if (userId && (pathname === '/login' || pathname === '/registro')) {
    return redirectConCookies(obtenerRutaInicio(perfil?.rol))
  }

  // Las rutas administrativas quedan limitadas al rol administrador.
  if (userId && pathname.startsWith('/admin') && perfil?.rol !== 'admin') {
    return redirectConCookies('/inicio')
  }

  // Una cuenta de esta edición no cae en el campus general. No quitar otras
  // formaciones o permisos independientes, ni convertir un error en acceso.
  const rutaFormacionGeneral = pathname.startsWith('/classroom') || pathname.startsWith('/clases') || pathname.startsWith('/lanzamiento')
  if (userId && rutaFormacionGeneral && process.env.RETO_DICIEMBRE_ENABLED === 'true' && esPerfilBaseReto(perfil)) {
    const reto = await supabase.from('reto_diciembre_membresias').select('estado').eq('usuaria_id',userId).maybeSingle()
    if (reto.error) return new NextResponse('No pudimos comprobar tu acceso. Intentá nuevamente.', {status:503})
    if (esMembresiaReto(reto.data?.estado)) {
      const afiliadas = await supabase.from('accesos_afiliadas').select('habilitada').eq('usuaria_id',userId).maybeSingle()
      if (afiliadas.error) return new NextResponse('No pudimos comprobar tu acceso. Intentá nuevamente.', {status:503})
      if (afiliadas.data?.habilitada !== true) return redirectConCookies(RUTA_RETO_DICIEMBRE)
    }
  }

  // Las páginas de módulos pendientes muestran su bloqueo; nunca su contenido.
  // La autorización efectiva también se vuelve a comprobar en cada página/consulta.
  const rutasIniciales = ['/bienvenida', '/inicio', '/perfil', '/notificaciones', '/socias', '/productos', '/resultados', '/comunidad', '/metricas', '/objetivos', '/checklist', '/ranking', '/logros', RUTA_RETO_DICIEMBRE]
  const rutasDesafio = ['/lanzamiento', '/classroom', '/clases']
  if (userId && perfil?.rol !== 'admin' && rutasProtegidas.some(r => pathname.startsWith(r))) {
    const permitida = [...rutasIniciales, ...rutasDesafio].some(r => pathname.startsWith(r))
    if (!permitida) return redirectConCookies('/inicio?acceso=bloqueado')
    const requiereFormacion = pathname.startsWith('/lanzamiento') || pathname.startsWith('/classroom/')
    if (requiereFormacion && !puedeVerClasesPrivadas(perfil)) {
      return redirectConCookies('/inicio?acceso=pendiente')
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
