import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { agendaV2Enabled, leerAgendaVisible } from '@/lib/agenda-store'
import { hitosParaAlumna } from '@/lib/agenda-management'

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return NextResponse.json({ error: 'Iniciá sesión.' }, { status: 401, headers })
    const { data: perfil, error: fallo } = await supabase.from('perfiles').select('rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada').eq('id', user.id).maybeSingle()
    if (fallo || !perfil) return NextResponse.json({ error: 'No pudimos comprobar el acceso.' }, { status: 503, headers })
    if (perfil.rol === 'admin' || perfil.estado !== 'activa' || !(perfil.tipo_usuario === 'socia' || perfil.desafio_socias_habilitada === true || (agendaV2Enabled() && perfil.socias_farmaci_habilitada === true)))
      return NextResponse.json({ hitos: [] }, { headers })
    const { hitos } = await leerAgendaVisible()
    return NextResponse.json({ hitos: hitosParaAlumna(hitos, perfil) }, { headers })
  } catch { return NextResponse.json({ error: 'No pudimos actualizar el próximo encuentro.' }, { status: 503, headers }) }
}
