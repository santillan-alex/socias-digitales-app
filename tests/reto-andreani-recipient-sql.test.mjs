import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,enqueue,claim,complete,finish,cooldown,countCredits,simulateQuarantineReadyForIsolatedFixture,owner,product,variant,seller,client} from './fixtures/reto-whop-sql-fixture.mjs'
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const migration='20261203104723_reto_whop_order_fulfillment.sql'
const admin='00000000-0000-4000-8000-000000000083',other='00000000-0000-4000-8000-000000000084'
const adminSession='00000000-0000-4000-8000-000000000085',ownSession='00000000-0000-4000-8000-000000000086',otherSession='00000000-0000-4000-8000-000000000087'
const pair=product+':'+variant,paid='2026-12-02T20:00:00.000Z',pay='pay_FulfillmentFixture',direct='pay_DirectFixture'
const title='Cartera de prueba sin comprador'
async function rows(db,sql,args=[]){await db.exec('set role service_role');try{return (await db.query(sql,args)).rows}finally{await db.exec('reset role')}}
async function installRealHelper(db,file,name){const sql=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=sql.indexOf('create function public.'+name+'('),end=sql.indexOf('$$;',i);assert.ok(i>=0&&end>i);await db.exec(sql.slice(i,end+3))}
async function fixture(body){
 const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'})
 try{
  await simulateQuarantineReadyForIsolatedFixture(db)
  await db.exec("alter table public.perfiles add column nombre text,add column whatsapp text,add column telefono text;alter table public.reto_encuesta_respuestas add column respuestas jsonb;create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)")
  await installRealHelper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
  await installRealHelper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
  await db.query("update public.perfiles set nombre='Afiliada Fixture', whatsapp='+54 9 341 1234567',telefono='+54 11 23456789' where id=$1",[owner])
  await db.query("update public.reto_encuesta_respuestas set respuestas=$2::jsonb where usuaria_id=$1",[owner,JSON.stringify({whatsapp:'+54 9 351 1234567',pais:'Never return survey answer'})])
  await db.query("update public.whop_catalogo_public_snapshot set items=$1::jsonb where key='mujerblack'",[JSON.stringify([{productId:product,variantId:variant,title}])])
  await db.query("insert into public.perfiles(id,rol,estado,nombre) values($1,'admin','activa','Admin Fixture'),($2,'alumna','activa','Other Fixture')",[admin,other])
  await db.query("insert into auth.users values($1,'admin@example.invalid',now(),false,null),($2,'other@example.invalid',now(),false,null)",[admin,other])
  await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day'),($3,$4,now()+interval '1 day'),($5,$6,now()+interval '1 day')",[adminSession,admin,ownSession,owner,otherSession,other])
  await db.query("insert into public.reto_diciembre_membresias values($1,'aprobada')",[other])
  await db.query("insert into public.whop_single_affiliate_connections values($1,'revisada',$2,'user_Other','legacy_affiliate','aff_Other',null,2,1)",[other,seller])
  await db.query("insert into public.whop_oauth_verified_identities values($1,'user_Other','https://api.whop.com',$2,null,now()-interval '1 day',now()+interval '7 days')",[other,client])
  await applyMigration(db,migration)
  await db.exec('create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);alter table storage.objects enable row level security')
  await applyMigration(db,'20261203153000_reto_shipping_receipt.sql')
  await body(db)
 }finally{await db.close()}
}
const save=(db,payment,revision,state,actor=admin,session=adminSession,pairs=[pair],date=paid,linkSupplied=false,link=null)=>svc(db,'select public.guardar_reto_pedido_seguimiento($1,$2,$3,$4,$5,$6,$7::text[],$8,$9)',[actor,session,payment,revision,state,date,pairs,linkSupplied,link])
const recent=(db,ids,who=admin,session=adminSession,pairs=[pair])=>rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin($1,$2,$3::jsonb)',[who,session,JSON.stringify(ids.map(id=>({payment_id:id,pairs})))])
const history=(db)=>rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin($1,$2,null)',[admin,adminSession])
const own=(db,actor=owner,session=ownSession,pairs=[pair])=>rows(db,'select * from public.leer_reto_mis_pedidos($1,$2,$3::text[])',[actor,session,pairs])
const financial=(db)=>rows(db,'select * from public.reto_business_totals($1)',[owner])

const m3='20261203194500_reto_andreani_recipient_details.sql'
const datos={nombre:'Persona',apellido:'Ficticia',dni:'12345678',telefono:'+54 9 341 5550000',email:'ficticia@example.invalid',provincia:'Santa Fe',localidad:'Rosario',calle:'Calle Ejemplo',altura:'123',sinNumero:false,cp:'2000',piso:null,depto:null,indicaciones:null}
const d2={...datos,calle:'Nueva Calle Ficticia',sinNumero:true,altura:null,cp:'S2000ABC'}
const importPay=async(db,payment)=>{assert.equal(await enqueue(db,'msg_'+payment.slice(4),payment),'queued');const batch=await claim(db,1);assert.equal(await complete(db,batch,batch.jobs[0]),'imported');assert.equal(await finish(db,batch.syncLease),true);await cooldown(db);return one(db,'select sale_id from public.reto_whop_sales_imports where payment_id=$1',[payment])}
const save3=(db,o={})=>{
 let z={actor:admin,session:adminSession,role:'admin',id:pay,expected:0,state:'envio_pago_pendiente',paid,pairs:[pair],linkSupplied:false,link:null,review:false,datos:null,origin:null,digest:null,key:null,mime:null,covered:null,...o}
 return svc(db,'select public.guardar_reto_envio_datos_v3($1,$2,$3,$4,$5,$6,$7,$8::text[],$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)',[z.actor,z.session,z.role,z.id,z.expected,z.state,z.paid,z.pairs,z.linkSupplied,z.link,z.review,z.datos?JSON.stringify(z.datos):null,z.origin,z.digest,z.key,z.mime,z.covered])
}
const details=(db,id,actor=owner,session=ownSession,role='alumna',pairs=[pair])=>svc(db,'select public.leer_reto_envio_datos_detalle($1,$2,$3,$4,$5::text[])',[actor,session,role,id,pairs])
const adminProof=(db,id,actor=admin,session=adminSession)=>svc(db,'select public.leer_reto_envio_comprobante_admin_v3($1,$2,$3)',[actor,session,id])
const ownProof=(db,id,actor=owner,session=ownSession,pairs=[pair])=>svc(db,'select public.leer_reto_envio_comprobante_alumna_v3($1,$2,$3,$4::text[])',[actor,session,id,pairs])
const own3=(db,actor=owner,session=ownSession,pairs=[pair])=>rows(db,'select * from public.leer_reto_mis_pedidos_v3($1,$2,$3::text[])',[actor,session,pairs])
const recent3=(db,ids)=>rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin_v3($1,$2,$3::jsonb)',[admin,adminSession,JSON.stringify(ids.map(payment_id=>({payment_id,pairs:[pair]})))])
const stored=(db,key)=>db.query("insert into storage.objects(bucket_id,name) values('reto-envio-comprobantes',$1)",[key])
const form=(saleId,more={})=>({actor:owner,session:ownSession,role:'alumna',id:saleId,state:'envio_pago_informado',datos,origin:'manual',...more})
test('actual additive migration: immutable exact recipient and PDF evidence CAS, private access, coverage, pickup, refund and legacy proof compatibility',{skip},async()=>fixture(async db=>{
 const saleId=await importPay(db,pay)
 const legacyPay='pay_LegacyRecipient',legacySale=await importPay(db,legacyPay)
 const coveredPay='pay_CoveredRecipient',coveredSale=await importPay(db,coveredPay)
 const oldHash='a'.repeat(64),oldKey=owner+'/'+legacySale+'/1/'+oldHash+'.webp'
 await stored(db,oldKey)
 assert.equal((await svc(db,'select public.informar_reto_pago_envio_comprobante($1,$2,$3,$4,$5,$6::text[],$7,$8)',[owner,ownSession,legacySale,0,paid,[pair],oldHash,oldKey])).status,'saved')
 const before=await financial(db),credits=await countCredits(db)
 await applyMigration(db,m3)
 const table='public.reto_whop_envio_datos';assert.equal(await one(db,'select relrowsecurity from pg_class where oid=$1::regclass',[table]),true)
 assert.equal(await one(db,"select public from storage.buckets where id='reto-envio-comprobantes'"),false)
 assert.deepEqual(await one(db,"select allowed_mime_types from storage.buckets where id='reto-envio-comprobantes'"),['image/webp','application/pdf'])
 for(const role of ['anon','authenticated','service_role']){
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,privilege]),false)
  for(const f of ['leer_reto_envio_datos_detalle(uuid,uuid,text,text,text[])','guardar_reto_envio_datos_v3(uuid,uuid,text,text,integer,text,timestamptz,text[],boolean,text,boolean,jsonb,text,text,text,text,boolean)','leer_reto_envio_comprobante_admin_v3(uuid,uuid,text)','leer_reto_envio_comprobante_alumna_v3(uuid,uuid,uuid,text[])','leer_reto_mis_pedidos_v3(uuid,uuid,text[])'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+f,'EXECUTE']),role==='service_role')
 }
 assert.equal((await adminProof(db,legacyPay)).key,oldKey)
 assert.equal((await ownProof(db,legacySale)).key,oldKey)
 assert.equal((await ownProof(db,legacySale,other,otherSession)).status,'denied')
 assert.equal((await save3(db,{id:legacyPay,expected:1,state:'preparando',review:true})).status,'review') // must add recipient first
 const reused=await save3(db,form(legacySale,{expected:1}))
 assert.equal(reused.status,'saved');assert.equal(reused.envioRevision,2);assert.equal(reused.comprobanteDisponible,true);assert.equal(reused.comprobanteRevisado,false)
 assert.deepEqual(await adminProof(db,legacyPay),{status:'ready',key:oldKey,digest:oldHash,mime:'image/webp'})
 assert.equal((await save3(db,{id:legacyPay,expected:2,state:'preparando',review:true})).status,'saved')
 assert.equal((await save3(db,form(legacySale,{expected:3,datos:d2}))).status,'review')
 assert.equal((await save3(db,{id:legacyPay,expected:3,state:'envio_pago_pendiente'})).status,'saved')
 const staleHash='c'.repeat(64),staleKey=owner+'/'+legacySale+'/5/'+staleHash+'.webp'
 await stored(db,staleKey)
 await assert.rejects(svc(db,'select public.informar_reto_pago_envio_comprobante($1,$2,$3,$4,$5,$6::text[],$7,$8)',[owner,ownSession,legacySale,4,paid,[pair],staleHash,staleKey]),/shipping details must be reported together/i)
 assert.equal(await one(db,'select revision from public.reto_whop_pedido_seguimiento where payment_id=$1',[legacyPay]),4)
 assert.equal(Number(await one(db,'select count(*) from public.reto_whop_envio_comprobantes where payment_id=$1',[legacyPay])),1)
 assert.equal((await adminProof(db,legacyPay)).key,oldKey)
 assert.equal((await save3(db,form(legacySale,{expected:4,datos:d2}))).comprobanteRevisado,false)
 assert.equal((await save3(db,{id:legacyPay,expected:5,state:'preparando'})).status,'review')
 assert.equal((await save3(db,{id:legacyPay,expected:5,state:'preparando',review:true})).status,'saved')

 // PDF report: only exact server-verified sale/physical payment, valid fields and receipt object.
 const digest='b'.repeat(64),key='v3/'+pay+'/1/'+digest+'.pdf'
 const report={...form(saleId),digest,key,mime:'application/pdf'}
 assert.equal((await save3(db,{...report,actor:other,session:otherSession})).status,'denied')
 assert.equal((await save3(db,{...report,session:otherSession})).status,'denied')
 assert.equal((await save3(db,{...report,covered:true})).status,'invalid')
 assert.equal((await save3(db,{...report,datos:{...datos,dni:'foo'}})).status,'invalid')
 assert.equal((await save3(db,report)).status,'invalid') // object absent
 assert.equal((await save3(db,form(saleId))).status,'review') // uncovered, proof missing
 await stored(db,key)
 assert.equal((await save3(db,{...report,pairs:['prod_Other:plan_Other']})).status,'review')
 assert.equal((await save3(db,{...report,mime:'image/webp'})).status,'invalid')
 const saved=await save3(db,report)
 assert.equal(saved.status,'saved');assert.equal(saved.revision,1);assert.equal(saved.comprobanteDisponible,true);assert.equal(saved.comprobanteRevisado,false);assert.equal(saved.envioCubierto,false)
 assert.doesNotMatch(JSON.stringify(saved),/pay_|\.pdf|ficticia@example|12345678/)
 assert.deepEqual(await save3(db,report),saved)
 assert.equal((await save3(db,{...report,datos:d2})).status,'stale')
 assert.equal(Number(await one(db,'select count(*) from public.reto_whop_envio_datos where payment_id=$1',[pay])),1)
 assert.deepEqual((await details(db,saleId)).datos,datos)
 assert.deepEqual((await details(db,pay,admin,adminSession,'admin')).datos,datos)
 assert.equal((await details(db,saleId,other,otherSession)).status,'denied')
 assert.equal((await details(db,saleId,owner,otherSession)).status,'denied')
 assert.equal((await details(db,pay,owner,ownSession,'admin')).status,'denied')
 assert.equal((await details(db,saleId,owner,ownSession,'alumna',['prod_Other:plan_Other'])).status,'denied')
 assert.deepEqual(await adminProof(db,pay),{status:'ready',key,digest,mime:'application/pdf'})
 assert.equal((await adminProof(db,pay,owner,ownSession)).status,'denied')
 assert.deepEqual(await ownProof(db,saleId),{status:'ready',key,digest,mime:'application/pdf'})
 assert.equal((await ownProof(db,saleId,other,otherSession)).status,'denied')
 assert.deepEqual(await own3(db,other,otherSession),[])
 for(const summary of [await recent3(db,[pay]),await own3(db)]){assert.doesNotMatch(JSON.stringify(summary),/ficticia@example|12345678|Calle Ejemplo|\.pdf|proof_key|digest/)}
 assert.equal((await save3(db,{expected:1,state:'preparando'})).status,'review')
 await assert.rejects(save(db,pay,1,'preparando'),/required/i)
 assert.equal((await save3(db,{expected:1,state:'preparando',review:true})).status,'saved')
 assert.equal((await save3(db,{expected:1,state:'enviado'})).status,'stale')
 assert.equal((await save3(db,{expected:2,state:'enviado'})).status,'saved')
 assert.equal((await save3(db,{expected:3,state:'en_camino',datos:d2,origin:'manual'})).status,'review')
 assert.equal((await save3(db,{expected:3,state:'entregado'})).status,'saved')

 // No-attribution orders remain Flor-only; coverage is explicit, audited, data-complete, and never credits money.
 assert.equal((await save3(db,{id:direct,covered:true})).status,'review')
 assert.equal((await save3(db,{id:direct,state:'preparando'})).status,'review')
 assert.equal((await save3(db,{id:direct,datos,origin:'manual'})).status,'saved')
 assert.equal((await save3(db,{id:direct,expected:1,state:'preparando'})).status,'review')
 const covered=await save3(db,{id:direct,expected:1,covered:true});assert.equal(covered.status,'saved');assert.equal(covered.envioCubierto,true);assert.equal(covered.comprobanteDisponible,false)
 const audit=(await db.query('select sale_id,owner_id,actor_id,actor_role,cubierto_por,cubierto_at is not null as audited from public.reto_whop_envio_datos where payment_id=$1 order by revision desc limit 1',[direct])).rows[0]
 assert.deepEqual(audit,{sale_id:null,owner_id:null,actor_id:admin,actor_role:'admin',cubierto_por:admin,audited:true})
 assert.equal((await save3(db,{id:direct,expected:2,covered:false})).status,'saved')
 assert.equal((await save3(db,{id:direct,expected:3,state:'preparando'})).status,'review')
 assert.equal((await save3(db,{id:direct,expected:3,state:'enviado'})).status,'review')
 assert.equal((await save3(db,{id:direct,expected:3,covered:true})).status,'saved')
 assert.equal((await save3(db,{id:direct,expected:4,state:'preparando'})).status,'saved')
 assert.equal((await save3(db,{id:direct,expected:5,state:'enviado'})).status,'saved')
 assert.equal((await adminProof(db,direct)).status,'not_found')
 assert.equal((await details(db,direct,owner,ownSession,'alumna')).status,'denied')

 // Flor can explicitly declare already covered. The current owner can then submit
 // a complete correction without a fictitious payment attachment.
 assert.equal((await save3(db,{id:coveredPay,datos,origin:'manual',covered:true})).status,'saved')
 const updated=await save3(db,form(coveredSale,{expected:1,datos:d2}))
 assert.equal(updated.status,'saved');assert.equal(updated.envioCubierto,true);assert.equal(updated.comprobanteDisponible,false)
 assert.equal((await details(db,coveredSale)).cubierto,true)
 assert.deepEqual((await details(db,coveredSale)).datos,d2)
 const declarations=(await db.query('select cubierto_por,cubierto_at,actor_role from public.reto_whop_envio_datos where payment_id=$1 order by revision',[coveredPay])).rows
 assert.equal(declarations.length,2);assert.equal(declarations[0].cubierto_por,admin);assert.equal(declarations[1].cubierto_por,admin);assert.equal(declarations[0].actor_role,'admin');assert.equal(declarations[1].actor_role,'alumna');assert.deepEqual(declarations[0].cubierto_at,declarations[1].cubierto_at)
 assert.equal((await save3(db,{id:coveredPay,expected:2,state:'preparando'})).status,'saved')

 const pickup='pay_PickupRecipient'
 assert.equal((await save3(db,{id:pickup,state:'entregado'})).status,'review')
 assert.equal((await save3(db,{id:pickup,state:'listo_para_retirar'})).status,'saved')
 assert.equal((await save3(db,{id:pickup,expected:1,state:'entregado'})).status,'saved')
 assert.equal((await save3(db,{id:'pay_TestRecipient',pairs:['prod_ocZucfjy5TLeg:plan_WfXisau6HybsW'],datos,origin:'manual',covered:true})).status,'review')
 assert.deepEqual(await financial(db),before);assert.equal(await countCredits(db),credits)
 assert.equal(await enqueue(db,'msg_RecipientRefund',pay,'refund.created'),'queued')
 assert.equal((await save3(db,{expected:4,state:'incidencia'})).status,'review')
 assert.equal((await details(db,saleId)).status,'denied')
 assert.equal((await ownProof(db,saleId)).status,'denied')
 assert.equal((await adminProof(db,pay)).key,key) // history remains available to admin
 assert.equal(await countCredits(db),credits) // provider refund quarantine, not a shipping ledger write
 await db.query("update auth.sessions set not_after=now()-interval '1 day' where id=$1",[adminSession])
 assert.equal((await adminProof(db,pay)).status,'denied')
}))

test('explicit recipient selection CAS, seller operational lifecycle, client and historical proof unchanged',{skip},async()=>fixture(async db=>{
 const saleId=await importPay(db,pay),cpay='pay_ClientMode',csale=await importPay(db,cpay),hpay='pay_HistoricalMode',hsale=await importPay(db,hpay)
 await applyMigration(db,m3)
 const oldHash='a'.repeat(64),oldKey=owner+'/'+hsale+'/1/'+oldHash+'.webp'
 await stored(db,oldKey)
 assert.equal((await svc(db,'select public.informar_reto_pago_envio_comprobante($1,$2,$3,$4,$5,$6::text[],$7,$8)',[owner,ownSession,hsale,0,paid,[pair],oldHash,oldKey])).status,'saved')
 await applyMigration(db,'20261204081500_reto_envio_modalidad.sql')
 const choose=(id,expected,mode,actor=owner,sess=ownSession,pairs=[pair])=>svc(db,'select public.elegir_reto_envio_modalidad($1,$2,$3,$4,$5,$6,$7::text[])',[actor,sess,id,expected,mode,paid,pairs])
 const before=await financial(db),credits=await countCredits(db)
 const table='public.reto_whop_pedido_seguimiento';assert.equal(await one(db,'select relrowsecurity from pg_class where oid=$1::regclass',[table]),true)
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,'UPDATE']),false)
  assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.elegir_reto_envio_modalidad(uuid,uuid,uuid,integer,text,timestamptz,text[])','EXECUTE']),role==='service_role')
 }
 assert.equal((await choose(saleId,0,'vendedora',other,otherSession)).status,'denied')
 assert.equal((await choose(saleId,0,'vendedora',owner,otherSession)).status,'denied')
 assert.equal((await choose(saleId,0,'vendedora',owner,ownSession,['prod_Other:plan_Other'])).status,'review')
 const pending=await save3(db,{state:'envio_pago_pendiente',linkSupplied:true,link:'https://andreani.com/pago/fixture'})
 assert.equal(pending.status,'saved')
 assert.equal((await choose(saleId,0,'vendedora')).status,'stale')
 const chosen=await choose(saleId,1,'vendedora')
 assert.equal(chosen.status,'saved');assert.equal(chosen.estado,'recibido');assert.equal(chosen.enlacePagoEnvio,null);assert.equal(chosen.revision,2);assert.equal(chosen.modalidad,'vendedora');assert.equal(chosen.comprobanteDisponible,false)
 assert.deepEqual(await choose(saleId,1,'vendedora'),chosen)
 assert.equal((await choose(saleId,2,'clienta')).status,'stale')
 assert.equal((await save3(db,{id:pay,expected:2,state:'envio_pago_pendiente'})).status,'review')
 assert.equal((await save3(db,form(saleId,{expected:2}))).status,'review')
 assert.equal((await save3(db,{id:pay,expected:2,state:'enviado'})).status,'review')
 assert.equal((await save3(db,{id:pay,expected:2,state:'preparando'})).status,'saved')
 assert.equal((await save3(db,{id:pay,expected:3,state:'enviado'})).status,'saved')
 assert.equal((await save3(db,{id:pay,expected:4,state:'en_camino'})).status,'saved')
 assert.equal((await save3(db,{id:pay,expected:5,state:'entregado'})).status,'saved')
 assert.deepEqual((await rows(db,'select envio_modalidad from public.leer_reto_mis_pedidos_v4($1,$2,$3::text[]) where id=$4',[owner,ownSession,[pair],saleId])).map(x=>x.envio_modalidad),['vendedora'])
 assert.equal((await choose(csale,0,'clienta')).status,'saved')
 assert.equal((await save3(db,{id:cpay,expected:1,state:'preparando'})).status,'review')
 assert.equal((await choose(hsale,1,'vendedora')).status,'review')
 const historical=await choose(hsale,1,'clienta');assert.equal(historical.status,'saved');assert.equal(historical.estado,'envio_pago_informado');assert.equal(historical.comprobanteDisponible,true);assert.equal((await adminProof(db,hpay)).key,oldKey)
 assert.equal(await countCredits(db),credits);assert.deepEqual(await financial(db),before)
}))
