import {iniciarConexionWhop} from '@/lib/whop-oauth-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const origin='https://app.sociasdigitales.com'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
export async function POST(request:Request){
 const url=new URL(request.url)
 if(url.origin!==origin||request.headers.get('origin')!==origin||url.search||url.hash)return Response.json({error:'No pudimos iniciar la conexión.'},{status:403,headers})
 if(request.body){const reader=request.body.getReader();try{const first=await reader.read();if(!first.done&&first.value.length){await reader.cancel();return Response.json({error:'Solicitud inválida.'},{status:400,headers})}}finally{reader.releaseLock()}}
 const result=await iniciarConexionWhop()
 return result.status===303&&result.url?new Response(null,{status:303,headers:{...headers,Location:result.url}}):Response.json({error:'No pudimos iniciar la conexión.'},{status:result.status,headers})
}
