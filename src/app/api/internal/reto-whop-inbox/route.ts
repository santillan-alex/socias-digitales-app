import {autorizarCronWhopReto,whopInboxWorkerHabilitado,procesarInboxWhopReto} from '@/lib/reto-whop-inbox-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=120
const reply=(status:number,value:{status:string})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export async function GET(request:Request){
 if(request.url!=='https://app.sociasdigitales.com/api/internal/reto-whop-inbox'||!whopInboxWorkerHabilitado())return reply(404,{status:'deshabilitado'})
 if(!autorizarCronWhopReto(request.headers.get('authorization')))return reply(401,{status:'denegado'})
 const result=await procesarInboxWhopReto()
 return Response.json(result,{status:result.status==='error'?503:result.status==='deshabilitado'?404:200,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
