import {revalidarMiConexionWhopReto} from '@/lib/whop-single-affiliate-server'
import {whopJson} from '@/lib/whop-connection-server'
export const runtime='nodejs'
export const maxDuration=60
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return whopJson({error:'Solicitud no válida.'},403)
 if(request.body){const reader=request.body.getReader();try{const first=await reader.read();if(!first.done&&first.value.length){await reader.cancel();return whopJson({error:'Solicitud no válida.'},400)}}finally{reader.releaseLock()}}
 const r=await revalidarMiConexionWhopReto()
 return r.status===200?whopJson({record:r.record,...(r.diagnostic?{diagnostic:r.diagnostic}:{})}):whopJson({error:'No pudimos comprobar la vinculación.'},r.status)
}
