import { autorizarRankingUsd,abrirPruebaUsd,rankingUsdJson } from '@/lib/ranking-usd-server'
import { UUID_RESULTADO } from '@/lib/results'
export const dynamic='force-dynamic'
export async function GET(request:Request,ctx:{params:Promise<{id:string}>}){
 try{
  const {id}=await ctx.params
  if(new URL(request.url).search||!UUID_RESULTADO.test(id))return rankingUsdJson({error:'Comprobante no disponible.'},404)
  const auth=await autorizarRankingUsd();if(auth.error)return auth.error
  return await abrirPruebaUsd(auth,id.toLowerCase())
 }catch{return rankingUsdJson({error:'No pudimos abrir el comprobante.'},503)}
}
