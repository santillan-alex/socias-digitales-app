import { actualizarDemoEnviosFlor,consultarDemoEnviosFlor } from '@/lib/reto-envios-demo-server'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=15
const json=(body:object,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})
const mensaje=(status:number)=>status===401?'Iniciá sesión nuevamente.':status===403?'Acceso no disponible.':status===409?'La demostración cambió. Volvé a cargar.':status===503?'No pudimos consultar la demostración.':'Solicitud no válida.'
function respuesta(r:Awaited<ReturnType<typeof consultarDemoEnviosFlor>>){return r.status===200?json(r.demo,200):json({error:mensaje(r.status)},r.status)}
export async function GET(request:Request){
 const url=new URL(request.url)
 if(url.search||url.hash)return json({error:mensaje(400)},400)
 return respuesta(await consultarDemoEnviosFlor())
}
export async function POST(request:Request){
 const url=new URL(request.url)
 if(url.search||url.hash||request.headers.get('origin')!==url.origin)return json({error:mensaje(403)},403)
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')??''))return json({error:mensaje(400)},400)
 try{
  if(!request.body)return json({error:mensaje(400)},400)
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0
  try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>128){await reader.cancel();return json({error:'Solicitud demasiado grande.'},413)}chunks.push(v.value)}}finally{reader.releaseLock()}
  const raw=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  return respuesta(await actualizarDemoEnviosFlor(raw))
 }catch{return json({error:mensaje(400)},400)}
}
