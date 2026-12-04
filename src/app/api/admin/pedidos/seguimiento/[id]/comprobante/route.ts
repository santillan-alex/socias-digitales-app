import {abrirComprobanteEnvioAdmin} from '@/lib/whop-pedidos-seguimiento-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request,ctx:{params:Promise<{id:string}>}){
 if(new URL(request.url).search)return Response.json({error:'Solicitud no válida.'},{status:400,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 return abrirComprobanteEnvioAdmin((await ctx.params).id)
}
