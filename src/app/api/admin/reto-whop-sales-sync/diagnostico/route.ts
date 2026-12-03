import {autorizarVentasReto,ventasRetoJson} from '@/lib/reto-business-sales-server'
import {diagnosticarComisionesPilotoWhopReto} from '@/lib/reto-whop-sales-provider'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60

// Read-only scalar diagnostic. Never accepts IDs, decides attribution or
// writes to the ledger; the provider helper reads only the two pilot IDs.
export async function GET(request:Request){
 const auth=await autorizarVentasReto('admin')
 if('error'in auth)return auth.error
 if(new URL(request.url).search)return ventasRetoJson({estado:'invalido'},400)
 const r=await diagnosticarComisionesPilotoWhopReto()
 return ventasRetoJson(r,r.estado==='deshabilitado'?404:r.estado==='denegado'?403:r.estado==='error'||r.estado==='incompleto'?503:200)
}
