import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient,isAdminSupabaseConfigured } from '@/lib/supabase/admin'
import { permisoResultados } from '@/lib/results-server'
import { esCuentaPrueba } from '@/lib/test-accounts'
import { rankingSalesEnabled,rankingSalesOpen,readRankingCommand,rankingOrder,validCandidate,RANKING_START,RANKING_END } from '@/lib/ranking-december'

const headers={'Cache-Control':'private, no-store'}
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers})
async function authorized() {
  if (!rankingSalesEnabled(process.env.SOCIAS_RANKING_SALES_ENABLED)) return {error:json({error:'No disponible.'},404)}
  const supabase=await createClient()
  const {data:{user},error}=await supabase.auth.getUser()
  if(error||!user) return {error:json({error:'Iniciá sesión.'},401)}
  if(esCuentaPrueba(user.id)) return {error:json({error:'Acceso no disponible.'},403)}
  const permiso=await permisoResultados(supabase,user.id)
  if(permiso.error) return {error:json({error:'No pudimos comprobar el acceso.'},503)}
  if(!permiso.permitido) return {error:json({error:'Acceso no disponible.'},403)}
  if (permiso.admin) {
    const {data:perfil,error:fallo}=await supabase.from('perfiles').select('estado').eq('id',user.id).maybeSingle()
    if(fallo||perfil?.estado!=='activa') return {error:json({error:'No pudimos comprobar el acceso.'},403)}
  }
  if(!isAdminSupabaseConfigured()) return {error:json({error:'Servicio no disponible.'},503)}
  return {user,admin:permiso.admin,db:createAdminClient()}
}
export async function GET() {
  try {
    const auth=await authorized()
    if(auth.error) return auth.error
    const {db,user,admin}=auth
    const {data:policy,error:policyError}=await db.from('ranking_december_policy').select('points_per_usd_hundredths').eq('id','2026-12').maybeSingle()
    if(policyError) return json({error:'No pudimos leer el ranking.'},503)
    const base=db.from('ranking_december_sales').select('id,owner_id,net_minor,state',{count:'exact'}).order('submitted_at',{ascending:false}).limit(1000)
    const {data:sales,error:salesError,count}=await (admin?base:base.eq('owner_id',user.id))
    if(salesError||count===null||count>(sales?.length??0)) return json({error:'No pudimos leer el historial completo.'},503)
    const {data:totals,error:totalsError,count:totalCount}=await db.rpc('ranking_december_totals',{}, {count:'exact'}).limit(1000)
    if(totalsError||totalCount===null||totalCount>(totals?.length??0)) return json({error:'No pudimos leer la clasificación completa.'},503)
    const order=rankingOrder((totals??[]).filter((r:{owner_id:string})=>!esCuentaPrueba(r.owner_id)))
    if(!order)return json({error:'No pudimos comprobar la clasificación.'},503)
    let candidates:unknown[]=[]
    if(!admin&&policy&&rankingSalesOpen()) {
      const {data,error,count:resultsCount}=await db.from('resultados').select('id,alumna_id,mes,estado,monto,archivo_url,created_at',{count:'exact'}).eq('alumna_id',user.id).eq('mes','Diciembre 2026').eq('estado','aprobado').gte('created_at',RANKING_START).lt('created_at',RANKING_END).limit(1000)
      if(error||resultsCount===null||resultsCount>(data?.length??0)) return json({error:'No pudimos leer tus comprobantes.'},503)
      candidates=(data??[]).flatMap(r=> { const item=validCandidate(r,user.id);return item&&!(sales??[]).some(s=>s.id===item.id)?[item]:[] })
    }
    return json({admin,rate:policy?.points_per_usd_hundredths??null,open:rankingSalesOpen(),sales:(sales??[]).filter(s=>!esCuentaPrueba(s.owner_id)).map(({owner_id,...sale})=>admin?{owner_id,...sale}:sale),candidates,ranking:admin?order:order.filter(r=>r.owner_id===user.id).map(({points,position})=>({points,position}))})
  } catch { return json({error:'No pudimos cargar el ranking. Reintentá.'},503) }
}
export async function POST(request:Request) {
  try {
    if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Solicitud no válida.'},403)
    if(Number(request.headers.get('content-length')||0)>2048)return json({error:'Solicitud demasiado larga.'},413)
    const auth=await authorized()
    if(auth.error)return auth.error
    const raw=await request.text()
    if(new TextEncoder().encode(raw).length>2048)return json({error:'Solicitud demasiado larga.'},413)
    let input:unknown
    try{input=JSON.parse(raw)}catch{return json({error:'Datos no válidos.'},400)}
    const command=readRankingCommand(input,auth.admin)
    if(!command)return json({error:'Revisá la solicitud.'},400)
    const args=command.action==='configure'
      ? ['ranking_december_configure',{p_actor:auth.user.id,p_rate:command.rate}] as const
      : command.action==='submit'
      ? ['ranking_december_submit',{p_actor:auth.user.id,p_result:command.id}] as const
      : ['ranking_december_review',{p_actor:auth.user.id,p_result:command.id,p_action:command.action}] as const
    const {data,error}=await auth.db.rpc(args[0],args[1])
    if(error)return json({error:'No pudimos confirmar el cambio. Revisá el estado antes de volver a intentar.'},503)
    if(data==='denied')return json({error:'Acceso no disponible.'},403)
    if(!['configured','pending','approved','rejected','reversed'].includes(data))return json({error:'No se pudo registrar el cambio: revisá la política, el comprobante o un envío anterior.'},409)
    return json({ok:true,state:data})
  } catch { return json({error:'No pudimos confirmar el cambio. Revisá el estado antes de volver a intentar.'},503) }
}
