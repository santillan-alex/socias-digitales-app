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
const linkMigration='20261204174000_reto_envio_cliente_link.sql',modeMigration='20261204081500_reto_envio_modalidad.sql'
const requestId='00000000-0000-4000-8000-000000000201',invite1='00000000-0000-4000-8000-000000000202',invite2='00000000-0000-4000-8000-000000000203',token1='1'.repeat(64),token2='2'.repeat(64),providerDigest='3'.repeat(64),proofDigest='4'.repeat(64),proofKey='cliente-link/'+requestId+'/'+proofDigest+'.pdf'
const mode=(db,sale,modalidad='clienta')=>svc(db,'select public.elegir_reto_envio_modalidad($1,$2,$3,0,$4,$5,$6::text[])',[owner,ownSession,sale,modalidad,paid,[pair]])
const issue=(db,sale,{actor=owner,session=ownSession,revision=1,token=token1,invite=invite1,solicitud=requestId}={})=>svc(db,'select public.emitir_reto_envio_cliente_link_v1($1,$2,$3,$4,$5,$6::text[],$7,$8,$9,$10)',[actor,session,sale,revision,paid,[pair],providerDigest,token,solicitud,invite])
const context=(db,token=token1)=>svc(db,'select public.leer_reto_envio_cliente_contexto_v1($1)',[token])
const submit=(db,{token=token1,revision=0,d=datos,k=null,dig=null,mime=null,provider=providerDigest}={})=>svc(db,'select public.guardar_reto_envio_cliente_v1($1,$2,$3,$4::text[],$5,$6::jsonb,$7,$8,$9)',[token,revision,paid,[pair],provider,d?JSON.stringify(d):null,k,dig,mime])
const priv=(db,actor,session,role,id)=>svc(db,'select public.leer_reto_envio_cliente_privado_v1($1,$2,$3,$4)',[actor,session,role,id])
const adopt=(db,{actor=admin,session=adminSession,revision=2,cover=false,key='v3/'+pay+'/2/'+proofDigest+'.pdf',confirmed=true}={})=>svc(db,'select public.adoptar_reto_envio_cliente_admin_v1($1,$2,$3,$4,1,$5,$6,$7::text[],$8,$9,$10,$11)',[actor,session,pay,requestId,revision,paid,[pair],providerDigest,confirmed,cover,key])
test('private buyer capability data-only then proof, rotation, replay and exact Flor adoption; no ledger/rank changes or direct grants',{skip},()=>fixture(async db=>{
 const sale=await importPay(db,pay),before=await financial(db),credits=await countCredits(db)
 await applyMigration(db,m3);await applyMigration(db,modeMigration);await applyMigration(db,linkMigration)
 assert.equal((await mode(db,sale)).status,'saved')
 const denied=await issue(db,sale,{actor:other,session:otherSession});assert.equal(denied.status,'denied')
 assert.equal((await issue(db,sale)).status,'ready');assert.equal((await context(db)).revision,0)
 assert.equal((await submit(db,{provider:'5'.repeat(64)})).status,'unavailable');assert.equal((await submit(db)).revision,1)
 const retry=await submit(db);assert.equal(retry.revision,1);assert.equal((await submit(db,{d:d2})).status,'stale')
 assert.equal((await context(db)).revision,1);assert.doesNotMatch(JSON.stringify(await context(db)),/Ficticia|12345678|ficticia@/)
 const ownRow=await priv(db,owner,ownSession,'alumna',sale);assert.equal(ownRow.revision,1);assert.equal(ownRow.datos,undefined);assert.equal(ownRow.paymentId,undefined);assert.equal((await priv(db,other,otherSession,'alumna',sale)).status,'empty')
 assert.equal((await priv(db,owner,ownSession,'admin',pay)).status,'denied');assert.deepEqual((await priv(db,admin,adminSession,'admin',pay)).datos,datos)
 assert.equal((await adopt(db,{revision:1,key:null})).status,'review');assert.equal((await one(db,'select estado from reto_whop_pedido_seguimiento where payment_id=$1',[pay])),'recibido')
 assert.equal((await issue(db,sale,{token:token2,invite:invite2})).status,'ready');assert.equal((await context(db,token1)).status,'unavailable');assert.equal((await context(db,token2)).revision,1)
 assert.equal((await submit(db,{token:token2,revision:1,d:null,k:proofKey,dig:proofDigest,mime:'application/pdf'})).status,'invalid');await stored(db,proofKey)
 assert.equal((await submit(db,{token:token2,revision:1,d:null,k:proofKey,dig:proofDigest,mime:'application/pdf'})).revision,2)
 assert.equal((await submit(db,{token:token2,revision:1,d:null,k:proofKey,dig:proofDigest,mime:'application/pdf'})).revision,2)
 assert.equal((await one(db,'select estado from reto_whop_pedido_seguimiento where payment_id=$1',[pay])),'recibido')
 assert.equal((await adopt(db,{actor:owner,session:ownSession})).status,'denied');assert.equal((await adopt(db,{confirmed:false})).status,'invalid');assert.equal((await adopt(db)).status,'review')
 await stored(db,'v3/'+pay+'/2/'+proofDigest+'.pdf');assert.equal((await adopt(db)).status,'adopted');assert.equal((await context(db,token2)).status,'unavailable')
 assert.equal((await one(db,'select estado from reto_whop_pedido_seguimiento where payment_id=$1',[pay])),'envio_pago_informado')
 assert.equal((await one(db,'select proof_revisado_at is null from reto_whop_envio_datos where payment_id=$1',[pay])),true)
 assert.equal((await save3(db,{id:pay,expected:2,state:'preparando'})).status,'review')
 assert.equal((await save3(db,{id:pay,expected:2,state:'preparando',review:true})).status,'saved')
 const gr=await one(db,"select has_table_privilege('anon','reto_whop_envio_cliente_solicitudes','SELECT') or has_table_privilege('authenticated','reto_whop_envio_cliente_invitaciones','SELECT') or has_table_privilege('service_role','reto_whop_envio_cliente_solicitudes','SELECT')");assert.equal(gr,false)
 const source='a'.repeat(64),otherSource='b'.repeat(64),blockedSource='c'.repeat(64)
 assert.equal(await svc(db,'select public.reservar_reto_envio_cliente_ingreso_v1($1)',[source]),true)
 await db.query("update reto_whop_envio_cliente_rate set n=20 where scope=$1",['ingress:'+source]);assert.equal(await svc(db,'select public.reservar_reto_envio_cliente_ingreso_v1($1)',[source]),false)
 assert.equal(await svc(db,'select public.reservar_reto_envio_cliente_ingreso_v1($1)',[otherSource]),true)
 await db.exec("update reto_whop_envio_cliente_rate set n=120 where scope='ingress'");assert.equal(await svc(db,'select public.reservar_reto_envio_cliente_ingreso_v1($1)',[blockedSource]),false)
 assert.equal(await one(db,'select count(*)::int from reto_whop_envio_cliente_rate where scope=$1',['ingress:'+blockedSource]),0)
 await db.exec("update reto_whop_envio_cliente_rate set window_started=statement_timestamp()-interval '2 hours' where scope like 'ingress%'")
 assert.equal(await svc(db,'select public.reservar_reto_envio_cliente_ingreso_v1($1)',[blockedSource]),true);assert.equal(await one(db,'select count(*)::int from reto_whop_envio_cliente_rate where scope=$1',['ingress:'+source]),0)
 assert.equal(await one(db,"select has_function_privilege('anon','public.reservar_reto_envio_cliente_ingreso_v1(text)','EXECUTE')"),false)
 assert.deepEqual(await financial(db),before);assert.equal(await countCredits(db),credits)
}))
test('seller mode and missing attribution blocked; expiration, revoke and exact coverage preserve payment gate',{skip},()=>fixture(async db=>{
 const sale=await importPay(db,pay),sale2=await importPay(db,'pay_SecondBuyerLinkFixture')
 await applyMigration(db,m3);await applyMigration(db,modeMigration);await applyMigration(db,linkMigration)
 assert.equal((await mode(db,sale2,'vendedora')).status,'saved');assert.equal((await issue(db,sale2)).status,'review')
 assert.equal((await mode(db,sale)).status,'saved');assert.equal((await issue(db,sale)).status,'ready')
 await db.query("update reto_whop_envio_cliente_invitaciones set emitted_at=statement_timestamp()-interval '49 hours',expires_at=statement_timestamp()-interval '1 hour' where id=$1",[invite1]);assert.equal((await context(db)).status,'unavailable')
 assert.equal((await svc(db,'select public.revocar_reto_envio_cliente_link_v1($1,$2,$3)',[other,otherSession,sale])).status,'denied')
 assert.equal((await svc(db,'select public.revocar_reto_envio_cliente_link_v1($1,$2,$3)',[owner,ownSession,sale])).status,'revoked');assert.equal((await context(db)).status,'unavailable')
 assert.equal((await issue(db,sale,{token:token2,invite:invite2})).status,'ready');assert.equal((await submit(db,{token:token2})).revision,1)
 await db.query("update reto_whop_inbox_jobs set risk_reason='refund_or_dispute' where payment_id=$1",[pay]);assert.equal((await context(db,token2)).status,'unavailable');assert.equal((await adopt(db,{revision:1,cover:true,key:null})).status,'review');await db.query('update reto_whop_inbox_jobs set risk_reason=null where payment_id=$1',[pay])
 assert.equal((await adopt(db,{revision:1,cover:true,key:null})).status,'adopted');assert.equal((await one(db,'select cubierto_por from reto_whop_envio_datos where payment_id=$1',[pay])),admin)
}))

const claimId='00000000-0000-4000-8000-000000000205',nextClaim='00000000-0000-4000-8000-000000000206'
const claimRetention=(db,c=claimId)=>svc(db,'select public.reclamar_reto_envio_cliente_retention_v1($1)',[c])
const checkRetention=(db,c=claimId,complete=false)=>svc(db,'select public.comprobar_reto_envio_cliente_retention_v1($1,$2,$3)',[requestId,c,complete])
test('30-day retention cleans only staged data and exact objects after canonical adoption verified, skips adverse risk and retries interrupted removal',{skip},()=>fixture(async db=>{
 const sale=await importPay(db,pay),before=await financial(db),credits=await countCredits(db)
 await applyMigration(db,m3);await applyMigration(db,modeMigration);await applyMigration(db,linkMigration)
 assert.equal((await mode(db,sale)).status,'saved');assert.equal((await issue(db,sale)).status,'ready')
 const canonical='v3/'+pay+'/2/'+proofDigest+'.pdf',orphan='cliente-link/'+requestId+'/'+('6'.repeat(64))+'.webp',unrelated='v3/'+pay+'/3/'+('7'.repeat(64))+'.webp'
 await stored(db,proofKey);await stored(db,canonical);await stored(db,orphan);await stored(db,unrelated)
 assert.equal((await submit(db,{k:proofKey,dig:proofDigest,mime:'application/pdf'})).revision,2);assert.equal((await adopt(db)).status,'adopted')
 assert.equal((await claimRetention(db)).status,'empty')
 await db.query("update reto_whop_envio_cliente_solicitudes set adopted_at=statement_timestamp()-interval '31 days' where id=$1",[requestId])
 await db.query("update reto_whop_inbox_jobs set risk_reason='refund_or_dispute' where payment_id=$1",[pay]);assert.equal((await claimRetention(db)).status,'empty')
 await db.query("update reto_whop_inbox_jobs set risk_reason=null where payment_id=$1",[pay])
 await db.query("update reto_whop_inbox_jobs set status='pending' where payment_id=$1",[pay]);assert.equal((await claimRetention(db)).status,'empty');await db.query("update reto_whop_inbox_jobs set status='done' where payment_id=$1",[pay])
 await db.query("delete from storage.objects where name=$1",[canonical]);assert.equal((await claimRetention(db)).status,'empty');await stored(db,canonical)
 const c=await claimRetention(db);assert.equal(c.status,'ready');assert.deepEqual(c.stageObjects,[proofKey,orphan].sort());assert.equal(c.canonicalKey,canonical);assert.doesNotMatch(JSON.stringify(c),/Ficticia|ficticia@|Calle Ejemplo/)
 assert.equal((await checkRetention(db,nextClaim)).status,'review');assert.equal((await checkRetention(db,claimId,true)).status,'review')
 assert.equal((await checkRetention(db)).status,'ready');await db.query('delete from storage.objects where name=any($1::text[])',[c.stageObjects])
 await db.query("update reto_whop_envio_cliente_solicitudes set retention_lease_until=statement_timestamp()-interval '1 second' where id=$1",[requestId])
 const retry=await claimRetention(db,nextClaim);assert.equal(retry.status,'ready');assert.deepEqual(retry.stageObjects,[]);assert.equal((await checkRetention(db,nextClaim,true)).status,'cleaned')
 assert.equal((await checkRetention(db,nextClaim,true)).status,'cleaned');assert.equal((await one(db,'select count(*)::int from reto_whop_envio_cliente_solicitudes')),0);assert.equal((await one(db,'select count(*)::int from reto_whop_envio_cliente_invitaciones')),0)
 assert.equal(await one(db,'select count(*)::int from storage.objects where name=any($1::text[])',[[canonical,unrelated]]),2)
 assert.deepEqual((await db.query('select reason,had_proof from reto_whop_envio_cliente_retention_audit')).rows,[{reason:'adopted',had_proof:true}])
 assert.equal((await one(db,'select count(*)::int from reto_whop_envio_datos where payment_id=$1',[pay])),1)
 assert.deepEqual(await financial(db),before);assert.equal(await countCredits(db),credits)
}))
test('expired provisional requests purge after thirty days, and only empty stale links may rebind to a new exact order revision',{skip},()=>fixture(async db=>{
 const sale=await importPay(db,pay);await applyMigration(db,m3);await applyMigration(db,modeMigration);await applyMigration(db,linkMigration)
 assert.equal((await mode(db,sale)).status,'saved');assert.equal((await issue(db,sale)).status,'ready')
 const changed=await save3(db,{id:pay,expected:1,state:'envio_pago_pendiente'});assert.equal(changed.status,'saved')
 assert.equal((await context(db)).status,'unavailable');assert.equal((await priv(db,owner,ownSession,'alumna',sale)).status,'empty')
 assert.equal((await issue(db,sale,{revision:2,token:token2,invite:invite2})).status,'ready')
 assert.equal((await context(db,token1)).status,'unavailable');assert.equal((await context(db,token2)).revision,0)
 assert.equal((await submit(db,{token:token2})).revision,1)
 await db.query("update reto_whop_envio_cliente_invitaciones set emitted_at=statement_timestamp()-interval '5 days',expires_at=statement_timestamp()-interval '3 days',revoked_at=case when revoked_at is null then null else statement_timestamp()-interval '3 days' end where solicitud_id=$1",[requestId])
 assert.equal((await claimRetention(db)).status,'empty')
 await db.query("update reto_whop_envio_cliente_invitaciones set emitted_at=statement_timestamp()-interval '33 days',expires_at=statement_timestamp()-interval '31 days',revoked_at=case when revoked_at is null then null else statement_timestamp()-interval '31 days' end where solicitud_id=$1",[requestId])
 const c=await claimRetention(db);assert.equal(c.status,'ready');assert.equal(c.reason,'expired');assert.deepEqual(c.stageObjects,[]);assert.equal((await checkRetention(db,claimId,true)).status,'cleaned')
 assert.equal((await one(db,'select count(*)::int from reto_whop_envio_datos where payment_id=$1',[pay])),0)
 assert.equal((await one(db,'select revision from reto_whop_pedido_seguimiento where payment_id=$1',[pay])),2)
}))
