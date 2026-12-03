import {autorizarCatalogoFlor} from '@/lib/catalogo-flor-auth'
import { ejecutarRetoCatalogoPublico, leerCatalogoRetoPublico, responderRetoCatalogo } from '@/lib/reto-catalogo-server'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) { if(!await autorizarCatalogoFlor())return responderRetoCatalogo({estado:'error',mensaje:'Catálogo no disponible.'},404); return ejecutarRetoCatalogoPublico(request, async () => { const r = await leerCatalogoRetoPublico(); return responderRetoCatalogo(r, r.estado === 'lista' ? 200 : 503) }) }
