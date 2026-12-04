// Optional integration test; requires the isolated official PGlite runtime
// supplied as a local module path. No remote network/DB or actual Whop calls.
import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {setupInboxFixture,owner,client,seller,proof,digest,enqueue,claim,complete,hold,one,svc,cooldown,finish,countCredits,simulateQuarantineReadyForIsolatedFixture} from './reto-whop-sql-fixture.mjs'
const pglitePath=process.argv[2]
if(!pglitePath)throw Error('Provide the verified local PGlite module path; no automatic install')
const {PGlite}=await import(pathToFileURL(pglitePath).href)
const migration='20261203031600_reto_whop_financial_read_quarantine.sql'
const gross=(amount,commission,unknown=0)=>({gross_ars_minor:String(amount),gross_usd_minor:'0',commission_ars_minor:String(commission),commission_usd_minor:'0',unknown_commissions:unknown})
async function readRows(db,sql,args=[]){await db.exec('set role service_role');try{return (await db.query(sql,args)).rows}finally{await db.exec('reset role')}}
const own=async(db,id=owner,testLedger=false)=>{const rows=await readRows(db,`select * from public.reto_business_${testLedger?'test_totals':'totals'}($1)`,[id]);assert.equal(rows.length,1);const {owner_id,...amounts}=rows[0];assert.equal(owner_id,id);return amounts}
const platforms=(db,id=owner,testLedger=false)=>readRows(db,'select * from public.reto_business_platform_totals($1,$2) order by provider',[id,testLedger])
const reason=(db,id)=>svc(db,'select public.reto_whop_sale_review_reason($1)',[id])
const flags=(db,ids,id=owner)=>readRows(db,'select * from public.reto_whop_sales_review_flags($1::uuid[],$2)',[ids,id])
const count=(db,testLedger=false)=>svc(db,'select public.reto_whop_sales_review_count($1)::int',[testLedger])
async function importExact(db,pay,mode='live',over={}){
 await cooldown(db)
 const lease=await svc(db,'select public.claim_reto_whop_sales_sync($1,false)',[mode]);assert.ok(lease)
 const p=proof(pay,over)
 assert.equal(await svc(db,'select public.import_reto_whop_sales_payment($1,$2::jsonb,$3,$4)',[lease,JSON.stringify(p),digest(p),client]),'imported')
 assert.equal(await svc(db,'select public.finish_reto_whop_sales_sync($1,$2::jsonb)',[lease,JSON.stringify({status:'lista',dryRun:false,mode,seen:1,imported:1,wouldImport:0,alreadyImported:0,reviewRequired:0,manualCollision:0,skipped:0})]),true)
 return one(db,'select sale_id from public.reto_whop_sales_imports where payment_id=$1',[pay])
}
async function manualCredit(db){
 const id='00000000-0000-4000-8000-000000000089',admin='00000000-0000-4000-8000-000000000090',digest='c'.repeat(64),ref='b'.repeat(64),key=`reto-business/${owner}/${id}/${digest}.webp`
 await db.query("insert into public.perfiles values($1,'admin','activa')",[admin])
 await db.query("insert into storage.objects values('resultados',$1)",[key])
 assert.equal(await svc(db,"select public.reto_business_submit_manual($1,$2,'hotmart',$3,date '2026-12-02','ARS',340000,null,null,$4,$5)",[owner,id,ref,digest,key]),'pending')
 assert.equal(await svc(db,"select public.reto_business_review_manual($1,$2,1,'approved',$3,340000,null,null)",[admin,id,ref]),'approved')
 return {id,admin}
}
test('actual SQL quarantine is instantaneous in total, breakdown, flags, ranking and leaves manual ledger/history immutable',async()=>{
 const db=await setupInboxFixture(PGlite,{quarantineMigration:migration})
 try{
  assert.equal(await one(db,'select quarantine_ready from public.reto_whop_inbox_control'),false)
  assert.equal(await svc(db,'select public.reto_whop_financial_reads_ready()'),true)
  const a=await importExact(db,'pay_SyntheticOldA'),manual=await manualCredit(db)
  assert.deepEqual(await own(db),gross(510000,51000,1));assert.equal(await reason(db,a),'clear')
  assert.equal(await count(db),0);assert.deepEqual(await flags(db,[a]),[{sale_id:a,reason:'clear'}])
  // A receipt alone immediately holds the old sale, before any worker and
  // without modifying the old credit, state, commission or review row.
  assert.equal(await enqueue(db,'msg_QuarantineRefund','pay_SyntheticOldA','refund.created'),'queued')
  assert.equal(await reason(db,a),'refund_or_dispute')
  assert.deepEqual(await own(db),gross(340000,0,1))
  assert.deepEqual(await platforms(db),[{provider:'hotmart',...gross(340000,0,1)}])
  assert.equal(await count(db),1)
  assert.deepEqual(await flags(db,[a]),[{sale_id:a,reason:'refund_or_dispute'}])
  assert.deepEqual(await flags(db,[a],'00000000-0000-4000-8000-000000000099'),[])
  assert.deepEqual(await flags(db,[a,a]),[])
  assert.equal(await countCredits(db),2);assert.equal(await one(db,"select count(*)::int from public.reto_business_ledger where kind='refund'"),0)
  assert.equal(await one(db,'select state from public.reto_business_sales where id=$1',[a]),'approved')
  assert.equal(await enqueue(db,'msg_QuarantineLatePayment','pay_SyntheticOldA'),'queued')
  assert.equal(await reason(db,a),'refund_or_dispute')
  assert.deepEqual(await claim(db),{status:'disabled'})
  // A fresh positive duplicate on a different old import is temporarily
  // quarantined until exact re-verification. Sticky risk cannot be cleared.
  const b=await importExact(db,'pay_SyntheticOldB'),positive='msg_QuarantinePositive'
  assert.deepEqual(await own(db),gross(510000,51000,1))
  assert.equal(await enqueue(db,positive,'pay_SyntheticOldB'),'queued')
  assert.equal(await reason(db,b),'verification_pending');assert.deepEqual(await own(db),gross(340000,0,1))
  await simulateQuarantineReadyForIsolatedFixture(db);await cooldown(db)
  const batch=await claim(db);assert.equal(batch.status,'claimed')
  for(const j of batch.jobs){if(j.paymentId==='pay_SyntheticOldA')assert.equal(await hold(db,batch,j,'refund_or_dispute'),'held');else if(j.paymentId==='pay_SyntheticOldB')assert.equal(await complete(db,batch,j),'already_imported');else assert.fail('unrelated job')}
  assert.equal(await finish(db,batch.syncLease),true);assert.equal(await reason(db,a),'refund_or_dispute');assert.equal(await reason(db,b),'clear');assert.deepEqual(await own(db),gross(510000,51000,1))
  // Conflicting signed replay sticks and holds the mapped credit.
  assert.equal(await enqueue(db,positive,'pay_SyntheticOldB','payment.succeeded','e'.repeat(64)),'conflict');assert.equal(await reason(db,b),'event_conflict')
  assert.deepEqual(await own(db),gross(340000,0,1));assert.equal(await count(db),2)
  // Historical manual approval/reversal unaffected.
  assert.equal(await svc(db,"select public.reto_business_review_manual($1,$2,2,'reversed',null,null,null,null)",[manual.admin,manual.id]),'reversed')
  assert.deepEqual(await own(db),gross(0,0));assert.equal(await countCredits(db),3);assert.equal(await one(db,"select count(*)::int from public.reto_business_ledger where kind='refund'"),1)
  // Global ranking uses the exact same real ledger projection.
  const real=await readRows(db,'select * from public.reto_business_totals(null)');assert.deepEqual(real,[{owner_id:owner,...gross(0,0)}])
  for(const role of ['anon','authenticated'])assert.equal(await one(db,"select has_function_privilege($1,'public.reto_whop_sales_review_flags(uuid[],uuid)','EXECUTE')",[role]),false)
  assert.equal(await one(db,"select has_table_privilege('service_role','public.reto_whop_inbox_jobs','SELECT')"),false)
 }finally{await db.close()}
})
test('real and test financial totals share the quarantine predicate without merging their roles',async()=>{
 const db=await setupInboxFixture(PGlite,{quarantineMigration:migration})
 const qa='06bb7999-997b-49c8-ba80-b8d05bca4a84',user='user_SyntheticQa',affiliate='aff_SyntheticQa',prod='prod_ufavRQrOYmJtU',plan='plan_PBNsRiBM6CtHw'
 try{
  const survey='00000000-0000-4000-8000-000000000082'
  await db.query("insert into public.perfiles values($1,'alumna','activa')",[qa])
  await db.query("insert into auth.users values($1,'qa@example.invalid',now(),false,null)",[qa])
  await db.query("insert into public.reto_diciembre_membresias values($1,'aprobada')",[qa])
  await db.query("insert into public.whop_single_affiliate_connections values($1,'revisada',$2,$3,'legacy_affiliate',$4,null,2,1)",[qa,seller,user,affiliate])
  await db.query("insert into public.whop_oauth_verified_identities values($1,$2,'https://api.whop.com',$3,null,now()-interval '1 day',now()+interval '7 days')",[qa,user,client])
  await db.query("insert into public.catalogo_personal_aliases values($1,true,3,'synthetic-qa',1)",[qa])
  await db.query("insert into public.reto_encuesta_respuestas values($1,$2,1,'reto-diciembre-2026',now())",[qa,survey])
  const a=await importExact(db,'pay_SyntheticQa','pilot',{productId:prod,variantId:plan,affiliateId:affiliate,affiliateUserId:user})
  assert.equal(await reason(db,a),'clear');assert.deepEqual(await own(db,qa,true),gross(170000,51000));assert.deepEqual(await platforms(db,qa,true),[{provider:'whop',...gross(170000,51000)}])
  assert.deepEqual(await own(db),gross(0,0));assert.equal(await count(db,true),0)
  assert.equal(await enqueue(db,'msg_QuarantineQa','pay_SyntheticQa','dispute.created'),'queued')
  assert.equal(await reason(db,a),'refund_or_dispute');assert.deepEqual(await own(db,qa,true),gross(0,0));assert.deepEqual(await platforms(db,qa,true),[]);assert.equal(await count(db,true),1);assert.equal(await count(db,false),0)
  assert.equal(await countCredits(db),1);assert.deepEqual(await own(db),gross(0,0))
 }finally{await db.close()}
})
