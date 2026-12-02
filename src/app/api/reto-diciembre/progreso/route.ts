import {registrarProgresoReto} from '@/lib/reto-learning-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
const json=(body:object,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export async function POST(request:Request){
 const url=new URL(request.url)
 if(!request.headers.get('origin')||request.headers.get('origin')!==url.origin||url.search||url.hash)return json({error:'Solicitud no válida.'},403)
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')??''))return json({error:'Solicitud no válida.'},400)
 try{
  if(!request.body)return json({error:'Solicitud no válida.'},400)
  const reader=request.body.getReader();let size=0;const parts:Uint8Array[]=[]
  try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>128){await reader.cancel();return json({error:'Solicitud demasiado grande.'},413)}parts.push(r.value)}}finally{reader.releaseLock()}
  const body=JSON.parse(Buffer.concat(parts).toString('utf8'))
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!Object.hasOwn(body,'claseId'))return json({error:'Solicitud no válida.'},400)
  const result=await registrarProgresoReto(body.claseId)
  return result.status===200?json({claseId:result.claseId,completada:true},200):json({error:'No pudimos guardar tu avance. Volvé a intentarlo.'},result.status)
 }catch{return json({error:'No pudimos guardar tu avance.'},400)}
}
