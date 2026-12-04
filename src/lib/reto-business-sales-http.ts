import 'server-only'
import {leerImagenAcotada,ImagenDemasiadoGrande} from './class-cover-server'
import {autorizarVentasReto,ventasRetoJson,leerVentaReto,proyectarVentasReto,prepararPruebaReto,coincideEnvioReto,type AuthVentasReto} from './reto-business-sales-server'
import {hashReferenciaNegocioReto} from './reto-business-server'
import {createClient} from './supabase/server'
import {idReto} from './reto-catalogo'
import {reconciliarPremiosReto} from './reto-prizes-server'
import {validarVentaManualReto,validarRevisionNegocioReto,clavePruebaNegocioReto,RETO_BUSINESS_MAX_PROOF} from './reto-business'

export function origenVentasReto(request:Request){return !new URL(request.url).search&&request.headers.get('origin')===new URL(request.url).origin}
export async function enviarVentaReto(auth:AuthVentasReto,request:Request){
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))return ventasRetoJson({error:'Adjuntá el comprobante de la venta.'},415)
 let form:FormData
 try{const bytes=await leerImagenAcotada(request,RETO_BUSINESS_MAX_PROOF+32_000);form=await new Request(request.url,{method:'POST',headers:{'content-type':request.headers.get('content-type')!},body:Uint8Array.from(bytes)}).formData()}
 catch(e){return ventasRetoJson({error:'Revisá los datos y el tamaño del comprobante.'},e instanceof ImagenDemasiadoGrande?413:400)}
 if([...form.keys()].sort().join(',')!=='commission,commission_currency,currency,gross,id,proof,provider,reference,sale_date')return ventasRetoJson({error:'Revisá los campos de la venta.'},400)
 const fields:Record<string,unknown>=Object.fromEntries([...form.entries()].filter(([k])=>k!=='proof'))
 if(fields.commission===''&&fields.commission_currency===''){fields.commission=null;fields.commission_currency=null}
 const input=validarVentaManualReto(fields),proof=form.get('proof')
 if(!input||!proof||typeof proof==='string'||proof.size<=0||proof.size>RETO_BUSINESS_MAX_PROOF)return ventasRetoJson({error:'Revisá la fecha, plataforma, importes y comprobante.'},400)
 if(input.provider==='whop')return ventasRetoJson({error:'Las ventas de Whop se verifican automáticamente. Si no aparece, escribinos por Ayuda.'},409)
 let prepared:Awaited<ReturnType<typeof prepararPruebaReto>>
 try{prepared=await prepararPruebaReto(input.provider,input.reference,new Uint8Array(await proof.arrayBuffer()),proof.type)}catch{return ventasRetoJson({error:'Usá un comprobante JPG, PNG o WebP de hasta 3 MB, con la venta legible.'},422)}
 const key=clavePruebaNegocioReto(auth.user.id,input.id,prepared.receiptDigest)
 if(!key)return ventasRetoJson({error:'Datos no válidos.'},400)
 const expected={id:input.id,owner_id:auth.user.id,origin:'manual',is_test:auth.test,provider:input.provider,reference_digest:prepared.referenceDigest,sale_date:input.saleDate,gross_currency:input.currency,claimed_gross_minor:input.grossMinor,commission_currency:input.commissionCurrency,claimed_commission_minor:input.commissionMinor,receipt_digest:prepared.receiptDigest,proof_key:key}
 const before=await leerVentaReto(auth,input.id)
 if(before)return coincideEnvioReto(before,expected)?ventasRetoJson({ok:true,venta:(await proyectarVentasReto(auth,[before]))[0]}):ventasRetoJson({error:'Ese envío ya tiene otros datos. Actualizá el historial antes de continuar.'},409)
 const [reference,receipt]=await Promise.all([auth.db.from('reto_business_sales').select('id').eq('is_test',auth.test).eq('provider',input.provider).eq('reference_digest',prepared.referenceDigest).maybeSingle(),auth.db.from('reto_business_sales').select('id').eq('is_test',auth.test).eq('receipt_digest',prepared.receiptDigest).maybeSingle()])
 if(reference.error||receipt.error)return ventasRetoJson({error:'No pudimos comprobar el envío. Reintentá con los mismos datos.'},503)
 if(reference.data||receipt.data)return ventasRetoJson({error:'Ese comprobante o referencia ya fue registrado.'},409)
 const fresh=await autorizarVentasReto('own')
 if(fresh.error)return fresh.error
 if(fresh.user.id!==auth.user.id||fresh.test!==auth.test)return ventasRetoJson({error:'Tu sesión cambió. Volvé a ingresar.'},403)
 const uploaded=await auth.db.storage.from('resultados').upload(key,prepared.normalized,{contentType:'image/webp',cacheControl:'0',upsert:false})
 if(uploaded.error){
  if(String((uploaded.error as {statusCode?:string}).statusCode)!=='409')return ventasRetoJson({error:'No pudimos guardar el comprobante. Tus datos siguen en el formulario.'},503)
  const existing=await auth.db.storage.from('resultados').download(key)
  if(existing.error||!existing.data||existing.data.size!==prepared.normalized.length||!Buffer.from(await existing.data.arrayBuffer()).equals(prepared.normalized))return ventasRetoJson({error:'No pudimos verificar el comprobante guardado.'},409)
 }
 const r=await auth.db.rpc('reto_business_submit_manual',{p_actor:auth.user.id,p_id:input.id,p_provider:input.provider,p_reference_digest:prepared.referenceDigest,p_sale_date:input.saleDate,p_gross_currency:input.currency,p_gross_minor:input.grossMinor,p_commission_currency:input.commissionCurrency,p_commission_minor:input.commissionMinor,p_receipt_digest:prepared.receiptDigest,p_proof_key:key})
 const saved=await leerVentaReto(auth,input.id)
 if(saved&&coincideEnvioReto(saved,expected))return ventasRetoJson({ok:true,venta:(await proyectarVentasReto(auth,[saved]))[0]})
 // Never delete a proof after an ambiguous write: the transaction may commit.
 if(r.error)return ventasRetoJson({error:'No pudimos confirmar el envío. Reintentá con los mismos datos.'},503)
 return ventasRetoJson({error:r.data==='denied'?'Tu acceso cambió. Volvé a ingresar.':'La referencia o el comprobante ya están registrados.'},r.data==='denied'?403:409)
}
export async function revisarVentaReto(auth:AuthVentasReto,request:Request){
 if(!auth.admin)return ventasRetoJson({error:'Acceso no disponible.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return ventasRetoJson({error:'Solicitud no válida.'},415)
 let raw:unknown
 try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,4096)))}catch(e){return ventasRetoJson({error:'Revisá la solicitud.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const input=validarRevisionNegocioReto(raw)
 if(!input)return ventasRetoJson({error:'Confirmá la revisión externa o ingresá el motivo del rechazo.'},400)
 const before=await leerVentaReto(auth,input.id)
 if(!before||before.origin!=='manual')return ventasRetoJson({error:'Venta no disponible.'},404)
 if(input.action==='approved'&&before.provider==='whop')return ventasRetoJson({error:'Las ventas de Whop deben verificarse y sincronizarse con Whop; un comprobante no es suficiente.'},409)
 const digest=input.reference?hashReferenciaNegocioReto(String(before.provider),input.reference):null
 if(input.action==='approved'&&digest!==before.reference_digest)return ventasRetoJson({error:'La referencia no coincide con el comprobante registrado.'},409)
 const fresh=await autorizarVentasReto('admin')
 if(fresh.error)return fresh.error
 if(fresh.user.id!==auth.user.id)return ventasRetoJson({error:'Tu sesión cambió.'},403)
 const session=await createClient(),verified=await session.auth.getClaims(),claims=verified.data?.claims
 if(verified.error||claims?.sub!==auth.user.id||!idReto(claims.session_id))return ventasRetoJson({error:'No pudimos comprobar tu sesión. Volvé a ingresar.'},403)
 const result=await auth.db.rpc('reto_business_review_manual_v2',{p_actor:auth.user.id,p_session:claims.session_id,p_id:input.id,p_revision:input.revision,p_action:input.action,p_reference_digest:digest,p_gross_minor:input.grossMinor,p_commission_currency:input.commissionCurrency,p_commission_minor:input.commissionMinor,p_reason:input.reason,p_verified_external:input.verifiedExternally})
 const saved=await leerVentaReto(auth,input.id)
 if(!result.error&&result.data===input.action&&saved&&saved.state===input.action&&saved.revision===input.revision+1){
  const dto=(await proyectarVentasReto(auth,[saved]))[0]
  if((input.action!=='approved'||dto.verifiedGrossMinor===input.grossMinor&&dto.verifiedCommissionMinor===input.commissionMinor&&dto.verifiedCommissionCurrency===input.commissionCurrency)&&(input.action!=='rejected'||dto.reviewRejectionReason===input.reason)){
   if((input.action==='approved'||input.action==='reversed')&&typeof saved.owner_id==='string')await reconciliarPremiosReto(saved.owner_id)
   return ventasRetoJson({ok:true,venta:dto})
  }
 }
 if(result.error)return ventasRetoJson({error:'No pudimos confirmar la revisión. Actualizá antes de repetir.'},503)
 return ventasRetoJson({error:result.data==='proof_missing'?'El comprobante ya no está disponible.':'La venta cambió. Actualizá antes de volver a revisar.'},result.data==='denied'?403:409)
}
