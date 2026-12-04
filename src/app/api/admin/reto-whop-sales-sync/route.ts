import {autorizarVentasReto,ventasRetoJson} from '@/lib/reto-business-sales-server'
import {leerImagenAcotada} from '@/lib/class-cover-server'
import {leerEstadoSyncWhopReto,sincronizarVentasWhopReto} from '@/lib/reto-whop-sales-sync-server'
export const runtime='nodejs'
export const maxDuration=120
export async function GET(){
 const auth=await autorizarVentasReto('admin');if('error'in auth)return auth.error
 return ventasRetoJson(await leerEstadoSyncWhopReto())
}
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return ventasRetoJson({status:'denegado'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return ventasRetoJson({status:'invalido'},415)
 const auth=await autorizarVentasReto('admin');if('error'in auth)return auth.error
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,512)))}catch{return ventasRetoJson({status:'invalido'},400)}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return ventasRetoJson({status:'invalido'},400)
 const x=raw as Record<string,unknown>,keys=Object.keys(x).sort().join(',')
 if(!(keys==='dryRun'&&x.dryRun===true||keys==='confirmed,dryRun'&&x.dryRun===false&&x.confirmed===true))return ventasRetoJson({status:'invalido'},400)
 const r=await sincronizarVentasWhopReto(x.dryRun as boolean)
 return ventasRetoJson(r,r.status==='deshabilitado'?404:r.status==='ocupado'?409:r.status==='error'?503:200)
}
