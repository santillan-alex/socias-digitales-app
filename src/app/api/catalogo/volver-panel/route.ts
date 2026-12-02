import { aliasCatalogoPersonal } from '@/lib/catalogo-personal'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Keep a guest in the exact public catalogue; this input can never select a
// protected page, another origin, a query string or a fragment as its fallback.
function catalogoDeOrigen(url: URL) {
  const destinos = url.searchParams.getAll('desde')
  const origen = destinos.length === 1 ? destinos[0] : null
  const alias = origen?.match(/^\/catalogo\/([a-z]+(?:-[a-z]+)*)$/)?.[1]
  return alias && aliasCatalogoPersonal(alias) ? `/catalogo/${alias}` : '/catalogo'
}

export async function GET(request: Request) {
  const origen = catalogoDeOrigen(new URL(request.url))
  let destino = origen
  try {
    // Verify the current session (not just an untrusted stored session). /inicio
    // already chooses the right role, Reto cohort and welcome/access workflow.
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (!error && user && !user.is_anonymous) destino = '/inicio'
  } catch {
    // If a session can't be verified, public shopping must remain available.
  }
  return new Response(null, {
    status: 303,
    headers: { Location: destino, 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie', 'Referrer-Policy': 'no-referrer' },
  })
}
