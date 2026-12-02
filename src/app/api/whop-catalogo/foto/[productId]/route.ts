import {servirFotoSocias} from '@/lib/whop-photo-fallback-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request,{params}:{params:Promise<{productId:string}>}){
 if(new URL(request.url).search)return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}})
 const {productId}=await params
 return servirFotoSocias(productId)
}
