import { leerCatalogoGeneralPublico } from '@/lib/catalogo-general-publico-server'
import { checkoutGeneralPublicProducts } from '@/lib/whop-single-checkout-server'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}

export async function GET(request:Request){
 if(new URL(request.url).search)return Response.json({error:'Consulta no válida.'},{status:400,headers})
 const data=await leerCatalogoGeneralPublico()
 const checkoutIds=await checkoutGeneralPublicProducts(data.espejo.productos.map(p=>p.id))
 return Response.json({...data,checkoutIds},{status:data.catalogo.estado==='error'&&data.espejo.estado==='error'?503:200,headers})
}
