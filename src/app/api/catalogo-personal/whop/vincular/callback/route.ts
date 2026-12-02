import {completarOAuthOwner} from '@/lib/whop-oauth-owner-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=45
export async function GET(request:Request){
 const url=new URL(request.url)
 if(url.origin!=='https://app.sociasdigitales.com')return new Response(null,{status:404})
 const ok=await completarOAuthOwner(url)
 return new Response(null,{status:303,headers:{Location:'/afiliadas/catalogo-personal?conexion='+(ok?'comprobada':'no-confirmada'),'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
}
