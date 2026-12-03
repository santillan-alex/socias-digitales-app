import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {setupInboxFixture,applyMigration,one,svc,enqueue,claim,complete,hold,finish,cooldown,proof,simulateQuarantineReadyForIsolatedFixture,owner} from './fixtures/reto-whop-sql-fixture.mjs'
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const migration='20261203034500_reto_business_prize_milestones.sql'
const admin='00000000-0000-4000-8000-000000000083',other='00000000-0000-4000-8000-000000000084'
async function fixture(body){
 const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'})
 try{await applyMigration(db,migration);await simulateQuarantineReadyForIsolatedFixture(db)
  await db.query("insert into public.perfiles values($1,'admin','activa'),($2,'alumna','activa')",[admin,other])
  await db.query("insert into auth.users values($1,'admin@example.invalid',now(),false,null),($2,'other@example.invalid',now(),false,null)",[admin,other])
  await body(db)
 }finally{await db.close()}
}
const reconcile=(db,p=owner)=>svc(db,'select public.reconcile_reto_prizes($1)',[p])
async function read(db,p=owner){await db.exec('set role service_role');try{return (await db.query('select * from public.reto_prize_read($1)',[p])).rows}finally{await db.exec('reset role')}}
const action=(db,actor,threshold,type,p=owner)=>svc(db,'select public.reto_prize_action($1,$2,$3,$4)',[actor,p,threshold,type])
async function pay(db,label,grossMinor,grossCurrency='ARS'){
 const paymentId='pay_Milestone'+label
 assert.equal(await enqueue(db,'msg_Milestone'+label,paymentId),'queued')
 const b=await claim(db,1),j=b.jobs[0]
 assert.equal(await complete(db,b,j,proof(paymentId,{grossCurrency,grossMinor,commissionCurrency:grossCurrency,commissionMinor:Math.max(1,Math.floor(grossMinor/5))})),'imported')
 assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
}
test('real canonical ledger thresholds, idempotent notifications, own and admin acknowledgements, quarantine review and delivery audit',{skip},async()=>fixture(async db=>{
 // Display rounding can reach 300 USD before the exact milestone: no alert.
 await pay(db,'Almost',50999998)
 assert.equal(await reconcile(db),0)
 assert.deepEqual(await read(db),[])
 await pay(db,'Exact',2)
 assert.equal(await reconcile(db),1)
 assert.equal(await reconcile(db,null),0)
 let rows=await read(db);assert.equal(rows.length,1);assert.equal(rows[0].threshold,300);assert.equal(rows[0].current_hundredths,'30000');assert.equal(rows[0].earned_hundredths,'30000');assert.equal(rows[0].student_read_at,null);assert.equal(rows[0].admin_read_at,null)
 const original=rows[0].achieved_at
 assert.equal(await action(db,other,300,'student_read'),'denied')
 assert.equal(await action(db,owner,300,'deliver'),'denied')
 assert.equal(await action(db,owner,300,'student_read'),'ok')
 assert.ok((await read(db))[0].student_read_at)
 assert.equal((await read(db))[0].admin_read_at,null)
 assert.equal(await action(db,admin,300,'admin_read'),'ok')
 assert.ok((await read(db))[0].admin_read_at)
 assert.equal(await action(db,admin,300,'deliver'),'ok')
 const delivered=(await read(db))[0].delivered_at
 assert.ok(delivered)
 assert.equal(await action(db,admin,300,'deliver'),'ok')
 assert.deepEqual((await read(db))[0].delivered_at,delivered)
 await pay(db,'USD700',70000,'USD')
 await pay(db,'USD500',50000,'USD')
 assert.equal(await reconcile(db,null),2)
 rows=await read(db);assert.equal(rows.length,3);assert.ok(rows.every(r=>r.current_hundredths==='150000'))
 assert.deepEqual(rows.map(r=>r.threshold).sort((a,b)=>a-b),[300,1000,1500])
 // A provider dispute is quarantined immediately; no fabricated refund or
 // delivery on a currently unverified award. Reconciliation cannot duplicate.
 assert.equal(await enqueue(db,'msg_MilestoneDisputed','pay_MilestoneUSD700','dispute.created'),'queued')
 rows=await read(db);assert.ok(rows.every(r=>r.current_hundredths==='80000'))
 assert.equal(await action(db,admin,1000,'deliver'),'not_available')
 assert.equal(await reconcile(db,null),0)
 const former=rows.find(r=>r.threshold===1500).achieved_at
 const disputed=await claim(db,1);assert.equal(await hold(db,disputed,disputed.jobs[0],'refund_or_dispute'),'held');await finish(db,disputed.syncLease);await cooldown(db)
 await pay(db,'Restore',70000,'USD')
 assert.equal(await reconcile(db),0)
 rows=await read(db);assert.deepEqual(rows.find(r=>r.threshold===300).achieved_at,original);assert.deepEqual(rows.find(r=>r.threshold===300).delivered_at,delivered);assert.deepEqual(rows.find(r=>r.threshold===1500).achieved_at,former)
 assert.deepEqual(await read(db,other),[])
}))
test('strict database privileges and revoked eligibility are fail-closed',{skip},async()=>fixture(async db=>{
 for(const role of ['anon','authenticated','service_role']){
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.reto_prize_milestones',privilege]),false)
  for(const fn of ['reconcile_reto_prizes(uuid)','reto_prize_read(uuid)','reto_prize_action(uuid,uuid,integer,text)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+fn,'EXECUTE']),role==='service_role')
  assert.equal(await one(db,"select has_function_privilege($1,'public.reto_prize_balances(uuid)','EXECUTE')",[role]),false)
 }
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.reto_prize_milestones'::regclass"),true)
 await pay(db,'Revoked',51000000)
 assert.equal(await reconcile(db),1)
 await db.query("update public.reto_diciembre_membresias set estado='revocada' where usuaria_id=$1",[owner])
 assert.equal(await reconcile(db,null),0);assert.equal((await read(db))[0].current_hundredths,null)
 assert.equal(await action(db,owner,300,'student_read'),'denied');assert.equal(await action(db,admin,300,'deliver'),'not_available')
}))
