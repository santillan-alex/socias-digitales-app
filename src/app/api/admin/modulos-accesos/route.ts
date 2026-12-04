import {NextResponse} from 'next/server'
import {autorizarAdmin} from '@/lib/admin-auth'
import {validarCambioModulo} from '@/lib/module-access-settings'
import {snapshotModulos,guardarCambioModulo,ConflictoModulo,ModuloNoEditable} from '@/lib/module-access-settings-server'
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(){
  try{const auth=await autorizarAdmin();if(auth.error)return auth.error;return json(await snapshotModulos())}
  catch{return json({error:'No pudimos comprobar la configuración. Volvé a intentar.'},503)}
}
export async function PUT(request:Request){
  try{const auth=await autorizarAdmin(request,4096);if(auth.error)return auth.error
    const raw=await request.text();if(new TextEncoder().encode(raw).length>4096)return json({error:'Solicitud demasiado grande.'},413)
    let cambio;try{cambio=validarCambioModulo(JSON.parse(raw))}catch{return json({error:'Cambio no válido.'},400)}
    if(!cambio)return json({error:'Cambio no válido.'},400)
    return json(await guardarCambioModulo(auth.user.id,cambio))
  }catch(error){return json({error:error instanceof ConflictoModulo||error instanceof ModuloNoEditable?error.message:'No pudimos confirmar el guardado. Actualizá antes de reintentar.'},error instanceof ConflictoModulo?409:error instanceof ModuloNoEditable?403:503)}
}
