import {NextResponse} from 'next/server'
import {guardarVersionEncuestaReto,leerAdminEncuestaReto} from '@/lib/reto-encuesta-server'
import {csvEncuestaReto} from '@/lib/reto-encuesta'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers})
export async function GET(request:Request){
 try{
  const r=await leerAdminEncuestaReto();if(r.status!==200)return json({error:'No pudimos cargar la encuesta del Reto.'},r.status)
  const q=new URL(request.url).searchParams
  if(q.get('formato')!=='csv')return json(r)
  const version=q.get('version'),estado=q.get('estado')??'todas'
  if(version!==null&&!/^[1-9][0-9]{0,8}$/.test(version)||!['todas','completa','en_curso'].includes(estado))return json({error:'Filtro no válido.'},400)
  const filas=r.filas.filter(f=>(version===null||f.version===Number(version))&&(estado==='todas'||(estado==='completa')===Boolean(f.completadoAt)))
  const preguntas=[...new Set(r.versiones.filter(v=>version===null||v.version===Number(version)).flatMap(v=>v.definicion.preguntas.map(p=>p.id)))]
  const csv=[csvEncuestaReto(['Nombre','Versión','Estado','Completada',...preguntas]),...filas.map(f=>csvEncuestaReto([f.respuestas.nombre??f.nombre,f.version,f.completadoAt?'Completa':'En curso',f.completadoAt,...preguntas.map(id=>f.omitidas.includes(id)?'Prefiere no responder':f.respuestas[id])]))].join('\r\n')
  return new Response('\uFEFF'+csv,{status:200,headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="encuesta-reto-diciembre.csv"'}})
 }catch{return json({error:'No pudimos cargar la encuesta del Reto.'},503)}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||new URL(request.url).search)return json({error:'Solicitud no permitida.'},403)
 let body:unknown;try{const raw=await request.text();if(raw.length>64000)return json({error:'El formulario es demasiado largo.'},413);body=JSON.parse(raw)}catch{return json({error:'Revisá el formulario.'},400)}
 try{const r=await guardarVersionEncuestaReto(body);return json(r,r.status)}catch{return json({error:'No pudimos confirmar el cambio. Actualizá antes de reintentar.'},503)}
}
