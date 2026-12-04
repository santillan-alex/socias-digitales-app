import 'server-only'
import {autorizarVentasReto,ventasRetoJson} from './reto-business-sales-server'
import {leerImagenAcotada} from './class-cover-server'
import {leerPremiosReto} from './reto-prizes-server'
import {esMetaReto} from './reto-prizes'
import {idReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {esCuentaPrueba} from './test-accounts'

export async function rutaPremiosReto(request:Request,admin=false){
 try{
  const url=new URL(request.url)
  if(url.search)return ventasRetoJson({error:'Consulta no válida.'},400)
  const auth=await autorizarVentasReto(admin?'admin':'own')
  if(auth.error)return auth.error
  if(request.method==='GET')return ventasRetoJson({premios:await leerPremiosReto(auth)})
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return ventasRetoJson({error:'Solicitud no válida.'},403)
  if(auth.test)return ventasRetoJson({error:'Acceso no disponible.'},403)
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return ventasRetoJson({error:'Solicitud no válida.'},415)
  let data:Record<string,unknown>
  try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch{return ventasRetoJson({error:'Solicitud no válida.'},400)}
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!==(admin?'action,confirmed,meta,ownerId':'action,confirmed,meta')||data.confirmed!==true||!esMetaReto(data.meta)||!(data.action==='read'||admin&&data.action==='deliver'))return ventasRetoJson({error:'Confirmá la acción.'},400)
  const owner=admin?data.ownerId:auth.user.id
  if(!idReto(owner)||esCuentaPrueba(owner)||!retoExperienciaNuevaPara(owner))return ventasRetoJson({error:'Premio no disponible.'},404)
  const fresh=await autorizarVentasReto(admin?'admin':'own')
  if(fresh.error)return fresh.error
  if(fresh.user.id!==auth.user.id||fresh.admin!==auth.admin||fresh.test)return ventasRetoJson({error:'Tu sesión cambió.'},403)
  const r=await auth.db.rpc('reto_prize_action',{p_actor:auth.user.id,p_owner:owner,p_threshold:data.meta,p_action:data.action==='deliver'?'deliver':admin?'admin_read':'student_read'})
  if(r.error)return ventasRetoJson({error:'No pudimos confirmar el cambio. Volvé a cargar.'},503)
  if(r.data!=='ok')return ventasRetoJson({error:'La meta cambió o requiere revisión. Volvé a cargar.'},409)
  return ventasRetoJson({ok:true,premios:await leerPremiosReto(auth)})
 }catch{return ventasRetoJson({error:'No pudimos comprobar los premios. Volvé a intentar.'},503)}
}
