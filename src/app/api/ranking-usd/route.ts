import { autorizarRankingUsd,leerVentaUsd,leerVentasUsd,resumenVentaUsd,rankingUsdJson,normalizarPruebaUsd,digestsRankingUsd,hashReferenciaRankingUsd,coincideVentaUsd,type AuthRankingUsd } from '@/lib/ranking-usd-server'
import { RANKING_USD_BUCKET,RANKING_USD_MAX_PROOF,clavePruebaRankingUsd,validarEnvioRankingUsd,validarRevisionRankingUsd } from '@/lib/ranking-usd'
import { leerImagenAcotada,ImagenDemasiadoGrande } from '@/lib/class-cover-server'
import { origenMetricasPermitido } from '@/lib/metrics'
import { esCuentaPrueba } from '@/lib/test-accounts'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 try{
  if(new URL(request.url).search)return rankingUsdJson({error:'Consulta no válida.'},400)
  const auth=await autorizarRankingUsd();if(auth.error)return auth.error
  return rankingUsdJson({admin:auth.admin,ventas:await leerVentasUsd(auth)})
 }catch{return rankingUsdJson({error:'No pudimos comprobar el historial completo. Volvé a intentar.'},503)}
}
export async function POST(request:Request){
 try{
  if(new URL(request.url).search||!origenMetricasPermitido(request.headers.get('origin'),request.url,request.headers.get('host')))return rankingUsdJson({error:'Solicitud no válida.'},403)
  const auth=await autorizarRankingUsd();if(auth.error)return auth.error
  return auth.admin?await revisar(auth,request):await enviar(auth,request)
 }catch{return rankingUsdJson({error:'No pudimos confirmar el cambio. Comprobá el estado antes de reintentar.'},503)}
}
async function enviar(auth:AuthRankingUsd,request:Request){
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))return rankingUsdJson({error:'Enviá el formulario con el comprobante.'},415)
 let form:FormData
 try{
  const body=await leerImagenAcotada(request,RANKING_USD_MAX_PROOF+32_000)
  form=await new Request(request.url,{method:'POST',headers:{'content-type':request.headers.get('content-type')!},body:Uint8Array.from(body)}).formData()
 }catch(e){return rankingUsdJson({error:'Revisá el formulario y el tamaño del comprobante.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const fields=[...form.keys()].sort()
 if(fields.join(',')!=='commission,commission_date,id,issuer,proof,reference')return rankingUsdJson({error:'Revisá los campos de la venta.'},400)
 const submitted=validarEnvioRankingUsd(Object.fromEntries([...form.entries()].filter(([k])=>k!=='proof')))
 const proof=form.get('proof')
 if(!submitted||!proof||typeof proof==='string'||proof.size<=0||proof.size>RANKING_USD_MAX_PROOF)return rankingUsdJson({error:'Revisá la fecha, referencia, comisión USD y comprobante.'},400)
 let normalized:Buffer,referenceDigest:string,receiptDigest:string
 try{const bytes=new Uint8Array(await proof.arrayBuffer());({referenceDigest,receiptDigest}=digestsRankingUsd(submitted.issuer,submitted.reference,bytes));normalized=await normalizarPruebaUsd(bytes,proof.type)}catch{return rankingUsdJson({error:'Usá una imagen JPG, PNG o WebP válida de hasta 3 MB, con la comisión visible.'},422)}
 const key=clavePruebaRankingUsd(auth.user.id,submitted.id,receiptDigest)
 if(!key)return rankingUsdJson({error:'Datos no válidos.'},400)
 const esperado={id:submitted.id,owner_id:auth.user.id,issuer:submitted.issuer,commission_date:submitted.commission_date,claimed_usd_cents:submitted.claimed_usd_cents,reference_digest:referenceDigest,receipt_digest:receiptDigest,proof_key:key}
 const existente=await leerVentaUsd(auth,submitted.id,true)
 if(existente){
  if(!coincideVentaUsd(existente,esperado))return rankingUsdJson({error:'Este envío ya está registrado con otros datos.'},409)
  const row=resumenVentaUsd(existente)
  return row?rankingUsdJson({ok:true,venta:row}):rankingUsdJson({error:'No pudimos comprobar la venta guardada.'},503)
 }
 // Avoid storing another proof for known duplicate references/receipts.
 // The transactional RPC revalidates duplicates independently; all errors are generic.
 const [refDuplicada,pruebaDuplicada,pruebaDiciembre]=await Promise.all([
  auth.db.from('ranking_usd_commissions').select('id').eq('reference_digest',referenceDigest).maybeSingle(),
  auth.db.from('ranking_usd_commissions').select('id').eq('receipt_digest',receiptDigest).maybeSingle(),
  auth.db.from('ranking_december_sales').select('id').eq('receipt_digest',receiptDigest).maybeSingle(),
 ])
 if(refDuplicada.error||pruebaDuplicada.error||pruebaDiciembre.error)return rankingUsdJson({error:'No pudimos comprobar el comprobante. Reintentá con los mismos datos.'},503)
 if(refDuplicada.data||pruebaDuplicada.data||pruebaDiciembre.data){
  const concurrida=await leerVentaUsd(auth,submitted.id,true)
  const row=concurrida&&coincideVentaUsd(concurrida,esperado)&&resumenVentaUsd(concurrida)
  if(row)return rankingUsdJson({ok:true,venta:row})
  return rankingUsdJson({error:'Ese comprobante o referencia ya fue registrado.'},409)
 }
 const upload=await auth.db.storage.from(RANKING_USD_BUCKET).upload(key,normalized,{contentType:'image/webp',cacheControl:'0',upsert:false})
 if(upload.error&&String((upload.error as {statusCode?:string}).statusCode)!=='409')return rankingUsdJson({error:'No pudimos guardar el comprobante. Tus datos siguen en el formulario.'},503)
 const {data,error}=await auth.db.rpc('ranking_usd_submit',{
  p_actor:auth.user.id,p_id:submitted.id,p_commission_date:submitted.commission_date,p_issuer:submitted.issuer,
  p_reference_digest:referenceDigest,p_receipt_digest:receiptDigest,p_proof_key:key,p_claimed_usd_cents:submitted.claimed_usd_cents
 })
 // Confirm the exact row, including ambiguous transport outcome; never blindly
 // remove a potentially committed proof. Unreferenced private files can be
 // cleaned later only with a verified retention job.
 const saved=await leerVentaUsd(auth,submitted.id,true)
 if(saved&&coincideVentaUsd(saved,esperado)){
  const row=resumenVentaUsd(saved);if(row)return rankingUsdJson({ok:true,venta:row})
 }
 if(error)return rankingUsdJson({error:'No pudimos confirmar el envío. Reintentá con los mismos datos.'},503)
 if(data==='denied')return rankingUsdJson({error:'Tu acceso cambió. Volvé a ingresar.'},403)
 return rankingUsdJson({error:'No pudimos registrar la venta. Revisá si el comprobante o la referencia ya fueron enviados.'},409)
}
async function revisar(auth:AuthRankingUsd,request:Request){
 if(!request.headers.get('content-type')?.startsWith('application/json'))return rankingUsdJson({error:'Solicitud no válida.'},415)
 let input:unknown
 try{const raw=await leerImagenAcotada(request,2048);input=JSON.parse(new TextDecoder().decode(raw))}catch(e){return rankingUsdJson({error:'Revisá la solicitud.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const command=validarRevisionRankingUsd(input)
 if(!command)return rankingUsdJson({error:'Confirmá la decisión y el importe verificado en USD.'},400)
 const previa=await leerVentaUsd(auth,command.id,true)
 if(!previa||esCuentaPrueba(String(previa.owner_id)))return rankingUsdJson({error:'Venta no disponible.'},404)
 if(command.action==='approved'&&(typeof previa.issuer!=='string'||command.reference===null||hashReferenciaRankingUsd(previa.issuer,command.reference)!==previa.reference_digest))
  return rankingUsdJson({error:'La referencia leída en el comprobante no coincide con la registrada. Revisá antes de aprobar.'},409)
 const {data,error}=await auth.db.rpc('ranking_usd_review',{p_actor:auth.user.id,p_id:command.id,p_action:command.action,p_verified_usd_cents:command.verified})
 const saved=await leerVentaUsd(auth,command.id)
 const row=saved&&resumenVentaUsd(saved)
 if(row&&row.state===command.action&&(command.verified===null||row.verified_usd_cents===command.verified))return rankingUsdJson({ok:true,venta:row})
 if(error)return rankingUsdJson({error:'No pudimos confirmar la revisión. Actualizá antes de repetir.'},503)
 return rankingUsdJson({error:data==='denied'?'El acceso cambió.':'La venta cambió o requiere revisión.'},data==='denied'?403:409)
}
