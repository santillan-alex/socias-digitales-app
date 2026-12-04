import {whopJson} from '@/lib/whop-connection-server'
import {consultarDiagnosticoPiloto} from '@/lib/whop-affiliate-pilot-diagnostic-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function POST(request:Request){
 if(new URL(request.url).search||request.headers.get('origin')!==new URL(request.url).origin||request.body!==null)return whopJson({estado:'invalido'},403)
 const r=await consultarDiagnosticoPiloto(request)
 return whopJson(r.body,r.status)
}
