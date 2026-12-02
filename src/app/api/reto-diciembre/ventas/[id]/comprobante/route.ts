import {autorizarVentasReto,abrirPruebaReto,ventasRetoJson} from '@/lib/reto-business-sales-server'
import {idReto} from '@/lib/reto-catalogo'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request,ctx:{params:Promise<{id:string}>}){try{const {id}=await ctx.params;if(new URL(request.url).search||!idReto(id))return ventasRetoJson({error:'Comprobante no disponible.'},404);const auth=await autorizarVentasReto('proof');return auth.error?auth.error:await abrirPruebaReto(auth,id)}catch{return ventasRetoJson({error:'No pudimos abrir el comprobante.'},503)}}
