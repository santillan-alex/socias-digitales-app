import {WHOP_RETO_WEBHOOK_URL,leerCuerpoWebhookWhop,verificarEventoWhopReto} from '@/lib/reto-whop-inbox-verifier'
import {whopInboxHabilitado,guardarEventoWhopReto} from '@/lib/reto-whop-inbox-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=10
const reply=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export async function POST(request:Request){
 // No browser authorization or request-body logging: only this canonical
 // production target and Whop's signature can reach the private inbox.
 if(request.url!==WHOP_RETO_WEBHOOK_URL||!whopInboxHabilitado())return reply(404)
 const raw=await leerCuerpoWebhookWhop(request);if(!raw)return reply(400)
 const result=verificarEventoWhopReto(raw,request.headers,process.env.WHOP_WEBHOOK_SECRET)
 if(result.status==='invalid_signature')return reply(401)
 if(result.status==='wrong_merchant')return reply(403)
 if(result.status==='unsupported')return reply(204)
 if(result.status!=='verified')return reply(400)
 const stored=await guardarEventoWhopReto(result.event)
 if(stored==='queued'||stored==='duplicate'||stored==='unmatched')return reply(204)
 if(stored==='conflict')return reply(409)
 return reply(503)
}
