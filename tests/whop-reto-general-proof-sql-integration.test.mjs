import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import {setupInboxFixture,applyMigration,one,svc,proof,digest,client,owner,seller,uid,product,variant,countCredits,finish,cooldown,enqueue,claim,complete,simulateQuarantineReadyForIsolatedFixture} from './fixtures/reto-whop-sql-fixture.mjs'

const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const disabled=!PGlite?'Set SOCIAS_PGLITE_MODULE to a locally verified @electric-sql/pglite dist/index.js':false
const migration='20261203032844_whop_reto_merchant_general_proof_ledger.sql'
const admin='00000000-0000-4000-8000-000000000085',session='00000000-0000-4000-8000-000000000086',other='00000000-0000-4000-8000-000000000087'
const sourceAff='apaf_SyntheticSource',sourcePayAff='aff_SyntheticSource',generalAff='aff_SyntheticGeneral',target='prod_SyntheticOther',targetVariant='plan_SyntheticOther',code='synthetic'
const args=[admin,session,owner,2,client]
const read=(db,over=args)=>svc(db,'select public.read_whop_reto_merchant_general_proof_status($1,$2,$3,$4,$5)',over)
const record=(db,attempt,affiliate=generalAff,over=args)=>svc(db,'select public.record_whop_reto_merchant_general_proof($1,$2,$3,$4,$5,$6,$7)',[...over,attempt,affiliate])
const before=async(db)=>db.query('select * from public.whop_single_affiliate_connections where owner_id=$1',[owner]).then(r=>r.rows[0])
const importSale=(db,lease,p)=>svc(db,'select public.import_reto_whop_sales_payment($1,$2::jsonb,$3,$4)',[lease,JSON.stringify(p),digest(p),client])
const source=(pay)=>proof(pay,{affiliateId:sourcePayAff})
const general=(pay,over={})=>proof(pay,{productId:target,variantId:targetVariant,affiliateId:generalAff,...over})

async function withFixture(body){
 const db=await setupInboxFixture(PGlite)
 try{
  // Bring the minimal existing inbox fixture up to the real connection and
  // auth fields consumed by the already-deployed merchant RPCs.
  await db.exec(`alter table public.whop_single_affiliate_connections add column code text,add column reference text,add column revision integer,add column submitted_at timestamptz,add column reviewed_at timestamptz,add column reviewed_by uuid;
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);`)
  const identitySQL=await readFile(new URL('../supabase/migrations/20261202211225_whop_oauth_verified_user_identity.sql',import.meta.url),'utf8')
  const start=identitySQL.indexOf('create function public.whop_oauth_session_is_active('),end=identitySQL.indexOf('\ncomment on table',start)
  await db.exec(identitySQL.slice(start,end))
  await applyMigration(db,'20261203011550_whop_reto_merchant_approval.sql')
  await applyMigration(db,'20261203031700_whop_reto_merchant_request_submitted_at.sql')
  await applyMigration(db,'20261203032623_whop_reto_merchant_reviewed_product_upgrade.sql')
  await db.query("update public.whop_single_affiliate_connections set proof_kind='product_affiliate',affiliate_id=$2,proof_product_id=$3,code=$4,reference=$4,revision=2,submitted_at=now()-interval '3 minutes',reviewed_at=now()-interval '1 minute' where owner_id=$1",[owner,sourceAff,product,code])
  await db.query("insert into public.whop_reto_merchant_requests(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version,consented_at) values($1,$2,$3,$4,$5,$5,1,1,1,now()-interval '2 minutes')",[owner,seller,uid,client,code])
  await db.query("insert into public.perfiles values($1,'admin','activa')",[admin])
  await db.query("insert into auth.users values($1,'admin@example.invalid',now(),false,null)",[admin])
  await db.query('insert into auth.sessions values($1,$2,null)',[session,admin])
  await db.query('update public.whop_catalogo_public_snapshot set items=$1::jsonb',[JSON.stringify([{productId:product,variantId:variant},{productId:target,variantId:targetVariant}])])
  return await body(db)
 }finally{await db.close()}
}
async function successfulAttempt(db,status='created'){
 const a=await svc(db,'select public.claim_whop_reto_merchant_approval($1,$2,$3,$4,$5)',args)
 assert.equal(a.status,'claimed')
 if(status==='created')assert.equal(await svc(db,'select public.confirm_whop_reto_merchant_write($1,$2,$3,$4,$5,$6)',[...args,a.attempt_id]),true)
 await db.exec('set role service_role')
 try{await db.query('update public.whop_reto_merchant_approval_attempts set outcome=$2,finished_at=statement_timestamp() where attempt_id=$1 and outcome=\'claimed\'',[a.attempt_id,status])}finally{await db.exec('reset role')}
 return a.attempt_id
}
test('immutable general approval evidence requires precise successful reviewed-product claim, active admin and consent; service cannot alter table', {skip:disabled}, async()=>withFixture(async db=>{
 await applyMigration(db,migration)
 const c=await before(db)
 assert.deepEqual(await read(db),{status:'not_applicable'})
 assert.equal(await record(db,other),'blocked')
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.whop_reto_merchant_general_proofs'::regclass"),true)
 for(const role of ['anon','authenticated','service_role']){
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.whop_reto_merchant_general_proofs',privilege]),false)
  for(const fn of ['read_whop_reto_merchant_general_proof_status(uuid,uuid,uuid,integer,text)','record_whop_reto_merchant_general_proof(uuid,uuid,uuid,integer,text,uuid,text)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+fn,'EXECUTE']),role==='service_role')
  for(const fn of ['whop_reto_merchant_general_proof_context(uuid,uuid,uuid,integer,text)','reto_whop_general_proof_matches(public.whop_single_affiliate_connections,text,text)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+fn,'EXECUTE']),false)
 }
 const a=await successfulAttempt(db)
 assert.equal((await read(db)).status,'pending')
 assert.equal((await read(db)).attempt_id,a)
 assert.deepEqual(await read(db,[admin,other,owner,2,client]),{status:'not_applicable'})
 assert.equal(await record(db,a,generalAff,[admin,session,owner,3,client]),'blocked')
 assert.equal(await record(db,a,generalAff,[admin,session,owner,2,'app_Unrelated']),'blocked')
 assert.equal(await record(db,other),'blocked')
 assert.equal(await record(db,a,sourceAff),'invalid')
 assert.equal(await record(db,a),'recorded')
 assert.equal(await record(db,a),'recorded')
 assert.equal(await record(db,a,'aff_Conflicting'),'blocked')
 assert.deepEqual(await read(db),{status:'recorded'})
 assert.deepEqual(await before(db),c)
 assert.equal(await countCredits(db),0)
 assert.equal(await one(db,'select count(*)::int from public.whop_reto_merchant_general_proofs'),1)
 await db.exec('set role service_role')
 try{await assert.rejects(db.exec('delete from public.whop_reto_merchant_general_proofs'),/permission denied/i)}finally{await db.exec('reset role')}
 assert.deepEqual(await svc(db,'select public.claim_whop_reto_merchant_approval($1,$2,$3,$4,$5)',args),{status:'attempt_exists'})
 await db.query('update public.whop_reto_merchant_requests set showcase_revision=2 where owner_id=$1',[owner])
 assert.deepEqual(await read(db),{status:'not_applicable'})
 assert.equal(await record(db,a),'blocked')
 assert.equal(await countCredits(db),0)
}))
test('existing importer and signed inbox retain original source sales and add only exact general affiliate paid+fee proofs', {skip:disabled}, async()=>withFixture(async db=>{
 const c=await before(db),historical=source('pay_HistoricBeforeUpgrade')
 let lease=await svc(db,"select public.claim_reto_whop_sales_sync('live',false)")
 assert.equal(await importSale(db,lease,historical),'imported')
 assert.equal(await importSale(db,lease,general('pay_OtherBeforeProof')),'skipped')
 assert.equal(await finish(db,lease),true);await cooldown(db)
 const initialLedger=(await db.query('select * from public.reto_business_ledger')).rows
 await applyMigration(db,migration)
 lease=await svc(db,"select public.claim_reto_whop_sales_sync('live',false)")
 assert.equal(await importSale(db,lease,historical),'already_imported')
 assert.equal(await importSale(db,lease,general('pay_OtherBeforeProof')),'skipped')
 assert.equal(await finish(db,lease),true);await cooldown(db)
 assert.deepEqual((await db.query('select * from public.reto_business_ledger')).rows,initialLedger)
 const a=await successfulAttempt(db,'already_active')
 assert.equal(await record(db,a),'recorded')
 assert.deepEqual(await before(db),c)
 assert.equal(await one(db,'select quarantine_ready from public.reto_whop_inbox_control'),false)
 await simulateQuarantineReadyForIsolatedFixture(db)
 // Execute the real importer through the actual inbox completion RPC.
 const p=general('pay_ExactGeneral')
 await enqueue(db,'msg_General',p.paymentId)
 const b=await claim(db,1)
 assert.equal(await complete(db,b,b.jobs[0],p),'imported')
 assert.equal(await complete(db,b,b.jobs[0],p),'stale')
 assert.equal(await finish(db,b.syncLease),true);await cooldown(db)
 lease=await svc(db,"select public.claim_reto_whop_sales_sync('live',false)")
 assert.equal(await importSale(db,lease,p),'already_imported')
 assert.equal(await importSale(db,lease,source('pay_HistoricStillUnimported')),'imported')
 assert.equal(await importSale(db,lease,general('pay_MismatchedAffiliate',{affiliateId:'aff_Wrong'})),'skipped')
 assert.equal(await importSale(db,lease,general('pay_WrongSubject',{affiliateUserId:'user_Wrong'})),'skipped')
 assert.equal(await importSale(db,lease,general('pay_NoFee',{commissionMinor:0})),'invalid')
 await db.query('update public.whop_single_affiliate_connections set revision=3 where owner_id=$1',[owner])
 assert.equal(await importSale(db,lease,general('pay_StaleConnection')),'skipped')
 assert.equal(await importSale(db,lease,source('pay_OldSourceWithCurrentEligibility')),'imported')
 assert.equal(await importSale(db,lease,historical),'already_imported')
 assert.equal(await countCredits(db),4)
 const gross=await one(db,"select sum(gross_ars_minor)::int from public.reto_business_ledger where kind='credit'")
 assert.equal(gross,680000)
 assert.equal(await one(db,"select count(*)::int from public.reto_whop_sales_imports where affiliate_id=$1",[generalAff]),1)
 assert.equal(await one(db,"select count(*)::int from public.reto_whop_sales_imports where affiliate_id=$1",[sourcePayAff]),3)
 assert.deepEqual((await db.query('select * from public.reto_business_ledger where provider_event_id=$1',[initialLedger[0].provider_event_id])).rows,initialLedger)
 assert.equal(await finish(db,lease),true)
}))
