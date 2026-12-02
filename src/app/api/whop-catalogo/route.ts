import {leerEspejoWhopPublico} from '@/lib/whop-public-catalog-server'
import {whopJson} from '@/lib/whop-connection-server'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 if(new URL(request.url).search)return whopJson({error:'Consulta no válida.'},400)
 const data=await leerEspejoWhopPublico();return whopJson(data,data.estado==='error'?503:200)
}
