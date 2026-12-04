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
  await applyMigration(db,migration);await applyMigration(db,migration)
  await body(db)
 }finally{await db.close()}
}
const save=(db,payment,revision,state,actor=admin,session=adminSession,pairs=[pair],date=paid,linkSupplied=false,link=null)=>svc(db,'select public.guardar_reto_pedido_seguimiento($1,$2,$3,$4,$5,$6,$7::text[],$8,$9)',[actor,session,payment,revision,state,date,pairs,linkSupplied,link])
const recent=(db,ids,who=admin,session=adminSession,pairs=[pair])=>rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin($1,$2,$3::jsonb)',[who,session,JSON.stringify(ids.map(id=>({payment_id:id,pairs})))])
const history=(db)=>rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin($1,$2,null)',[admin,adminSession])
const own=(db,actor=owner,session=ownSession,pairs=[pair])=>rows(db,'select * from public.leer_reto_mis_pedidos($1,$2,$3::text[])',[actor,session,pairs])
const financial=(db)=>rows(db,'select * from public.reto_business_totals($1)',[owner])
test('actual schema: idempotent migration, immutable commercial ledger, admin-only direct statuses, exact sessions and no public table access',{skip},async()=>fixture(async db=>{
 const table='public.reto_whop_pedido_seguimiento'
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid=$1::regclass",[table]),true)
 for(const role of ['anon','authenticated','service_role']){
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,privilege]),false)
  for(const f of ['leer_reto_pedidos_seguimiento_admin(uuid,uuid,jsonb)','guardar_reto_pedido_seguimiento(uuid,uuid,text,integer,text,timestamptz,text[],boolean,text)','leer_reto_mis_pedidos(uuid,uuid,text[])','informar_reto_pago_envio(uuid,uuid,uuid,integer)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+f,'EXECUTE']),role==='service_role')
  assert.equal(await one(db,"select has_function_privilege($1,'public.reto_pedido_atribucion(text,text[])','EXECUTE')",[role]),false)
 }
 const cols=(await db.query("select column_name from information_schema.columns where table_name='reto_whop_pedido_seguimiento' order by ordinal_position")).rows.map(r=>r.column_name)
 assert.deepEqual(cols,['payment_id','estado','revision','paid_at','physical_pairs','actualizado_at','actualizado_por','enlace_pago_envio'])
 assert.equal((await save(db,direct,0,'preparando',owner,ownSession)).status,'denied')
 assert.equal((await save(db,direct,0,'preparando',admin,ownSession)).status,'denied')
 await assert.rejects(recent(db,[direct],owner,ownSession),/denied/i)
 let directRows=await recent(db,[direct]);assert.equal(directRows[0].estado,'recibido');assert.equal(directRows[0].revision,0);assert.equal(directRows[0].afiliada_nombre,null)
 const initial=await financial(db),old='2026-11-01T20:00:00.000Z'
 assert.equal((await save(db,direct,0,'preparando',admin,adminSession,[pair],old)).status,'saved')
 assert.equal((await save(db,direct,0,'enviado',admin,adminSession,[pair],old)).status,'stale')
 assert.equal((await save(db,direct,1,'preparando',admin,adminSession,[pair],old)).status,'invalid')
 assert.equal((await save(db,direct,1,'en_camino',admin,adminSession,['prod_Other:plan_Other'],old)).status,'review')
 assert.equal((await save(db,direct,1,'en_camino',admin,adminSession,[pair],old)).status,'saved')
 assert.equal((await save(db,'pay_Test',0,'preparando',admin,adminSession,['prod_ocZucfjy5TLeg:plan_WfXisau6HybsW'],old)).status,'review')
 const historial=await history(db);assert.equal(historial.length,1);assert.equal(historial[0].payment_id,direct);assert.equal(historial[0].estado,'en_camino');assert.equal(historial[0].revision,2);assert.equal(historial[0].afiliada_nombre,null)
 assert.deepEqual(await own(db),[]);assert.deepEqual(await financial(db),initial);assert.equal(await countCredits(db),0)
 await db.query('update auth.sessions set not_after=now()-interval \'1 day\' where id=$1',[adminSession])
 assert.equal((await save(db,direct,2,'entregado',admin,adminSession,[pair],old)).status,'denied')
}))
test('verified canonical import resolves exact affiliate contact and only own physical history; adverse events and collision never produce a false assignment',{skip},async()=>fixture(async db=>{
 assert.equal(await enqueue(db,'msg_Fulfillment',pay),'queued');const b=await claim(db,1);assert.equal(await complete(db,b,b.jobs[0]),'imported');assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
 const result=await financial(db),credits=await countCredits(db),student=await own(db)
 assert.equal(student.length,1);assert.equal(student[0].estado,'recibido');assert.equal(student[0].revision,0);assert.equal(student[0].producto_titulo,title)
 assert.deepEqual(Object.keys(student[0]).sort(),['actualizado_at','enlace_pago_envio','estado','fecha','id','producto_titulo','revision']);assert.doesNotMatch(JSON.stringify(student),/pay_|fixture@example|Afiliada Fixture|5411/)
 assert.deepEqual(await own(db,other,otherSession),[]);assert.deepEqual(await own(db,owner,ownSession,['prod_Other:plan_Other']),[])
 await assert.rejects(own(db,owner,otherSession),/denied/i);await assert.rejects(own(db,admin,adminSession),/denied/i)
 let a=(await recent(db,[pay]))[0];assert.equal(a.afiliada_nombre,'Afiliada Fixture');assert.equal(a.afiliada_whatsapp,'+54 9 341 1234567');assert.equal(a.bloqueado,false)
 await db.query("update public.perfiles set whatsapp='inválido' where id=$1",[owner])
 assert.equal((await recent(db,[pay]))[0].afiliada_whatsapp,'+54 11 23456789')
 await db.query("update public.perfiles set telefono=null where id=$1",[owner])
 assert.equal((await recent(db,[pay]))[0].afiliada_whatsapp,'+54 9 351 1234567')
 await db.query("update public.reto_encuesta_respuestas set respuestas='{\"whatsapp\":\"private text\"}' where usuaria_id=$1",[owner])
 assert.equal((await recent(db,[pay]))[0].afiliada_whatsapp,null)
 const collision='pay_ManualCollisionFixture'
 await db.query("insert into public.reto_whop_sales_imports(payment_id,owner_id,affiliate_id,whop_user_id,product_id,variant_id,is_test,proof_digest,review_reason,review_required_at) values($1,$2,'aff_Manual','user_SyntheticInbox',$3,$4,false,$5,'manual_collision',now())",[collision,owner,product,variant,'a'.repeat(64)])
 const collisionRow=(await recent(db,[collision]))[0];assert.equal(collisionRow.afiliada_nombre,null);assert.equal(collisionRow.bloqueado,true);assert.equal((await save(db,collision,0,'preparando')).status,'review')
 const mismatch=(await recent(db,[pay],admin,adminSession,['prod_Other:plan_Other']))[0];assert.equal(mismatch.afiliada_nombre,null);assert.equal(mismatch.bloqueado,true)
 assert.equal((await save(db,pay,0,'listo_para_retirar')).status,'saved')
 assert.equal((await own(db))[0].estado,'listo_para_retirar');assert.equal((await own(db))[0].revision,1)
 // The exact historical physical pair survives a subsequent catalog/map change.
 assert.equal((await own(db,owner,ownSession,['prod_Other:plan_Other']))[0].estado,'listo_para_retirar')
 const official='https://www.andreani.com/pago/FixtureA',replacement='https://andreani.com/pago/FixtureB'
 for(const unsafe of ['http://www.andreani.com/pago/FixtureA','https://www.andreani.com.evil.invalid/pago/a','https://another.invalid/pago/a','https://www.andreani.com/pago/a?secret=1','https://www.andreani.com/pago/a#x','https://www.andreani.com/pago/../a','https://user@www.andreani.com/pago/a']){
  assert.equal((await save(db,pay,1,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,unsafe)).status,'invalid')
 }
 assert.equal((await save(db,pay,1,'preparando',admin,adminSession,[pair],paid,true,official)).status,'invalid')
 assert.equal((await save(db,pay,1,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,official)).enlacePagoEnvio,official)
 assert.equal((await own(db))[0].enlace_pago_envio,official);assert.deepEqual(await own(db,other,otherSession),[])
 assert.equal((await recent(db,[pay]))[0].enlace_pago_envio,official)
 assert.equal((await save(db,pay,2,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,replacement)).enlacePagoEnvio,replacement)
 assert.equal((await own(db))[0].enlace_pago_envio,replacement)
 assert.equal((await save(db,pay,3,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,null)).enlacePagoEnvio,null)
 assert.equal((await save(db,pay,4,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,official)).status,'saved')
 assert.equal((await save(db,pay,5,'listo_para_retirar',admin,adminSession,[pair],paid,true,null)).enlacePagoEnvio,null)
 assert.equal((await own(db))[0].enlace_pago_envio,null);assert.equal((await own(db))[0].revision,6)
 const saleId=(await own(db))[0].id
 const informar=(who,sess,revision)=>svc(db,'select public.informar_reto_pago_envio($1,$2,$3,$4)',[who,sess,saleId,revision])
 assert.equal((await save(db,pay,6,'envio_pago_pendiente')).status,'saved')
 assert.equal((await informar(owner,ownSession,7)).status,'review') // no payment link
 assert.equal((await save(db,pay,7,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,official)).status,'saved')
 assert.equal((await informar(other,otherSession,8)).status,'denied')
 assert.equal((await informar(owner,otherSession,8)).status,'denied')
 assert.equal((await informar(admin,adminSession,8)).status,'denied')
 assert.equal((await informar(owner,ownSession,7)).status,'stale')
 const reported=await informar(owner,ownSession,8)
 assert.equal(reported.status,'saved');assert.equal(reported.id,saleId);assert.equal(reported.estado,'envio_pago_informado');assert.equal(reported.revision,9);assert.equal(reported.enlacePagoEnvio,null);assert.doesNotMatch(JSON.stringify(reported),/pay_|FixtureA/)
 assert.equal((await own(db))[0].estado,'envio_pago_informado');assert.equal((await recent(db,[pay]))[0].estado,'envio_pago_informado')
 assert.equal((await informar(owner,ownSession,8)).status,'stale')
 assert.equal((await save(db,pay,9,'envio_pago_pendiente',admin,adminSession,[pair],paid,true,official)).status,'saved')


 assert.deepEqual(await financial(db),result);assert.equal(await countCredits(db),credits)
 assert.equal(await enqueue(db,'msg_FulfillmentRefund',pay,'refund.created'),'queued')
 assert.equal((await save(db,pay,10,'entregado')).status,'review')
 assert.equal((await informar(owner,ownSession,10)).status,'review');assert.equal((await recent(db,[pay]))[0].bloqueado,true);assert.equal((await recent(db,[pay]))[0].afiliada_nombre,null);assert.equal((await recent(db,[pay]))[0].enlace_pago_envio,null)
 assert.deepEqual(await own(db),[]);assert.equal((await history(db))[0].estado,'envio_pago_pendiente');assert.equal(await countCredits(db),credits)
}))

test('private shipping receipt CAS from received or pending, exact retry, staff review gate and persistent history without changing ledger',{skip},async()=>fixture(async db=>{
 const proofMigration='20261203153000_reto_shipping_receipt.sql'
 await db.exec('create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);alter table storage.objects enable row level security')
 await applyMigration(db,proofMigration)
 assert.equal(await one(db,"select public from storage.buckets where id='reto-envio-comprobantes'"),false)
 assert.equal(Number(await one(db,"select file_size_limit from storage.buckets where id='reto-envio-comprobantes'")),3145728)
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one(db,"select has_table_privilege($1,'public.reto_whop_envio_comprobantes','SELECT')",[role]),false)
  assert.equal(await one(db,"select has_function_privilege($1,'public.leer_reto_envio_comprobante_admin(uuid,uuid,text)','EXECUTE')",[role]),role==='service_role')
 }
 assert.equal(await enqueue(db,'msg_ReceiptFixture',pay),'queued');const b=await claim(db,1);assert.equal(await complete(db,b,b.jobs[0]),'imported');assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
 const before=await financial(db),credits=await countCredits(db),saleId=(await own(db))[0].id
 const target=(actor=owner,sess=ownSession,rev=0)=>svc(db,'select public.leer_reto_envio_pago_target($1,$2,$3,$4)',[actor,sess,saleId,rev])
 const digest='a'.repeat(64),key=owner+'/'+saleId+'/1/'+digest+'.webp'
 const report=(actor=owner,sess=ownSession,rev=0,hash=digest,k=key,pairs=[pair])=>svc(db,'select public.informar_reto_pago_envio_comprobante($1,$2,$3,$4,$5,$6::text[],$7,$8)',[actor,sess,saleId,rev,paid,pairs,hash,k])
 const save2=(rev,state,revisar=false,payment=pay,pairs=[pair])=>svc(db,'select public.guardar_reto_pedido_seguimiento_v2($1,$2,$3,$4,$5,$6,$7::text[],$8,$9,$10)',[admin,adminSession,payment,rev,state,paid,pairs,false,null,revisar])
 assert.equal((await target()).status,'ready');assert.equal((await target(other,otherSession)).status,'denied');assert.equal((await target(owner,otherSession)).status,'denied')
 assert.equal((await report()).status,'proof_missing')
 assert.equal((await report(other,otherSession)).status,'invalid') // owner path does not match
 await db.query("insert into storage.objects(bucket_id,name) values('reto-envio-comprobantes',$1)",[key])
 assert.equal((await report(owner,ownSession,0,digest,key,['prod_Wrong:plan_Wrong'])).status,'review')
 const informed=await report();assert.equal(informed.status,'saved');assert.equal(informed.estado,'envio_pago_informado');assert.equal(informed.revision,1);assert.equal(informed.comprobanteDisponible,true);assert.doesNotMatch(JSON.stringify(informed),/pay_|\.webp|digest/)
 assert.deepEqual(await report(),informed);assert.equal(Number(await one(db,'select count(*) from public.reto_whop_envio_comprobantes')),1)
 assert.equal((await target()).existing_digest,digest)
 const ownv2=await rows(db,'select * from public.leer_reto_mis_pedidos_v2($1,$2,$3::text[])',[owner,ownSession,[pair]])
 assert.equal(ownv2[0].comprobante_disponible,true);assert.doesNotMatch(JSON.stringify(ownv2),/pay_|\.webp|digest|Afiliada Fixture/)
 const adminv2=await rows(db,'select * from public.leer_reto_pedidos_seguimiento_admin_v2($1,$2,$3::jsonb)',[admin,adminSession,JSON.stringify([{payment_id:pay,pairs:[pair]}])])
 assert.equal(adminv2[0].comprobante_disponible,true);assert.equal(adminv2[0].comprobante_revisado,false);assert.equal(adminv2[0].afiliada_nombre,'Afiliada Fixture')
 const lookup=(actor=admin,sess=adminSession)=>svc(db,'select public.leer_reto_envio_comprobante_admin($1,$2,$3)',[actor,sess,pay])
 assert.equal((await lookup()).key,key);assert.equal((await lookup(owner,ownSession)).status,'denied')
 assert.equal((await save2(1,'preparando')).status,'review')
 await assert.rejects(save(db,pay,1,'preparando'),/review required/i) // old client cannot skip
 assert.equal((await save2(0,'preparando',true)).status,'stale')
 assert.equal((await save2(1,'preparando',true,pay,['prod_Wrong:plan_Wrong'])).status,'review');assert.equal(await one(db,'select reviewed_at is null from public.reto_whop_envio_comprobantes'),true)
 const prepared=await save2(1,'preparando',true);assert.equal(prepared.status,'saved');assert.equal(prepared.comprobanteRevisado,true);assert.equal(prepared.comprobanteDisponible,true);assert.equal((await lookup()).key,key)
 assert.equal((await save2(2,'envio_pago_pendiente')).status,'saved')
 const newDigest='b'.repeat(64),newKey=owner+'/'+saleId+'/4/'+newDigest+'.webp'
 await db.query("insert into storage.objects(bucket_id,name) values('reto-envio-comprobantes',$1)",[newKey])
 assert.equal((await report(owner,ownSession,3,newDigest,newKey)).status,'saved');assert.equal((await lookup()).key,newKey);assert.equal(Number(await one(db,'select count(*) from public.reto_whop_envio_comprobantes')),2)
 assert.equal((await save2(4,'preparando')).status,'review')
 assert.equal((await save2(4,'preparando',true)).status,'saved')
 assert.equal((await svc(db,'select public.informar_reto_pago_envio($1,$2,$3,$4)',[owner,ownSession,saleId,5])).status,'review')
 assert.deepEqual(await financial(db),before);assert.equal(await countCredits(db),credits)
 await enqueue(db,'msg_ReceiptRefund',pay,'refund.created')
 assert.equal((await save2(5,'entregado')).status,'review')
 assert.equal((await lookup()).key,newKey) // durable operational history, admin only
}))
