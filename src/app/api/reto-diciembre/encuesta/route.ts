import {NextResponse} from 'next/server'
import {guardarMiEncuestaReto,leerMiEncuestaReto} from '@/lib/reto-encuesta-server'
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export async function GET(){try{const r=await leerMiEncuestaReto();return json(r,r.status)}catch{return json({error:'No pudimos cargar tu encuesta.'},503)}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin||new URL(request.url).search)return json({error:'Solicitud no permitida.'},403)
 let body:unknown;try{const text=await request.text();if(text.length>12000)return json({error:'La respuesta es demasiado larga.'},413);body=JSON.parse(text)}catch{return json({error:'Revisá tu respuesta.'},400)}
 try{const r=await guardarMiEncuestaReto(body);return json(r,r.status)}catch{return json({error:'No pudimos confirmar el guardado. Actualizá antes de reintentar.'},503)}
}
