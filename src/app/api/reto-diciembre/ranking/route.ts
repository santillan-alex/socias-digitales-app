import {leerRankingNegocioReto} from '@/lib/reto-business-server'
import {rankingRetoNoDisponible,rankingRetoVisible,type VistaRankingRetoVisible} from '@/lib/reto-ranking-live'
export const runtime='nodejs'
export const dynamic='force-dynamic'
function json(view:VistaRankingRetoVisible,status:number){return Response.json(view,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}})}
export async function GET(request:Request){
 try{
  if(new URL(request.url).search)return json(rankingRetoNoDisponible(),400)
  const view=rankingRetoVisible(await leerRankingNegocioReto())
  return json(view,view.estado==='listo'?200:view.estado==='denegado'?403:view.estado==='deshabilitado'?404:503)
 }catch{return json(rankingRetoNoDisponible(),503)}
}
