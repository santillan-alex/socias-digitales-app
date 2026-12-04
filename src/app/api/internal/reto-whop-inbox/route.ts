import {autorizarCronWhopReto,whopInboxWorkerHabilitado,procesarInboxWhopReto} from '@/lib/reto-whop-inbox-server'
import {reconciliarPremiosReto} from '@/lib/reto-prizes-server'
import {procesarVentaEmailReto} from '@/lib/reto-venta-email-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=120
const reply=(status:number,value:{status:string})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const path='/api/internal/reto-whop-inbox'
function cronURLValida(raw:string){
 const domains=['app.sociasdigitales.com']
 // Vercel Cron invokes the production deployment URL, which can be the
 // project's generated vercel.app hostname instead of the public domain.
 // Trust only the exact platform-provided hostnames, never a wildcard or input.
 for(const host of [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL]){
  if(typeof host==='string'&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app$/i.test(host))domains.push(host.toLowerCase())
 }
 return domains.some(host=>raw===`https://${host}${path}`)
}
export async function GET(request:Request){
 if(!cronURLValida(request.url)||!whopInboxWorkerHabilitado())return reply(404,{status:'deshabilitado'})
 if(!autorizarCronWhopReto(request.headers.get('authorization')))return reply(401,{status:'denegado'})
 const result=await procesarInboxWhopReto()
 const [premios,emails]=result.status==='lista'||result.status==='ocupado'?await Promise.all([reconciliarPremiosReto(),procesarVentaEmailReto().catch(()=>({status:'error'}))]):[null,null]
 return Response.json({...result,premios,emails},{status:result.status==='error'?503:result.status==='deshabilitado'?404:200,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
