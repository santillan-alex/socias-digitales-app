import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {setupInboxFixture,one,svc,enqueue,claim,complete,hold,finish,cooldown,proof,digest,client,countCredits,simulateQuarantineReadyForIsolatedFixture} from './fixtures/reto-whop-sql-fixture.mjs'

// Optional local-only PGlite dependency. The fixture always constructs an
// ephemeral in-memory PostgreSQL database; it cannot connect to production.
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const disabled=!PGlite?'Set SOCIAS_PGLITE_MODULE to a locally verified @electric-sql/pglite dist/index.js':false
const jobRow=(db,pay)=>db.query('select * from public.reto_whop_inbox_jobs where payment_id=$1',[pay]).then(r=>r.rows[0])
async function done(db,b){assert.equal(await finish(db,b.syncLease),true);await cooldown(db)}
async function withFixture(body){const db=await setupInboxFixture(PGlite);try{return await body(db)}finally{await db.close()}}

test('actual SQL receipt: default database barrier, strict ACL and durable dedupe/conflict', {skip:disabled}, async()=>withFixture(async db=>{
 assert.equal(await one(db,'select quarantine_ready from public.reto_whop_inbox_control'),false)
 assert.deepEqual(await claim(db),{status:'disabled'})
 for(const role of ['anon','authenticated','service_role']){
  for(const table of ['reto_whop_inbox_control','reto_whop_inbox_events','reto_whop_inbox_jobs']){
   for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.'+table,privilege]),false)
  }
  for(const fn of ['enqueue_reto_whop_inbox_event(text,text,text,text,text,timestamptz)','claim_reto_whop_inbox_batch(integer)','complete_reto_whop_inbox_import(uuid,integer,uuid,jsonb,text,text)','complete_reto_whop_inbox_noncredit(uuid,integer,uuid,text,boolean)']){
   assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+fn,'EXECUTE']),role==='service_role')
  }
  assert.equal(await one(db,"select has_function_privilege($1,'public.queue_reto_whop_inbox_payment(text,text,text)','EXECUTE')",[role]),false)
 }
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role)
  try{
   await assert.rejects(db.query("select public.enqueue_reto_whop_inbox_event($1,$2,$3,$4,$5,now())",['msg_Forbidden','biz_wCQ2aqZn3wJXuV','payment.succeeded','pay_Forbidden','a'.repeat(64)]),/permission denied/i)
   await assert.rejects(db.query('select * from public.reto_whop_inbox_jobs'),/permission denied/i)
  }finally{await db.exec('reset role')}
 }
 assert.equal(await one(db,"select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('reto_whop_inbox_control','reto_whop_inbox_events','reto_whop_inbox_jobs') and c.relrowsecurity"),3)
 await db.exec('set role service_role')
 try{await assert.rejects(db.exec("update public.reto_whop_inbox_control set quarantine_ready=true"),/permission denied/i)}finally{await db.exec('reset role')}
 assert.equal(await enqueue(db,'msg_InvalidMerchant','pay_Invalid','payment.succeeded','a'.repeat(64),'biz_not_expected'),'invalid')
 assert.equal(await enqueue(db,'msg_Unmatched',null,'dispute_alert.created'),'unmatched');assert.equal(await enqueue(db,'msg_Unmatched',null,'dispute_alert.created'),'duplicate')
 assert.equal(await enqueue(db,'msg_RealOne','pay_SyntheticOriginal'),'queued')
 assert.equal(await enqueue(db,'msg_RealOne','pay_SyntheticOriginal'),'duplicate')
 assert.equal((await jobRow(db,'pay_SyntheticOriginal')).generation,1)
 assert.equal(await one(db,'select count(*)::int from public.reto_whop_inbox_events'),2)
 assert.equal(await one(db,'select count(*)::int from public.reto_whop_inbox_jobs'),1)
 assert.equal(await enqueue(db,'msg_RealOne','pay_Conflicting','payment.succeeded','b'.repeat(64)),'conflict')
 assert.equal(await enqueue(db,'msg_RealOne','pay_Conflicting','payment.succeeded','b'.repeat(64)),'conflict')
 assert.equal(await enqueue(db,'msg_RealOne','pay_SyntheticOriginal'),'conflict')
 assert.equal(await one(db,'select count(*)::int from public.reto_whop_inbox_jobs'),1)
 const j=await jobRow(db,'pay_SyntheticOriginal');assert.equal(j.generation,2);assert.equal(j.risk_reason,'event_conflict');assert.equal(j.status,'pending')
 assert.equal(await one(db,"select conflict_at is not null from public.reto_whop_inbox_events where message_id='msg_RealOne'"),true)
 assert.deepEqual(await claim(db),{status:'disabled'});assert.equal(await countCredits(db),0)
}))

test('actual existing import RPC + atomic job completion: one verified credit despite duplicate webhook and overlapping manual sync', {skip:disabled}, async()=>withFixture(async db=>{
 const pay='pay_SyntheticCredit'
 assert.equal(await enqueue(db,'msg_Credit',pay),'queued')
 await simulateQuarantineReadyForIsolatedFixture(db)
 const b=await claim(db,1),j=b.jobs[0];assert.equal(b.status,'claimed');assert.equal(j.paymentId,pay);assert.equal(j.attempts,1);assert.equal(j.generation,1)
 assert.equal(await svc(db,"select public.claim_reto_whop_sales_sync('live',false)"),null)
 assert.equal(await complete(db,b,j,proof('pay_Wrong')),'invalid');assert.equal(await countCredits(db),0)
 assert.equal(await complete(db,b,j),'imported');assert.equal(await countCredits(db),1)
 const row=(await db.query("select s.state,s.revision,l.gross_ars_minor,l.commission_ars_minor from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id")).rows[0]
 assert.equal(row.state,'approved');assert.equal(row.revision,2);assert.equal(String(row.gross_ars_minor),'170000');assert.equal(String(row.commission_ars_minor),'51000')
 assert.equal((await jobRow(db,pay)).status,'done')
 assert.equal(await complete(db,b,j),'stale');assert.equal(await finish(db,b.syncLease),true)
 assert.equal(await enqueue(db,'msg_Credit',pay),'duplicate');assert.equal((await jobRow(db,pay)).generation,1)
 assert.deepEqual(await claim(db),{status:'empty'})
 assert.equal(await enqueue(db,'msg_CreditAgain',pay),'queued');assert.deepEqual(await claim(db),{status:'occupied'});await cooldown(db)
 const b2=await claim(db,1),j2=b2.jobs[0];assert.equal(j2.generation,2)
 assert.equal(await complete(db,b2,j2),'already_imported');assert.equal(await countCredits(db),1)
 await done(db,b2)
 const manualLease=await svc(db,"select public.claim_reto_whop_sales_sync('live',false)")
 const e=proof(pay)
 assert.equal(await svc(db,'select public.import_reto_whop_sales_payment($1,$2::jsonb,$3,$4)',[manualLease,JSON.stringify(e),digest(e),client]),'already_imported')
 assert.equal(await countCredits(db),1);assert.equal(await finish(db,manualLease),true)
}))

test('actual interleaved generation rejects stale credit and adverse signals remain sticky despite later paid event', {skip:disabled}, async()=>withFixture(async db=>{
 const pay='pay_Race'
 await enqueue(db,'msg_RacePaid',pay);await simulateQuarantineReadyForIsolatedFixture(db)
 const b=await claim(db,1),j=b.jobs[0]
 assert.equal(await enqueue(db,'msg_RaceRefund',pay,'refund.created'),'queued')
 assert.equal((await jobRow(db,pay)).generation,2);assert.equal((await jobRow(db,pay)).status,'claimed')
 assert.equal(await complete(db,b,j),'stale');assert.equal(await countCredits(db),0);assert.equal((await jobRow(db,pay)).status,'pending')
 await done(db,b)
 const b2=await claim(db,1),j2=b2.jobs[0];assert.equal(j2.riskReason,'refund_or_dispute');assert.equal(j2.generation,2);assert.equal(j2.attempts,1)
 assert.equal(await complete(db,b2,j2),'invalid');assert.equal(await hold(db,b2,j2,'refund_or_dispute'),'held');assert.equal(await countCredits(db),0)
 assert.equal((await jobRow(db,pay)).status,'held');await done(db,b2)
 await enqueue(db,'msg_PostRefundPaid',pay)
 const b3=await claim(db,1),j3=b3.jobs[0];assert.equal(j3.riskReason,'refund_or_dispute');assert.equal(j3.generation,3)
 assert.equal(await hold(db,b3,j3,'not_paid',true),'held') // adverse risk cannot be downgraded to retry
 assert.equal((await jobRow(db,pay)).last_reason,'refund_or_dispute');assert.equal(await countCredits(db),0)
 await done(db,b3)
 const credited='pay_PreviousCredit';await enqueue(db,'msg_PreviousCredit',credited)
 const b4=await claim(db,1);assert.equal(await complete(db,b4,b4.jobs[0]),'imported');await done(db,b4)
 assert.equal(await enqueue(db,'msg_PriorDispute',credited,'dispute.created'),'queued')
 const b5=await claim(db,1);assert.equal(await hold(db,b5,b5.jobs[0],'refund_or_dispute'),'held')
 assert.equal(await one(db,'select review_reason from public.reto_whop_sales_imports where payment_id=$1',[credited]),'refund_or_dispute')
 // Holds are not fabricated refunds. Original immutable credit stays intact.
 assert.equal(await countCredits(db),1);assert.equal(await one(db,"select count(*)::int from public.reto_business_ledger where kind='refund'"),0)
 assert.equal(await one(db,'select state from public.reto_business_sales'),'approved');assert.equal(String(await one(db,'select commission_ars_minor from public.reto_business_ledger')),'51000')
 await done(db,b5)
}))

test('actual transient retry/backoff, attempt exhaustion, expired claims and recovery are durable', {skip:disabled}, async()=>withFixture(async db=>{
 await simulateQuarantineReadyForIsolatedFixture(db)
 const pay='pay_MissingFee'
 await enqueue(db,'msg_MissingFee',pay)
 for(let attempt=1;attempt<=8;attempt++){
  const b=await claim(db,1),j=b.jobs[0];assert.equal(j.attempts,attempt);assert.equal(j.generation,1)
  assert.equal(await hold(db,b,j,'commission_unverified',true),attempt<8?'retry':'held')
  const row=await jobRow(db,pay);assert.equal(row.attempts,attempt);assert.equal(row.claim_id,null)
  assert.equal(row.last_reason,'commission_unverified')
  assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
  if(attempt<8){
   assert.equal(await one(db,'select next_attempt_at>statement_timestamp() from public.reto_whop_inbox_jobs where payment_id=$1',[pay]),true)
   assert.deepEqual(await claim(db),{status:'empty'})
   // Advance only the synthetic fixture's due time, not actual clocks.
   await db.query("update public.reto_whop_inbox_jobs set next_attempt_at=statement_timestamp()-interval '1 second' where payment_id=$1",[pay])
  }
 }
 assert.equal((await jobRow(db,pay)).status,'held');assert.equal(await countCredits(db),0)
 const recovered='pay_CrashedWorker';await enqueue(db,'msg_CrashedWorker',recovered)
 const old=await claim(db,1),oldJ=old.jobs[0]
 await db.query("update public.reto_whop_inbox_jobs set claim_expires_at=statement_timestamp()-interval '1 second' where payment_id=$1",[recovered])
 await db.exec("update public.reto_whop_sales_sync_state set started_at=statement_timestamp()-interval '4 minutes',expires_at=statement_timestamp()-interval '1 second'")
 const next=await claim(db,1),nextJ=next.jobs[0];assert.equal(nextJ.attempts,2);assert.notEqual(nextJ.claimId,oldJ.claimId);assert.notEqual(next.syncLease,old.syncLease)
 assert.equal(await complete(db,old,oldJ),'stale');assert.equal(await complete(db,next,nextJ),'imported')
 assert.equal(await countCredits(db),1);await done(db,next)
 const exhausted='pay_ExhaustedCrash';await enqueue(db,'msg_ExhaustedCrash',exhausted)
 const crash=await claim(db,1)
 await db.query("update public.reto_whop_inbox_jobs set attempts=8,claim_expires_at=statement_timestamp()-interval '1 second' where payment_id=$1",[exhausted])
 await db.exec("update public.reto_whop_sales_sync_state set started_at=statement_timestamp()-interval '4 minutes',expires_at=statement_timestamp()-interval '1 second'")
 assert.deepEqual(await claim(db),{status:'empty'})
 assert.equal((await jobRow(db,exhausted)).last_reason,'attempt_limit');assert.equal((await jobRow(db,exhausted)).status,'held')
 assert.equal(await complete(db,crash,crash.jobs[0]),'stale');assert.equal(await countCredits(db),1)
}))
