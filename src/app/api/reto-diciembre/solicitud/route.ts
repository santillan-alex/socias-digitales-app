import { NextResponse } from 'next/server'
import { estadoRetoDiciembre, solicitarReto } from '@/lib/reto-diciembre-server'
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
  if(request.headers.get('origin')!==new URL(request.url).origin || new URL(request.url).search) return json({error:'Solicitud no válida.'},403)
  try {
    const actual=await estadoRetoDiciembre()
    if(actual.estado==='deshabilitado')return json({error:'El Reto todavía no está disponible.'},503)
    if(!actual.usuariaId) return json({error:'Ingresá con tu cuenta activa, correo confirmado y encuesta completa.'},403)
    if(actual.estado!=='sin_solicitud')return json({estado:actual.estado})
    const {data,error}=await solicitarReto(actual.usuariaId)
    if(error || !['pendiente','aprobada','revocada'].includes(data))return json({error:'No pudimos confirmar la solicitud. Volvé a comprobar tu acceso.'},503)
    return json({estado:data})
  }catch{return json({error:'No pudimos comprobar tu solicitud.'},503)}
}
