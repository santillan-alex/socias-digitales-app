import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { leerAgendaParaPerfil } from '@/lib/agenda-access-server'

export async function GET(request?:Request) {
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    const alcance=request?new URL(request.url).searchParams.get('alcance'):null
    if(alcance!==null&&alcance!=='reto_diciembre')return NextResponse.json({error:'Calendario no disponible.'},{status:400,headers})
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return NextResponse.json({ error: 'Iniciá sesión.' }, { status: 401, headers })
    const { data: perfil, error: fallo } = await supabase.from('perfiles').select('rol,tipo_usuario,estado,desafio_socias_habilitada,socias_farmaci_habilitada').eq('id', user.id).maybeSingle()
    if (fallo || !perfil) return NextResponse.json({ error: 'No pudimos comprobar el acceso.' }, { status: 503, headers })
    const agenda=await leerAgendaParaPerfil(supabase,user,perfil,false,alcance==='reto_diciembre')
    return NextResponse.json({hitos:agenda.hitos}, { headers })
  } catch { return NextResponse.json({ error: 'No pudimos actualizar el próximo encuentro.' }, { status: 503, headers }) }
}
