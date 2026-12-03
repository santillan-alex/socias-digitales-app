import {leerResumenNotificacionesSoporte} from '@/lib/reto-support-notifications-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const json=(body:object,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
export async function GET(request:Request){
 try{
  if(request.method!=='GET'||new URL(request.url).search)return json({error:'Consulta no válida.'},400)
  const {status,...body}=await leerResumenNotificacionesSoporte();return json(body,status)
 }catch{return json({error:'No pudimos comprobar las notificaciones.'},503)}
}
