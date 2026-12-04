import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {setupInboxFixture,applyMigration,repo,one,svc,enqueue,claim,complete,hold,finish,cooldown,proof,digest,client,countCredits,simulateQuarantineReadyForIsolatedFixture,owner} from './fixtures/reto-whop-sql-fixture.mjs'
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const skip=!PGlite?'Use verified local PGlite':false
const migration='20261204180000_reto_native_sale_email.sql'
const cid='00000000-0000-4000-8000-000000000401',cid2='00000000-0000-4000-8000-000000000402',cid3='00000000-0000-4000-8000-000000000403',payload='b'.repeat(64)
const sha=x=>createHash('sha256').update(x).digest('hex')
const emailHash=sha('fixture@example.invalid')
const take=(db,c=cid)=>svc(db,'select public.tomar_reto_whop_venta_email_v1($1)',[c])
const reserve=(db,j,c=cid,dig=payload,email=emailHash,day=10,month=100)=>svc(db,'select public.reservar_reto_whop_venta_email_v1($1,$2,$3,$4,$5,$6,$7)',[j.paymentId,c,j.proofDigest,email,dig,day,month])
const outcome=(db,p,c,result,why=null,provider=null)=>svc(db,'select public.finalizar_reto_whop_venta_email_v1($1,$2,$3,$4,$5)',[p,c,result,why,provider])
const countOut=db=>one(db,'select count(*)::int from reto_whop_venta_email_outbox')
async function fixture(body){const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'});try{
 await simulateQuarantineReadyForIsolatedFixture(db)
 await db.exec('create table public.preferencias_email(usuaria_id uuid primary key,acepta_email boolean not null)');await db.query('insert into public.preferencias_email values($1,true)',[owner])
 const source=await fs.readFile(path.join(repo,'supabase/migrations/20261203104723_reto_whop_order_fulfillment.sql'),'utf8'),i=source.indexOf('create or replace function public.reto_pedido_risk('),end=source.indexOf('$$;',i);assert.ok(i>=0&&end>i);await db.exec(source.slice(i,end+3))
 await body(db)
 }finally{await db.close()}}
async function importOne(db,pay,msg='msg_'+pay.slice(4)){
 assert.equal(await enqueue(db,msg,pay),'queued');const b=await claim(db,1);assert.equal(b.status,'claimed');assert.equal(await complete(db,b,b.jobs[0]),'imported');assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
}
test('fresh native exact paid credit only, no backfill/manual/no affiliate/duplicates, private service RPC only',{skip},()=>fixture(async db=>{
 await importOne(db,'pay_HistoricalEmailFixture');await applyMigration(db,migration);assert.equal(await countOut(db),0)
 const pay='pay_NewEmailFixture';await importOne(db,pay);assert.equal(await countOut(db),1)
 const j=(await take(db)).job;assert.equal(j.paymentId,pay);assert.equal(j.ownerId,owner);assert.equal(j.grossMinor,170000);assert.equal(j.commissionMinor,51000);assert.doesNotMatch(JSON.stringify(j),/fixture@example|buyer|address/i)
 assert.deepEqual(await take(db,cid2),{status:'empty'})
 assert.equal(await reserve(db,j,cid2),'stale');assert.equal(await reserve(db,j),'reserved')
 assert.equal(await outcome(db,pay,cid,'sent',null,'provider_fixture_1'),'sent')
 assert.equal(await outcome(db,pay,cid,'sent',null,'provider_fixture_1'),'stale');assert.deepEqual(await take(db,cid2),{status:'empty'})
 assert.equal(await enqueue(db,'msg_RepeatEmail',pay),'queued')
 const b=await claim(db,1);assert.equal(await complete(db,b,b.jobs[0]),'already_imported');assert.equal(await finish(db,b.syncLease),true);await cooldown(db);assert.equal(await countOut(db),1)
 const absent='pay_AbsentAffiliateFixture';assert.equal(await enqueue(db,'msg_AbsentEmail',absent),'queued');const h=await claim(db,1);assert.equal(await hold(db,h,h.jobs[0],'affiliate_unverified',false),'held');assert.equal(await finish(db,h.syncLease),true);await cooldown(db);assert.equal(await countOut(db),1)
 const direct='pay_ManualSyncFixture',directProof=proof(direct);const manual=await svc(db,"select public.claim_reto_whop_sales_sync('live',false)");assert.equal(await svc(db,'select public.import_reto_whop_sales_payment($1,$2::jsonb,$3,$4)',[manual,JSON.stringify(directProof),digest(directProof),client]),'imported');assert.equal(await finish(db,manual),true);assert.equal(await countOut(db),1)
 for(const role of ['anon','authenticated','service_role']){assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.reto_whop_venta_email_outbox','SELECT']),false);assert.equal(await one(db,"select has_function_privilege($1,'public.tomar_reto_whop_venta_email_v1(uuid)','EXECUTE')",[role]),role==='service_role')}
 assert.equal(await countCredits(db),3)
}))
test('ambiguous email retry shares exact payload until TTL; changed address, refund risk and revoked access never dispatch',{skip},()=>fixture(async db=>{
 await applyMigration(db,migration);const pay='pay_EmailRetryFixture';await importOne(db,pay)
 let j=(await take(db)).job;assert.equal(await reserve(db,j),'reserved');assert.equal(await outcome(db,pay,cid,'retry','dispatch_unknown'),'retry')
 await db.query("update reto_whop_venta_email_outbox set next_at=statement_timestamp()-interval '1 second' where payment_id=$1",[pay]);j=(await take(db,cid2)).job;assert.equal(await reserve(db,j,cid2),'reserved');assert.equal(await outcome(db,pay,cid2,'retry','dispatch_unknown'),'retry')
 await db.query("update reto_whop_venta_email_outbox set next_at=statement_timestamp()-interval '1 second' where payment_id=$1",[pay]);j=(await take(db,cid3)).job;assert.equal(await reserve(db,j,cid3,'c'.repeat(64)),'held');assert.equal(await one(db,'select state from reto_whop_venta_email_outbox where payment_id=$1',[pay]),'held')
 const refunded='pay_EmailRefundedFixture';await importOne(db,refunded);j=(await take(db)).job;assert.equal(j.paymentId,refunded);assert.equal(await enqueue(db,'msg_EmailAdverse',refunded,'refund.created'),'queued');assert.equal(await reserve(db,j),'held')
 // Resolve fixture-only queued adverse job without altering native ledger.
 const b=await claim(db,1);assert.equal(await hold(db,b,b.jobs[0],'refund_or_dispute',false),'held');assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
 const revoked='pay_EmailRevokedFixture';await importOne(db,revoked);j=(await take(db)).job;await db.query("update public.reto_diciembre_membresias set estado='revocada' where usuaria_id=$1",[owner]);assert.equal(await reserve(db,j),'held')
 await db.query("update public.reto_diciembre_membresias set estado='aprobada' where usuaria_id=$1",[owner]);const opted='pay_EmailOptOutFixture';await importOne(db,opted);j=(await take(db)).job;await db.query('update public.preferencias_email set acepta_email=false where usuaria_id=$1',[owner]);assert.equal(await reserve(db,j),'held')
 assert.equal(await one(db,"select count(*)::int from reto_whop_venta_email_outbox where state='sent'"),0);assert.equal(await countCredits(db),4)
}))
test('feature budget only counts first reservation and prevents a second dispatch; expired ambiguous dispatch held',{skip},()=>fixture(async db=>{
 await applyMigration(db,migration);await importOne(db,'pay_MailBudgetOne');await importOne(db,'pay_MailBudgetTwo')
 const j=(await take(db)).job;assert.equal(await reserve(db,j,cid,payload,emailHash,1,1),'reserved');assert.equal(await outcome(db,j.paymentId,cid,'retry','dispatch_unknown'),'retry')
 const j2=(await take(db,cid2)).job;assert.notEqual(j2.paymentId,j.paymentId);assert.equal(await reserve(db,j2,cid2,payload,emailHash,1,1),'budget')
 await db.query("update reto_whop_venta_email_outbox set first_dispatch_at=statement_timestamp()-interval '21 hours',next_at=statement_timestamp()-interval '1 second' where payment_id=$1",[j.paymentId]);assert.deepEqual(await take(db,cid3),{status:'empty'});assert.equal(await one(db,'select state from reto_whop_venta_email_outbox where payment_id=$1',[j.paymentId]),'held')
 assert.equal(await one(db,'select count(*)::int from reto_whop_venta_email_outbox where first_dispatch_at is not null'),1);assert.equal(await countCredits(db),2)
}))
