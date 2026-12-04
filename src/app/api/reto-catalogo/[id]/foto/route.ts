import { ejecutarRetoCatalogoPublico, leerFotoRetoPublica } from '@/lib/reto-catalogo-server'
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; return ejecutarRetoCatalogoPublico(request, () => leerFotoRetoPublica(id)) }
