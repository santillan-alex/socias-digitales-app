'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FLUJO_FARMASI, RUTA_FARMASI, FLUJO_RETO_DICIEMBRE, RUTA_REGISTRO_RETO_DICIEMBRE } from '@/lib/farmasi-registration'
import { continuarAutenticacionFarmasi } from '@/lib/farmasi-request-client'
import RetoDiciembreCover from '@/components/RetoDiciembreCover'

// Leave the browser auth SDK out of the initial public route. Warm the
// chunk only on form interaction, then await it before the unchanged sign-in.
const cargarCliente = () => import('@/lib/supabase/client')

export default function LoginForm({ destinoSolicitado }: { destinoSolicitado: string | null }) {
  const router = useRouter()
  const esFarmasi = destinoSolicitado === RUTA_FARMASI
  const esReto = destinoSolicitado === RUTA_REGISTRO_RETO_DICIEMBRE

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [recuperando, setRecuperando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [reenviando, setReenviando] = useState(false)

  function destinoSeguro() {
    const destino = destinoSolicitado
    return destino?.startsWith('/') && !destino.startsWith('//') ? destino : '/'
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const supabase = (await cargarCliente()).createClient()
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (error) {
        setError(error.code === 'email_not_confirmed'
          ? 'Te falta confirmar tu email. Usá “Reenviar confirmación” debajo para recibir otro correo.'
          : 'Email o contraseña incorrectos. Si todavía no confirmaste tu cuenta, podés reenviar el correo debajo.')
        return
      }
      if (esFarmasi) {
        window.location.replace(await continuarAutenticacionFarmasi())
        return
      }
      router.push(destinoSeguro())
      router.refresh()
    } catch { setError('No pudimos conectar. Revisá tu conexión e intentá de nuevo.') }
    finally { setLoading(false) }
  }

  async function reenviarConfirmacion() {
    if (!email.trim()) { setError('Escribí tu email para reenviar la confirmación.'); return }
    setReenviando(true); setError(''); setMensaje('')
    try {
      const response = await fetch('/api/registro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), resend: true, ...(esReto ? { flujo: FLUJO_RETO_DICIEMBRE } : esFarmasi ? { flujo: FLUJO_FARMASI } : {}) }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'No pudimos enviar el correo.')
      setMensaje('Si tu cuenta está pendiente, enviamos un nuevo correo. Revisá Spam y Promociones. Si ya confirmaste, ingresá con tu contraseña; si no tenés cuenta, registrate primero.')
    } catch (causa) { setError(causa instanceof Error ? causa.message : 'Revisá tu conexión.') }
    finally { setReenviando(false) }
  }

  async function recuperarContrasena() {
    if (!email.trim()) {
      setError('Escribí tu email para recibir el enlace de recuperación.')
      return
    }
    setRecuperando(true)
    setError('')
    setMensaje('')
    try {
      const response = await fetch('/api/registro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), recovery: true }) })
      const result = await response.json()
      if (!response.ok) setError(result.error || 'No pudimos enviar el enlace. Intentá de nuevo.')
      else setMensaje('Si hay una cuenta confirmada asociada a ese email, vas a recibir un enlace para crear una contraseña nueva.')
    } catch { setError('Revisá tu conexión e intentá nuevamente.') }
    finally { setRecuperando(false) }
  }

  return (
    <main className="min-h-screen bg-[#FAF7F3] text-[#171413] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      {esReto ? <section aria-label="Reto Diciembre" className="min-w-0 bg-[#7C1D2A] lg:flex lg:items-center lg:p-8 xl:p-12">
        <h1 className="sr-only">Reto Diciembre · Socias Digitales</h1>
        <RetoDiciembreCover priority sizes="(min-width: 1280px) calc(52.5vw - 96px), (min-width: 1024px) calc(52.5vw - 64px), 100vw" className="w-full lg:overflow-hidden lg:rounded-[24px]" />
      </section> : <section className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-[#F4CAD8] px-12 py-10 lg:flex xl:px-20">
        <Image
          src="/academy-stacked-color.png"
          alt="Socias Digitales Academy"
          width={720}
          height={480}
          sizes="(min-width: 1024px) 208px, 176px"
          priority
          className="h-auto w-52 object-contain object-left"
        />
        <div className="relative z-10 max-w-xl pb-10">
          <p className="mb-4 font-impact text-sm font-bold uppercase tracking-[0.16em] text-[#294A38]">Tu plataforma digital</p>
          <h1 className="font-serif text-5xl leading-[1.04] tracking-[-0.04em] text-[#171413] xl:text-6xl">
            Todo para acompañarte <span className="text-[#294A38]">en cada etapa.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-[#51443F]">
            Clases, herramientas y seguimiento para tu camino digital.
          </p>
        </div>
      </section>}

      <section className={`flex items-center justify-center px-5 sm:px-10 ${esReto ? 'py-8 lg:min-h-screen lg:py-12' : 'min-h-screen py-10'}`}>
        <div className="w-full max-w-[420px]">
          {!esReto && <div className="mb-10 text-center lg:hidden">
            <Image src="/academy-stacked-color.png" alt="Socias Digitales Academy" width={720} height={480} sizes="(min-width: 1024px) 208px, 176px" loading="eager" className="mx-auto h-auto w-44 object-contain" />
          </div>}

          <div className="mb-8">
            <p className="mb-3 font-impact text-xs font-semibold uppercase tracking-[0.16em] text-[#294A38]">{esReto ? 'Reto Diciembre' : esFarmasi ? 'Socias Farmasi' : 'Tu espacio'}</p>
            <h2 className="font-serif text-4xl leading-tight tracking-[-0.035em] text-[#171413]">Qué lindo verte <span className="italic text-[#EC9BB6]">de nuevo.</span></h2>
            <p className="mt-3 text-sm leading-6 text-[#655B56]">{esReto ? 'Ingresá con tu cuenta al Reto Diciembre. Si aún no completaste tu inscripción gratuita, te guiamos para entrar.' : esFarmasi ? 'Ingresá con tu cuenta para solicitar acceso a Socias Farmasi. Si ya está habilitado, vas directo a tus clases.' : 'Ingresá con el email que usaste al registrarte.'}</p>
          </div>

          <form method="post" onSubmit={handleLogin} onFocus={() => { void cargarCliente().catch(() => {}) }} className="space-y-5">
            <div>
              <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-[#3C332F]">Email</label>
              <input id="login-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@email.com" className="w-full rounded-xl border border-[#D8CFC8] bg-white px-4 py-3.5 text-[#171413] outline-none transition focus:border-[#294A38] focus:ring-2 focus:ring-[#294A38]/10" />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-[#3C332F]">Contraseña</label>
              <input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Tu contraseña" className="w-full rounded-xl border border-[#D8CFC8] bg-white px-4 py-3.5 text-[#171413] outline-none transition focus:border-[#294A38] focus:ring-2 focus:ring-[#294A38]/10" />
            </div>

            {error && <p role="alert" className="rounded-xl border border-[#B01B30]/20 bg-[#F4CAD8]/35 px-4 py-3 text-sm text-[#7C1D2A]">{error}</p>}

            <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#294A38] px-5 py-3.5 font-impact text-sm font-semibold text-white transition-colors hover:bg-[#203B2D] disabled:opacity-60">
              {loading ? 'Ingresando…' : esReto ? 'Ingresar al Reto' : esFarmasi ? 'Ingresar a Socias Farmasi' : 'Ingresar'}
            </button>
          </form>

          {mensaje && <p role="status" className="mt-4 rounded-xl bg-[#F4EFEA] px-4 py-3 text-sm leading-6 text-[#294A38]">{mensaje}</p>}
          <button type="button" onClick={recuperarContrasena} disabled={recuperando} className="mx-auto mt-5 block text-sm text-[#294A38] underline decoration-[#EC9BB6] underline-offset-4 disabled:opacity-60">
            {recuperando ? 'Enviando enlace…' : 'Olvidé mi contraseña'}
          </button>
          <button type="button" onClick={reenviarConfirmacion} disabled={reenviando || loading} className="mx-auto mt-3 block text-sm text-[#294A38] underline decoration-[#EC9BB6] underline-offset-4 disabled:opacity-60">{reenviando ? 'Reenviando…' : 'No me llegó el email: reenviar confirmación'}</button>
          <p className="mt-8 text-center text-sm text-[#655B56]">
            ¿Todavía no tenés cuenta? <a href={esReto?RUTA_REGISTRO_RETO_DICIEMBRE:esFarmasi ? RUTA_FARMASI : '/registro'} className="font-medium text-[#294A38] underline decoration-[#EC9BB6] underline-offset-4">Crear cuenta</a>
          </p>
          <p className="mt-3 text-center text-sm text-[#655B56]">¿Venís al Desafío? <a href="/registro/desafio" className="font-medium text-[#294A38] underline decoration-[#EC9BB6] underline-offset-4">Registrate al Desafío Socias</a></p>
          <p className="mt-5 text-center text-xs leading-5 text-[#7B716B]">¿Problemas para ingresar? Contactá a tu administradora.</p>
        </div>
      </section>
    </main>
  )
}
