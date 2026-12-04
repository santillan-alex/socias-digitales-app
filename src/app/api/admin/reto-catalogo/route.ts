import { ejecutarRetoCatalogo, guardarProductoReto, leerCatalogoReto, leerJsonRetoCatalogo, responderRetoCatalogo } from '@/lib/reto-catalogo-server'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) { return ejecutarRetoCatalogo(request, false, async auth => { const r = await leerCatalogoReto(auth); return responderRetoCatalogo(r, r.estado === 'lista' ? 200 : 503) }) }
export async function POST(request: Request) { return ejecutarRetoCatalogo(request, true, async auth => responderRetoCatalogo({ producto: await guardarProductoReto(auth, await leerJsonRetoCatalogo(request)) })) }
