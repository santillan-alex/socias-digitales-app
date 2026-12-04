import { ejecutarRetoCatalogo, prepararFotoReto, responderRetoCatalogo } from '@/lib/reto-catalogo-server'
export const runtime = 'nodejs'
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; return ejecutarRetoCatalogo(request, true, async auth => responderRetoCatalogo(await prepararFotoReto(auth, id, request))) }
import { leerFotoReto } from '@/lib/reto-catalogo-server'
export const dynamic = 'force-dynamic'
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; return ejecutarRetoCatalogo(request, false, auth => leerFotoReto(auth, id)) }
