import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,owner} from './fixtures/reto-whop-sql-fixture.mjs'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const student='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726',admin='37cde110-6dc0-457f-adf2-aca62746788f',alex='4b07d2d8-c1e7-4663-8403-ff08c738fc55',foreignAdmin='00000000-0000-4000-8000-000000000099',alexSession='00000000-0000-4000-8000-000000000088',foreignSession='00000000-0000-4000-8000-000000000089',studentSession='00000000-0000-4000-8000-000000000085',adminSession='00000000-0000-4000-8000-000000000086',otherSession='00000000-0000-4000-8000-000000000087'
async function installRealHelper(db,file,name){const sql=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=sql.indexOf('create function public.'+name+'('),end=sql.indexOf('$$;',i);assert.ok(i>=0&&end>i);await db.exec(sql.slice(i,end+3))}
const read=(db,id=student,session=studentSession)=>svc(db,'select public.leer_reto_envio_demo_flor($1,$2)',[id,session])
const save=(db,id,session,revision,action)=>svc(db,'select public.actualizar_reto_envio_demo_flor($1,$2,$3,$4)',[id,session,revision,action])
const state=(role,estado,revision)=>({status:'ready',role,estado,revision})
test('actual private isolated demo: role/session authentication, CAS, exact retries, reset and no financial or PII state',{skip},async()=>{
 const db=await setupInboxFixture(PGlite)
 try{
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)')
  await installRealHelper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
  await installRealHelper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
  await db.query("insert into public.perfiles values($1,'alumna','activa'),($2,'admin','activa'),($3,'admin','activa'),($4,'admin','activa')",[student,admin,alex,foreignAdmin])
  await db.query("insert into auth.users values($1,'herramientas@mujerblack.com',now(),false,null),($2,'demo-admin@example.invalid',now(),false,null),($3,'demo-admin2@example.invalid',now(),false,null),($4,'unrelated@example.invalid',now(),false,null)",[student,admin,alex,foreignAdmin])
  await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day'),($3,$4,now()+interval '1 day'),($5,$6,now()+interval '1 day'),($7,$8,now()+interval '1 day'),($9,$10,now()+interval '1 day')",[studentSession,student,adminSession,admin,otherSession,owner,alexSession,alex,foreignSession,foreignAdmin])
  const ledgerBefore=await one(db,'select count(*)::int from public.reto_business_ledger')
  await applyMigration(db,'20261203211823_reto_demo_envios_flor.sql')
  assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.reto_demo_envios_flor'::regclass"),true)
  const cols=(await db.query("select column_name from information_schema.columns where table_name='reto_demo_envios_flor' order by ordinal_position")).rows.map(r=>r.column_name)
  assert.deepEqual(cols,['singleton','estado','revision','last_action','actor_role'])
  for(const role of ['anon','authenticated','service_role']){
   for(const p of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,"select has_table_privilege($1,'public.reto_demo_envios_flor',$2)",[role,p]),false)
   for(const f of ['leer_reto_envio_demo_flor(uuid,uuid)','actualizar_reto_envio_demo_flor(uuid,uuid,integer,text)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+f,'EXECUTE']),role==='service_role')
  }
  assert.deepEqual(await read(db),state('alumna','recibido',0))
  assert.deepEqual(await read(db,admin,adminSession),state('admin','recibido',0))
  assert.equal((await read(db,owner,otherSession)).status,'denied')
  assert.equal((await read(db,student,adminSession)).status,'denied')
  assert.equal((await save(db,student,studentSession,0,'preparar')).status,'denied')
  assert.equal((await save(db,admin,adminSession,0,'informar')).status,'denied')
  assert.equal((await save(db,admin,adminSession,0,'preparar')).status,'transition')
  assert.equal((await save(db,student,studentSession,-1,'reset')).status,'invalid')
  assert.deepEqual(await save(db,student,studentSession,0,'informar'),state('alumna','envio_pago_informado',1))
  assert.deepEqual(await save(db,student,studentSession,0,'informar'),state('alumna','envio_pago_informado',1))
  assert.equal((await read(db,alex,alexSession)).status,'denied')
  const existing=(await db.query('select * from public.reto_demo_envios_flor')).rows
  await applyMigration(db,'20261203215835_reto_demo_envios_second_admin.sql')
  assert.deepEqual((await db.query('select * from public.reto_demo_envios_flor')).rows,existing)
  for(const role of ['anon','authenticated','service_role'])assert.equal(await one(db,"select has_function_privilege($1,'public.reto_envio_demo_flor_role(uuid,uuid)','EXECUTE')",[role]),false)
  assert.deepEqual(await read(db,alex,alexSession),state('admin','envio_pago_informado',1))
  assert.equal((await read(db,alex,adminSession)).status,'denied')
  assert.equal((await read(db,foreignAdmin,foreignSession)).status,'denied')
  assert.equal((await save(db,foreignAdmin,foreignSession,1,'preparar')).status,'denied')
  assert.equal((await save(db,alex,alexSession,1,'informar')).status,'denied')
  assert.equal((await save(db,admin,adminSession,0,'reset')).status,'stale')
  assert.deepEqual(await read(db,admin,adminSession),state('admin','envio_pago_informado',1))
  assert.deepEqual(await save(db,alex,alexSession,1,'preparar'),state('admin','preparando',2))
  assert.deepEqual(await read(db,admin,adminSession),state('admin','preparando',2))
  assert.deepEqual(await save(db,admin,adminSession,1,'preparar'),state('admin','preparando',2))
  assert.equal((await save(db,student,studentSession,0,'informar')).status,'stale')
  assert.deepEqual(await read(db),state('alumna','preparando',2))
  assert.deepEqual(await save(db,student,studentSession,2,'reset'),state('alumna','recibido',3))
  assert.deepEqual(await save(db,student,studentSession,2,'reset'),state('alumna','recibido',3))
  assert.equal((await save(db,admin,adminSession,2,'reset')).status,'stale')
  assert.deepEqual(await save(db,admin,adminSession,3,'reset'),state('admin','recibido',4))
  assert.deepEqual(await save(db,alex,alexSession,4,'reset'),state('admin','recibido',5))
  assert.equal((await save(db,foreignAdmin,foreignSession,5,'reset')).status,'denied')
  assert.equal((await db.query('select count(*)::int as n from public.reto_demo_envios_flor')).rows[0].n,1)
  assert.equal(await one(db,'select count(*)::int from public.reto_business_ledger'),ledgerBefore)
  await db.query("update auth.sessions set not_after=now()-interval '1 day' where id=$1",[studentSession])
  assert.equal((await save(db,student,studentSession,4,'informar')).status,'denied')
  await db.query("update public.perfiles set estado='suspendida' where id=$1",[admin])
  assert.equal((await read(db,admin,adminSession)).status,'denied')
  await db.query("update public.perfiles set rol='alumna' where id=$1",[alex]);assert.equal((await read(db,alex,alexSession)).status,'denied')
 }finally{await db.close()}
})
