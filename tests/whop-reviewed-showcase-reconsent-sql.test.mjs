import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import {setupInboxFixture,applyMigration,one,svc,client,owner,seller,uid,countCredits} from './fixtures/reto-whop-sql-fixture.mjs'
const modulePath=process.env.SOCIAS_PGLITE_MODULE
const PGlite=modulePath?(await import(pathToFileURL(modulePath).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const admin='00000000-0000-4000-8000-000000000085',staffSession='00000000-0000-4000-8000-000000000086',ownSession='00000000-0000-4000-8000-000000000087',code='synthetic',affiliate='aff_SyntheticInbox'
const mig='20261203222500_whop_reviewed_showcase_reconsent.sql'
async function fixture(fn){const db=await setupInboxFixture(PGlite);try{
 await db.exec(`alter table public.whop_single_affiliate_connections add column code text,add column reference text,add column revision integer,add column submitted_at timestamptz,add column reviewed_at timestamptz,add column reviewed_by uuid;create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);`)
 const identity=await readFile(new URL('../supabase/migrations/20261202211225_whop_oauth_verified_user_identity.sql',import.meta.url),'utf8')
 const i=identity.indexOf('create function public.whop_oauth_session_is_active(');await db.exec(identity.slice(i,identity.indexOf('\ncomment on table',i)))
 for(const file of ['20261203011550_whop_reto_merchant_approval.sql','20261203031700_whop_reto_merchant_request_submitted_at.sql','20261203032623_whop_reto_merchant_reviewed_product_upgrade.sql','20261203032844_whop_reto_merchant_general_proof_ledger.sql','20261203155000_whop_reto_merchant_safe_read_retry.sql'])await applyMigration(db,file)
 await db.query("insert into public.perfiles values($1,'admin','activa')",[admin])
 await db.query("insert into auth.users values($1,'fixture-admin@example.invalid',now(),false,null)",[admin])
 await db.query('insert into auth.sessions values($1,$2,null),($3,$4,null)',[staffSession,admin,ownSession,owner])
 await db.query("update public.whop_single_affiliate_connections set state='pendiente',affiliate_id=null,whop_user_id=null,proof_kind=null,proof_product_id=null,code=$2,reference=$2,revision=7,submitted_at=now()-interval '10 minutes',reviewed_at=null,reviewed_by=null,showcase_revision=2 where owner_id=$1",[owner,code])
 await db.query("update public.catalogo_personal_aliases set revision_muestra=2 where owner_id=$1",[owner])
 await db.query("update public.reto_diciembre_membresias set estado='pendiente' where usuaria_id=$1",[owner])
 await db.query("insert into public.whop_reto_merchant_requests(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version,consented_at) values($1,$2,$3,$4,$5,$5,7,2,1,now()-interval '10 minutes')",[owner,seller,uid,client,code])
 await applyMigration(db,mig)
 await fn(db)
 }finally{await db.close()}}
const ctx=(db,actor=admin,sess=staffSession,expected=7)=>svc(db,'select public.leer_whop_reto_pendiente_verificacion($1,$2,$3,$4,$5)',[actor,sess,owner,expected,client])
const rebind=(db,{actor=owner,sess=ownSession,expected=5,old=4,next=8,alias='synthetic',user=uid,username=code,aff=affiliate,ref=code,confirmed=true}={})=>svc(db,'select public.revalidar_reto_whop_showcase_propio($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[actor,sess,expected,old,next,alias,client,user,username,aff,ref,confirmed])
const rows=(db,t)=>db.query('select * from public.'+t).then(r=>r.rows)
test('actual pending context verifies current consent read-only, stale revision and any reserved dispatch blocked',{skip},async()=>fixture(async db=>{
 const before=await rows(db,'whop_single_affiliate_connections'),req=await rows(db,'whop_reto_merchant_requests')
 for(const role of ['anon','authenticated','service_role']){
  for(const f of ['leer_whop_reto_pendiente_verificacion(uuid,uuid,uuid,integer,text)','revalidar_reto_whop_showcase_propio(uuid,uuid,integer,integer,integer,text,text,text,text,text,text,boolean)'])assert.equal(await one(db,"select has_function_privilege($1,$2,'EXECUTE')",[role,'public.'+f]),role==='service_role')
  assert.equal(await one(db,"select has_table_privilege($1,'public.whop_reto_showcase_revalidations','SELECT')",[role]),false)
 }
 assert.equal((await ctx(db)).status,'ready')
 assert.equal((await ctx(db,admin,staffSession,5)).status,'stale')
 assert.equal((await ctx(db,owner,ownSession)).status,'denied')
 assert.equal((await ctx(db,admin,ownSession)).status,'denied')
 assert.equal((await rows(db,'whop_reto_merchant_approval_attempts')).length,0)
 for(const change of ["update public.catalogo_personal_aliases set muestra_publica=false","update public.whop_oauth_verified_identities set revoked_at=now()","update public.whop_reto_merchant_requests set connection_revision=6","update public.reto_diciembre_membresias set estado='revocada'"]){
  await db.exec('begin');try{await db.exec(change);assert.equal((await ctx(db)).status,'blocked')}finally{await db.exec('rollback')}
 }
 const claim=await svc(db,'select public.claim_whop_reto_merchant_approval($1,$2,$3,$4,$5)',[admin,staffSession,owner,7,client])
 assert.equal(claim.status,'claimed');assert.equal((await ctx(db)).status,'blocked')
 await db.query("update public.whop_reto_merchant_approval_attempts set outcome='read_unavailable',finished_at=now() where owner_id=$1",[owner])
 const attempt=await rows(db,'whop_reto_merchant_approval_attempts')
 assert.equal((await ctx(db)).status,'ready')
 assert.deepEqual(await rows(db,'whop_reto_merchant_approval_attempts'),attempt)
 await db.query('update public.whop_reto_merchant_approval_attempts set dispatch_reserved_at=claimed_at where owner_id=$1',[owner])
 assert.equal((await ctx(db)).status,'blocked')
 assert.deepEqual(await rows(db,'whop_single_affiliate_connections'),before);assert.deepEqual(await rows(db,'whop_reto_merchant_requests'),req);assert.equal(await countCredits(db),0)
}))
test('actual owner-only legacy reconsent exact live proof CAS leaves all historical rows untouched',{skip},async()=>fixture(async db=>{
 // Earlier authentic approval attempt is independent of current re-consent.
 const attempt=await svc(db,'select public.claim_whop_reto_merchant_approval($1,$2,$3,$4,$5)',[admin,staffSession,owner,7,client])
 assert.equal(attempt.status,'claimed')
 assert.equal(await svc(db,'select public.confirm_whop_reto_merchant_write($1,$2,$3,$4,$5,$6)',[admin,staffSession,owner,7,client,attempt.attempt_id]),true)
 await db.query("update public.whop_reto_merchant_approval_attempts set outcome='created',finished_at=now() where owner_id=$1",[owner])
 await db.query("update public.whop_single_affiliate_connections set state='revisada',affiliate_id=$2,whop_user_id=$3,proof_kind='legacy_affiliate',proof_product_id=null,revision=5,showcase_revision=4,reviewed_at=now() where owner_id=$1",[owner,affiliate,uid])
 await db.query("update public.whop_reto_merchant_requests set connection_revision=4,showcase_revision=4 where owner_id=$1",[owner])
 await db.query("update public.catalogo_personal_aliases set revision_muestra=8 where owner_id=$1",[owner])
 await db.query("update public.reto_diciembre_membresias set estado='aprobada' where usuaria_id=$1",[owner])
 const conn=(await rows(db,'whop_single_affiliate_connections'))[0],history=await rows(db,'whop_reto_merchant_approval_attempts'),request=await rows(db,'whop_reto_merchant_requests'),alias=await rows(db,'catalogo_personal_aliases'),member=await rows(db,'reto_diciembre_membresias'),proofs=await rows(db,'whop_reto_merchant_general_proofs')
 for(const opts of [{actor:admin,sess:staffSession},{sess:staffSession},{confirmed:false},{expected:4},{old:3},{next:7},{alias:'wrong'},{user:'user_Other'},{username:'different'},{aff:'aff_Other'},{ref:'different'}])assert.notEqual((await rebind(db,opts)).status,'ok')
 for(const change of ["update public.catalogo_personal_aliases set muestra_publica=false","update public.whop_oauth_verified_identities set revoked_at=now()","update public.reto_diciembre_membresias set estado='revocada'","update public.whop_single_affiliate_connections set proof_kind='product_affiliate',proof_product_id='prod_x',affiliate_id='apaf_x'"]){
  await db.exec('begin');try{await db.exec(change);assert.notEqual((await rebind(db)).status,'ok')}finally{await db.exec('rollback')}
 }
 assert.equal((await rows(db,'whop_reto_showcase_revalidations')).length,0)
 assert.deepEqual(await rebind(db),{status:'ok',revision:6,showcase_revision:8})
 assert.deepEqual((await rows(db,'whop_single_affiliate_connections'))[0],{...conn,revision:6,showcase_revision:8})
 assert.equal((await rebind(db)).status,'stale')
 const audit=await rows(db,'whop_reto_showcase_revalidations');assert.equal(audit.length,1);assert.equal(audit[0].old_connection_revision,5);assert.equal(audit[0].new_showcase_revision,8);assert.equal(audit[0].affiliate_id,affiliate)
 for(const [name,expected] of [['whop_reto_merchant_approval_attempts',history],['whop_reto_merchant_requests',request],['catalogo_personal_aliases',alias],['reto_diciembre_membresias',member],['whop_reto_merchant_general_proofs',proofs]])assert.deepEqual(await rows(db,name),expected)
 // New explicit showcase consent can be revalidated again without changing
 // the original merchant request or duplicating its historic attempt.
 await db.query("update public.catalogo_personal_aliases set revision_muestra=9 where owner_id=$1",[owner])
 assert.deepEqual(await rebind(db,{expected:6,old:8,next:9}),{status:'ok',revision:7,showcase_revision:9})
 assert.deepEqual((await rows(db,'whop_single_affiliate_connections'))[0],{...conn,revision:7,showcase_revision:9})
 assert.equal((await rows(db,'whop_reto_showcase_revalidations')).length,2)
 assert.deepEqual(await rows(db,'whop_reto_merchant_approval_attempts'),history);assert.deepEqual(await rows(db,'whop_reto_merchant_requests'),request)
 assert.equal(await countCredits(db),0)
}))
