import {descargarFormularioClienteAdmin,envioClienteJson} from '@/lib/reto-envio-cliente-link-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){if(new URL(request.url).search)return envioClienteJson({error:'No disponible.'},404);return descargarFormularioClienteAdmin((await params).id)}
