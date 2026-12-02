import {completarConexionWhop} from '@/lib/whop-oauth-server'
import {revalidarMiConexionWhopReto} from '@/lib/whop-single-affiliate-server'
import {unstable_rethrow} from 'next/navigation'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
export async function GET(request:Request){
 const result=await completarConexionWhop(request)
 if(result.status===303&&result.url){try{await revalidarMiConexionWhopReto()}catch(e){unstable_rethrow(e)}return new Response(null,{status:303,headers:{...headers,Location:result.url}})}
 return Response.json({error:'No pudimos completar la conexión. Volvé a tu catálogo e intentá nuevamente.'},{status:result.status,headers})
}
