import { ejecutarRetoCatalogoPublico, leerCatalogoRetoPublico, responderRetoCatalogo } from '@/lib/reto-catalogo-server'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) { return ejecutarRetoCatalogoPublico(request, async () => { const r = await leerCatalogoRetoPublico(); return responderRetoCatalogo(r, r.estado === 'lista' ? 200 : 503) }) }
