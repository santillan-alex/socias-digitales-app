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
