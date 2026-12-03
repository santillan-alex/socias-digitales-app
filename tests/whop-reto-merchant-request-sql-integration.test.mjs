import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

// Ephemeral in-memory PostgreSQL only. Never uses project credentials or live rows.
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const disabled=!PGlite?'Set SOCIAS_PGLITE_MODULE to a locally verified @electric-sql/pglite dist/index.js':false
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')
const migration=name=>read('supabase/migrations/'+name)
const seller='biz_wCQ2aqZn3wJXuV',owner='00000000-0000-4000-8000-000000000091',session='00000000-0000-4000-8000-000000000092',survey='00000000-0000-4000-8000-000000000093'
const user='user_SyntheticMerchant',client='app_SyntheticMerchant',code='synthetic-merchant'
const fn='public.request_whop_reto_merchant_approval(uuid,uuid,integer,text,text,text,integer)'
const sql='select '+fn.slice(0,fn.indexOf('('))+'($1,$2,$3,$4,$5,$6,$7) as result'
const args=(revision,overrides={})=>[owner,session,revision,client,user,code,1].map((value,i)=>Object.hasOwn(overrides,i)?overrides[i]:value)
const one=async(db,query,params=[])=>Object.values((await db.query(query,params)).rows[0]??{})[0]
const svc=async(db,params)=>{await db.exec('set role service_role');try{return await one(db,sql,params)}finally{await db.exec('reset role')}}

test('new Reto affiliate request reproduces submitted_at failure then succeeds with intact ACL and one durable consent', {skip:disabled}, async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create table public.perfiles(id uuid primary key,rol text,estado text);
   create table public.reto_diciembre_membresias(usuaria_id uuid primary key,estado text);
   create table public.catalogo_personal_aliases(owner_id uuid primary key,muestra_publica boolean,version_consentimiento_muestra integer,slug text,revision_muestra integer);
   create table public.reto_encuesta_versiones(id uuid primary key,version integer,edicion text,estado text);
   create table public.reto_encuesta_respuestas(usuaria_id uuid primary key,version_id uuid,version integer,edicion text,completado_at timestamptz);`)
  // The baseline actual connection table has submitted_at NOT NULL without a default.
  await db.exec(await read('supabase/whop-single-affiliate-proposed.sql'))
  await db.exec('alter table public.whop_single_affiliate_connections add column proof_kind text,add column proof_product_id text;')
  await db.exec(await migration('20261202211225_whop_oauth_verified_user_identity.sql'))
  await db.exec(await migration('20261203011550_whop_reto_merchant_approval.sql'))
  await db.query("insert into public.perfiles values($1,'alumna','activa')",[owner])
  await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[owner])
  await db.query('insert into auth.sessions values($1,$2,null)',[session,owner])
  await db.query("insert into public.reto_diciembre_membresias values($1,'pendiente')",[owner])
  await db.query("insert into public.catalogo_personal_aliases values($1,true,3,'synthetic-merchant',2)",[owner])
  await db.query("insert into public.reto_encuesta_versiones values($1,1,'reto-diciembre-2026','publicada')",[survey])
  await db.query("insert into public.reto_encuesta_respuestas values($1,$2,1,'reto-diciembre-2026',now())",[owner,survey])
  await db.query("insert into public.whop_oauth_verified_identities values($1,$2,'https://api.whop.com',$3,now()-interval '1 day',now()+interval '7 days',null)",[owner,user,client])
  await assert.rejects(svc(db,args(null)),error=>error.code==='23502'&&error.message.includes('submitted_at'))
  assert.equal(await one(db,'select count(*)::int from public.whop_single_affiliate_connections'),0)
  assert.equal(await one(db,'select count(*)::int from public.whop_reto_merchant_requests'),0)
  const metadata=()=>db.query('select oid::text,prosecdef,proacl::text,proconfig::text from pg_proc where oid=to_regprocedure($1)',[fn]).then(r=>r.rows[0])
  const before=await metadata()
  await db.exec(await migration('20261203031700_whop_reto_merchant_request_submitted_at.sql'))
  assert.deepEqual(await metadata(),before)
  for(const role of ['anon','authenticated','service_role'])assert.equal(await one(db,"select has_function_privilege($1,$2,'EXECUTE')",[role,fn]),role==='service_role')
  assert.deepEqual(await svc(db,args(null,{1:'00000000-0000-4000-8000-000000000099'})),{status:'denied'})
  assert.deepEqual(await svc(db,args(null,{4:'user_Unrelated'})),{status:'blocked'})
  assert.deepEqual(await svc(db,args(null)),{status:'requested',revision:1})
  assert.deepEqual((await db.query('select owner_id,seller_id,state,revision,showcase_revision,submitted_at is not null as submitted,code,reference,affiliate_id,whop_user_id from public.whop_single_affiliate_connections')).rows,[{owner_id:owner,seller_id:seller,state:'pendiente',revision:1,showcase_revision:2,submitted:true,code,reference:code,affiliate_id:null,whop_user_id:null}])
  assert.deepEqual((await db.query('select owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version from public.whop_reto_merchant_requests')).rows,[{owner_id:owner,seller_id:seller,whop_user_id:user,client_id:client,code,reference:code,connection_revision:1,showcase_revision:2,consent_version:1}])
  assert.deepEqual(await svc(db,args(null)),{status:'stale'})
  assert.deepEqual(await svc(db,args(1)),{status:'requested',revision:1})
  assert.equal(await one(db,'select count(*)::int from public.whop_single_affiliate_connections'),1)
  assert.equal(await one(db,'select count(*)::int from public.whop_reto_merchant_requests'),1)
  assert.equal(await one(db,'select count(*)::int from public.whop_reto_merchant_approval_attempts'),0)
  assert.equal(await one(db,'select estado from public.reto_diciembre_membresias'),'pendiente')
 }finally{await db.close()}
})

test('automatic reviewed product proof with exact preceding student consent permits one explicit general merchant approval; no binding rewrite', {skip:disabled}, async()=>{
 const db=new PGlite(),actor='00000000-0000-4000-8000-000000000094',adminSession='00000000-0000-4000-8000-000000000095'
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create table public.perfiles(id uuid primary key,rol text,estado text);
   create table public.reto_diciembre_membresias(usuaria_id uuid primary key,estado text);
   create table public.catalogo_personal_aliases(owner_id uuid primary key,muestra_publica boolean,version_consentimiento_muestra integer,slug text,revision_muestra integer);
   create table public.reto_encuesta_versiones(id uuid primary key,version integer,edicion text,estado text);
   create table public.reto_encuesta_respuestas(usuaria_id uuid primary key,version_id uuid,version integer,edicion text,completado_at timestamptz);`)
  await db.exec(await read('supabase/whop-single-affiliate-proposed.sql'))
  const native=await migration('20261202204136_whop_native_binding_and_commercial_test_pilot.sql')
  // Use precisely the production typed-binding DDL, omitting the unrelated pilot functions.
  const typed=native.slice(native.indexOf('alter table public.whop_single_affiliate_connections\n add column proof_kind'),native.indexOf('CREATE OR REPLACE FUNCTION public.guardar_alias_catalogo_personal'))
  assert.match(typed,/whop_single_affiliate_typed_proof_check/)
  await db.exec(typed)
  await db.exec(await migration('20261202211225_whop_oauth_verified_user_identity.sql'))
  await db.exec(await migration('20261203011550_whop_reto_merchant_approval.sql'))
  await db.exec(await migration('20261203031700_whop_reto_merchant_request_submitted_at.sql'))
  await db.query("insert into public.perfiles values($1,'alumna','activa'),($2,'admin','activa')",[owner,actor])
  await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null),($2,'admin@example.invalid',now(),false,null)",[owner,actor])
  await db.query('insert into auth.sessions values($1,$2,null),($3,$4,null)',[session,owner,adminSession,actor])
  await db.query("insert into public.reto_diciembre_membresias values($1,'pendiente')",[owner])
  await db.query("insert into public.catalogo_personal_aliases values($1,true,3,'synthetic-merchant',2)",[owner])
  await db.query("insert into public.reto_encuesta_versiones values($1,1,'reto-diciembre-2026','publicada')",[survey])
  await db.query("insert into public.reto_encuesta_respuestas values($1,$2,1,'reto-diciembre-2026',now())",[owner,survey])
  await db.query("insert into public.whop_oauth_verified_identities values($1,$2,'https://api.whop.com',$3,now()-interval '1 day',now()+interval '7 days',null)",[owner,user,client])
  assert.deepEqual(await svc(db,args(null)),{status:'requested',revision:1})
  const run=async(name,params)=>{await db.exec('set role service_role');try{return await one(db,'select public.'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+')',params)}finally{await db.exec('reset role')}}
  const adminArgs=rev=>[actor,adminSession,owner,rev,client]
  const available=rev=>run('read_whop_reto_merchant_approval',adminArgs(rev))
  assert.equal(await available(1),'ready')
  const helper='public.whop_reto_merchant_request_context(uuid,integer,text)'
  const metadata=()=>db.query('select oid::text,prosecdef,proacl::text,proconfig::text from pg_proc where oid=to_regprocedure($1)',[helper]).then(r=>r.rows[0])
  const original=await metadata()
  await db.exec(await migration('20261203032623_whop_reto_merchant_reviewed_product_upgrade.sql'))
  assert.deepEqual(await metadata(),original)
  for(const role of ['anon','authenticated','service_role'])assert.equal(await one(db,"select has_function_privilege($1,$2,'EXECUTE')",[role,helper]),false)
  assert.equal(await available(1),'ready','ordinary pending approval intact')
  await db.query(`update public.whop_single_affiliate_connections set state='revisada',revision=2,affiliate_id='apaf_Fixture',whop_user_id=$2,proof_kind='product_affiliate',proof_product_id='prod_Fixture',reviewed_at=statement_timestamp() where owner_id=$1`,[owner,user])
  assert.equal(await available(2),'waiting','active membership required on already reviewed row')
  await db.query("update public.reto_diciembre_membresias set estado='aprobada' where usuaria_id=$1",[owner])
  assert.equal(await available(2),'ready')
  assert.equal(await available(1),'waiting')
  assert.equal(await run('read_whop_reto_merchant_approval',[owner,session,owner,2,client]),'denied')
  assert.equal((await run('claim_whop_reto_merchant_approval',[owner,session,owner,2,client])).status,'denied')
  assert.equal(await run('read_whop_reto_merchant_approval',[actor,adminSession,owner,2,'app_Other']),'waiting')
  for(const invalid of [
   "update public.whop_reto_merchant_requests set connection_revision=2",
   "update public.whop_reto_merchant_requests set reference='another'",
   "update public.whop_reto_merchant_requests set code='another'",
   "update public.whop_reto_merchant_requests set whop_user_id='user_Other'",
   "update public.whop_reto_merchant_requests set showcase_revision=3",
   "update public.whop_reto_merchant_requests set consented_at=now()+interval '1 hour'",
   "update public.whop_single_affiliate_connections set reviewed_by='"+actor+"'",
   "update public.whop_single_affiliate_connections set whop_user_id='user_Other'",
   "update public.whop_single_affiliate_connections set proof_kind='legacy_affiliate',affiliate_id='aff_Fixture',proof_product_id=null",
   "update public.catalogo_personal_aliases set revision_muestra=3",
   "update public.catalogo_personal_aliases set muestra_publica=false",
   "update public.reto_diciembre_membresias set estado='revocada'",
   "update public.whop_oauth_verified_identities set revoked_at=now()",
   "delete from public.whop_reto_merchant_requests"
  ]){
   await db.exec('begin')
   try{await db.exec(invalid);assert.equal(await available(2),'waiting',invalid)}finally{await db.exec('rollback')}
  }
  const priorRows=()=>db.query('select * from public.whop_single_affiliate_connections').then(r=>r.rows)
  const before=await priorRows()
  const initial=await run('claim_whop_reto_merchant_approval',adminArgs(2))
  assert.equal(initial.status,'claimed')
  assert.equal(initial.user_id,user);assert.equal(initial.code,code);assert.equal(initial.reference,code);assert.equal(initial.showcase_revision,2)
  assert.equal(await available(2),'claimed')
  assert.equal((await run('claim_whop_reto_merchant_approval',adminArgs(2))).status,'attempt_exists')
  await db.exec('begin')
  try{await db.exec("update public.catalogo_personal_aliases set muestra_publica=false");assert.equal(await run('confirm_whop_reto_merchant_write',[...adminArgs(2),initial.attempt_id]),false)}finally{await db.exec('rollback')}
  assert.equal(await run('confirm_whop_reto_merchant_write',[...adminArgs(2),initial.attempt_id]),true)
  assert.equal(await run('confirm_whop_reto_merchant_write',[...adminArgs(2),initial.attempt_id]),false)
  assert.deepEqual(await priorRows(),before,'binding/connection untouched by claim')
  assert.equal(await one(db,'select connection_revision from public.whop_reto_merchant_requests'),1)
  assert.equal(await one(db,'select count(*)::int from public.whop_reto_merchant_approval_attempts'),1)
  assert.equal(await one(db,'select estado from public.reto_diciembre_membresias'),'aprobada')
 }finally{await db.close()}
})
