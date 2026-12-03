import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import {setupInboxFixture,applyMigration,one,svc,client,owner,seller,uid,countCredits} from './fixtures/reto-whop-sql-fixture.mjs'

// Ephemeral in-memory PostgreSQL only: no project credentials, real users, or provider writes.
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const disabled=!PGlite?'Set SOCIAS_PGLITE_MODULE to a verified local PGlite installation':false
const migration='20261203155000_whop_reto_merchant_safe_read_retry.sql'
const admin='00000000-0000-4000-8000-000000000085',session='00000000-0000-4000-8000-000000000086',other='00000000-0000-4000-8000-000000000087',code='synthetic'
const args=[admin,session,owner,1,client]
const names={read:'read_whop_reto_merchant_approval',claim:'claim_whop_reto_merchant_approval',retry:'claim_whop_reto_merchant_read_retry',reserve:'confirm_whop_reto_merchant_write'}
const run=(db,fn,params=args)=>svc(db,'select public.'+names[fn]+'('+params.map((_,i)=>'$'+(i+1)).join(',')+')',params)
const retry=(db,params=args,confirm=true)=>run(db,'retry',[...params,confirm])
const reserve=(db,id)=>run(db,'reserve',[...args,id])
const attempt=(db)=>db.query('select * from public.whop_reto_merchant_approval_attempts where owner_id=$1',[owner]).then(r=>r.rows[0])
const history=(db)=>db.query('select * from public.whop_reto_merchant_read_retry_history order by retried_at').then(r=>r.rows)
const finish=async(db,outcome='read_unavailable',older=true)=>{
 // Move synthetic timestamps backwards only inside this isolated fixture, so
 // tests need not sleep through the production cooldown.
 if(older)await db.query("update public.whop_reto_merchant_approval_attempts set claimed_at=now()-interval '2 minutes' where owner_id=$1",[owner]);
 await db.exec('set role service_role')
 try{await db.query(`update public.whop_reto_merchant_approval_attempts set outcome=$2,finished_at=now()${older?"-interval '90 seconds'":''} where owner_id=$1 and outcome='claimed'`,[owner,outcome])}finally{await db.exec('reset role')}
}
async function withFixture(body){
 const db=await setupInboxFixture(PGlite)
 try{
  await db.exec(`alter table public.whop_single_affiliate_connections add column code text,add column reference text,add column revision integer,add column submitted_at timestamptz,add column reviewed_at timestamptz,add column reviewed_by uuid;
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);`)
  const identity=await readFile(new URL('../supabase/migrations/20261202211225_whop_oauth_verified_user_identity.sql',import.meta.url),'utf8')
  await db.exec(identity.slice(identity.indexOf('create function public.whop_oauth_session_is_active('),identity.indexOf('\ncomment on table',identity.indexOf('create function public.whop_oauth_session_is_active('))))
  await applyMigration(db,'20261203011550_whop_reto_merchant_approval.sql')
  await applyMigration(db,'20261203031700_whop_reto_merchant_request_submitted_at.sql')
  await applyMigration(db,'20261203032623_whop_reto_merchant_reviewed_product_upgrade.sql')
  await db.query("update public.whop_single_affiliate_connections set state='pendiente',affiliate_id=null,whop_user_id=null,proof_kind=null,proof_product_id=null,code=$2,reference=$2,revision=1,submitted_at=now()-interval '10 minutes',reviewed_at=null,reviewed_by=null where owner_id=$1",[owner,code])
  await db.query("update public.reto_diciembre_membresias set estado='pendiente' where usuaria_id=$1",[owner])
  await db.query("insert into public.whop_reto_merchant_requests(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version,consented_at) values($1,$2,$3,$4,$5,$5,1,1,1,now()-interval '10 minutes')",[owner,seller,uid,client,code])
  await db.query("insert into public.perfiles values($1,'admin','activa')",[admin])
  await db.query("insert into auth.users values($1,'admin@example.invalid',now(),false,null)",[admin])
  await db.query('insert into auth.sessions values($1,$2,null)',[session,admin])
  await applyMigration(db,'20261203032844_whop_reto_merchant_general_proof_ledger.sql')
  assert.equal(await run(db,'read'),'ready')
  const before=(await db.query('select * from public.whop_single_affiliate_connections')).rows
  await applyMigration(db,migration)
  await body(db)
  assert.deepEqual((await db.query('select * from public.whop_single_affiliate_connections')).rows,before,'all connection bindings remain untouched')
  assert.equal(await countCredits(db),0)
  assert.equal(await one(db,'select estado from public.reto_diciembre_membresias where usuaria_id=$1',[owner]),'pendiente')
 }finally{await db.close()}
}

test('read failure with no dispatch only: durable archive, explicit bounded retry, old UUID stale, exact new reservation', {skip:disabled}, async()=>withFixture(async db=>{
 const helper='public.whop_reto_merchant_read_retry_allowed(public.whop_reto_merchant_approval_attempts,jsonb,integer,text)'
 const fn='public.claim_whop_reto_merchant_read_retry(uuid,uuid,uuid,integer,text,boolean)'
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one(db,'select has_function_privilege($1,$2,\'EXECUTE\')',[role,helper]),false)
  assert.equal(await one(db,'select has_function_privilege($1,$2,\'EXECUTE\')',[role,fn]),role==='service_role')
  for(const priv of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.whop_reto_merchant_read_retry_history',priv]),false)
 }
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.whop_reto_merchant_read_retry_history'::regclass"),true)
 assert.equal(await run(db,'read'),'ready')
 assert.equal((await retry(db)).status,'attempt_exists','a retry never creates first attempt')
 const first=await run(db,'claim');assert.equal(first.status,'claimed')
 assert.equal((await retry(db)).status,'attempt_exists','no retry while in flight')
 await finish(db,'read_unavailable',false)
 assert.equal(await run(db,'read'),'read_unavailable','60-second cooldown changes no status')
 assert.equal((await retry(db)).status,'attempt_exists');assert.equal((await history(db)).length,0)
 await db.query("update public.whop_reto_merchant_approval_attempts set claimed_at=now()-interval '2 minutes',finished_at=now()-interval '90 seconds' where owner_id=$1",[owner]);
 const failed=await attempt(db)
 assert.equal(await run(db,'read'),'read_retry_ready')
 assert.equal((await run(db,'claim')).status,'attempt_exists','old ordinary claim cannot retry')
 assert.equal((await retry(db,args,false)).status,'denied')
 assert.equal((await retry(db,[admin,other,owner,1,client])).status,'denied')
 assert.equal((await retry(db,[admin,session,owner,2,client])).status,'blocked')
 assert.equal((await retry(db,[admin,session,owner,1,'app_Other'])).status,'blocked')
 // Revoked consent and reused identity are rejected before rotating history.
 for(const change of ["update public.catalogo_personal_aliases set muestra_publica=false","update public.reto_diciembre_membresias set estado='revocada'","update public.whop_oauth_verified_identities set revoked_at=now()","update public.whop_reto_merchant_requests set reference='different'"]){
  await db.exec('begin');try{await db.exec(change);assert.equal((await retry(db)).status,'blocked',change);assert.notEqual(await run(db,'read'),'read_retry_ready')}finally{await db.exec('rollback')}
 }
 // Even a contradictory preflight outcome cannot retry if a write was reserved.
 await db.exec('begin');try{await db.query('update public.whop_reto_merchant_approval_attempts set dispatch_reserved_at=claimed_at where owner_id=$1',[owner]);assert.equal((await retry(db)).status,'attempt_exists');assert.equal(await run(db,'read'),'read_unavailable')}finally{await db.exec('rollback')}
 // One transaction retires the first exact attempt. A second caller sees claimed.
 const second=await retry(db);assert.equal(second.status,'claimed');assert.notEqual(second.attempt_id,first.attempt_id)
 assert.equal((await retry(db)).status,'attempt_exists');assert.equal(await reserve(db,first.attempt_id),false)
 let h=await history(db);assert.equal(h.length,1);assert.equal(h[0].attempt_id,first.attempt_id);assert.equal(h[0].outcome,failed.outcome);assert.equal(h[0].dispatch_reserved_at,null);assert.equal(h[0].claimed_by,failed.claimed_by);assert.deepEqual(h[0].finished_at,failed.finished_at)
 assert.equal((await attempt(db)).attempt_id,second.attempt_id)
 await finish(db)
 const third=await retry(db);assert.equal(third.status,'claimed');assert.notEqual(third.attempt_id,second.attempt_id)
 assert.equal(await reserve(db,second.attempt_id),false)
 h=await history(db);assert.equal(h.length,2)
 await db.exec('begin');try{await finish(db);assert.equal(await run(db,'read'),'read_unavailable');assert.equal((await retry(db)).status,'attempt_exists','maximum third attempt is terminal');assert.equal((await history(db)).length,2)}finally{await db.exec('rollback')}
 assert.equal(await reserve(db,third.attempt_id),true);assert.equal(await reserve(db,third.attempt_id),false)
 // Neither old active attempt UUID can ever dispatch again. No actual provider calls in this fixture.
 assert.equal(await reserve(db,first.attempt_id),false)
 assert.equal((await retry(db)).status,'attempt_exists')
 await db.exec('set role service_role');try{await assert.rejects(db.exec('delete from public.whop_reto_merchant_read_retry_history'),/permission denied/i)}finally{await db.exec('reset role')}
}))

test('all other outcomes and dispatch reservations remain terminal; ordinary completion is unchanged', {skip:disabled}, async()=>withFixture(async db=>{
 const first=await run(db,'claim');assert.equal(first.status,'claimed')
 for(const outcome of ['blocked','identity_unconfirmed','write_denied','write_unconfirmed','already_active','created']){
  await db.exec('begin');try{if(outcome==='created')assert.equal(await reserve(db,first.attempt_id),true);await finish(db,outcome,false);assert.equal(await run(db,'read'),outcome);assert.equal((await retry(db)).status,'attempt_exists');assert.equal((await history(db)).length,0)}finally{await db.exec('rollback')}
 }
 assert.equal(await reserve(db,first.attempt_id),true)
 await finish(db,'read_unavailable',false)
 assert.equal((await retry(db)).status,'attempt_exists')
 assert.equal(await run(db,'read'),'read_unavailable')
}))
