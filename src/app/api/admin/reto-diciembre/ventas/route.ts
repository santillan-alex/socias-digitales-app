import {autorizarVentasReto,leerVentasReto,ventasRetoJson} from '@/lib/reto-business-sales-server'
import {revisarVentaReto,origenVentasReto} from '@/lib/reto-business-sales-http'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request){try{if(new URL(request.url).search)return ventasRetoJson({error:'Consulta no válida.'},400);const auth=await autorizarVentasReto('admin');return auth.error?auth.error:ventasRetoJson({ventas:await leerVentasReto(auth)})}catch{return ventasRetoJson({error:'No pudimos comprobar las ventas. Volvé a intentar.'},503)}}
export async function POST(request:Request){try{if(!origenVentasReto(request))return ventasRetoJson({error:'Solicitud no válida.'},403);const auth=await autorizarVentasReto('admin');return auth.error?auth.error:await revisarVentaReto(auth,request)}catch{return ventasRetoJson({error:'No pudimos confirmar la revisión. Actualizá antes de repetir.'},503)}}
