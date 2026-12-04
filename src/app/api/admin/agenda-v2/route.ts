import { NextResponse } from 'next/server'
import { autorizarAdmin } from '@/lib/admin-auth'
import { validarColeccionAgenda } from '@/lib/agenda-management'
import { agendaV2Enabled, ConflictoAgenda, guardarAgendaV2, leerAgendaV2 } from '@/lib/agenda-store'

const headers = { 'Cache-Control': 'private, no-store' }
export async function GET() {
  if(!agendaV2Enabled())return NextResponse.json({error:"Agenda v2 no habilitada."},{status:404,headers})
  const auth = await autorizarAdmin()
  if (auth.error) return auth.error
  try { return NextResponse.json(await leerAgendaV2(), { headers }) }
  catch(error) { return NextResponse.json({ error:error instanceof ConflictoAgenda?error.message:'No pudimos cargar la agenda. Volvé a intentar.' }, { status:error instanceof ConflictoAgenda?409:503,headers }) }
}
export async function PUT(request: Request) {
  if(!agendaV2Enabled())return NextResponse.json({error:"Agenda v2 no habilitada."},{status:404,headers})
  try {
    const auth = await autorizarAdmin(request,128*1024)
    if (auth.error) return auth.error
    if (Number(request.headers.get('content-length') || 0) > 128 * 1024) return NextResponse.json({ error: 'La agenda es demasiado larga.' }, { status: 413, headers })
    const raw = await request.text()
    if (new TextEncoder().encode(raw).length > 128 * 1024) return NextResponse.json({ error: 'El encuentro es demasiado largo.' }, { status: 413 })
    let x, hitos
    try {
      x = JSON.parse(raw)
      if (!x || Object.keys(x).some(k => !['hitos', 'revision'].includes(k)) ||
          (typeof x.revision !== 'string' || x.revision.length > 260)) throw new Error('Recargá y revisá el encuentro.')
      hitos = validarColeccionAgenda(x.hitos)
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Revisá el encuentro.' }, { status: 400 })
    }
    return NextResponse.json(await guardarAgendaV2(hitos, x.revision, auth.user.id), { headers })
  } catch (error) {
    return NextResponse.json({ error: error instanceof ConflictoAgenda ? error.message : 'No pudimos guardar. Recargá la agenda para comprobar el estado antes de reintentar.' }, { status: error instanceof ConflictoAgenda ? 409 : 503, headers })
  }
}
