import {autorizarCronWhopReto} from '@/lib/reto-whop-inbox-server'
import {ejecutarRetencionFormularioCliente,retencionFormularioClienteHabilitada,envioClienteJson} from '@/lib/reto-envio-cliente-link-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=120
const path='/api/internal/reto-envio-cliente-retention'
function cronURLValida(raw:string){
 const domains=['app.sociasdigitales.com']
 for(const host of [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL]){
  if(typeof host==='string'&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app$/i.test(host))domains.push(host.toLowerCase())
 }
 return domains.some(host=>raw===`https://${host}${path}`)
}
export async function GET(request:Request){
 if(!cronURLValida(request.url)||!retencionFormularioClienteHabilitada())return envioClienteJson({status:'disabled'},404)
 if(!autorizarCronWhopReto(request.headers.get('authorization')))return envioClienteJson({status:'denied'},401)
 const r=await ejecutarRetencionFormularioCliente();return envioClienteJson(r,r.status==='error'?503:r.status==='disabled'?404:200)
}
