import {leerEspejoWhopPublico} from '@/lib/whop-public-catalog-server'
import {autorizarCatalogoFlor} from '@/lib/catalogo-flor-auth'
import {whopJson} from '@/lib/whop-connection-server'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 if(!await autorizarCatalogoFlor())return whopJson({error:'Catálogo no disponible.'},404)
 if(new URL(request.url).search)return whopJson({error:'Consulta no válida.'},400)
 const data=await leerEspejoWhopPublico();return whopJson(data,data.estado==='error'?503:200)
}
