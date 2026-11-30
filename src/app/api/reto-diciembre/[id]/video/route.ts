import {NextResponse} from 'next/server'
import {estadoRetoDiciembre,claveVideoReto} from '@/lib/reto-diciembre-server'
import {createAdminClient} from '@/lib/supabase/admin'
import {esUuid} from '@/lib/class-management'
import {firmarVideoReto,r2Configurado} from '@/lib/r2-upload'
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
export async function GET(_request:Request,context:{params:Promise<{id:string}>}){
 try{
  const {id}=await context.params
  if(!esUuid(id))return json({error:'Clase no disponible.'},404)
  const {estado}=await estadoRetoDiciembre()
  if(estado!=='aprobada')return json({error:'Tu acceso al Reto no está habilitado.'},403)
  const {data,error}=await createAdminClient().from('reto_diciembre_clases').select('id,activo,video_key').eq('id',id).eq('activo',true).maybeSingle()
  if(error||!data||!claveVideoReto(id,data.video_key))return json({error:'Clase no disponible.'},404)
  if(!r2Configurado())return json({error:'Reproducción no disponible.'},503)
  return json({url:firmarVideoReto(data.video_key),expiresIn:300})
 }catch{return json({error:'No pudimos comprobar la clase.'},503)}
}
