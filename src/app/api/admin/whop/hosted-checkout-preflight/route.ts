import {whopJson} from '@/lib/whop-connection-server'
import {verificarPreflightHosted} from '@/lib/whop-hosted-checkout-preflight-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function POST(request:Request){
 if(new URL(request.url).search||request.headers.get('origin')!==new URL(request.url).origin||request.body!==null)return whopJson({estado:'invalido'},403)
 try{const r=await verificarPreflightHosted(request);return whopJson(r.body,r.status)}catch{return whopJson({estado:'server_error',fase:'route'},503)}
}
