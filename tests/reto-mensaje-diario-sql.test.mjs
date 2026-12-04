import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,one,svc,applyMigration} from './fixtures/reto-whop-sql-fixture.mjs'
const modulePath=process.env.SOCIAS_PGLITE_MODULE
const PGlite=modulePath?(await import(pathToFileURL(modulePath).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE':false
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const admin=id(10),admin2=id(11),alumna=id(12),aSession=id(20),bSession=id(21),uSession=id(22)
async function helper(db,file,name){const s=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=s.indexOf('create function public.'+name+'('),end=s.indexOf('$$;',i);assert.ok(i>=0&&end>i);await db.exec(s.slice(i,end+3))}
test('real SQL migration: RLS, active admin exact session, independent scheduling, CAS and fallback state',{skip},async()=>{
 const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table public.perfiles(id uuid primary key,rol text,estado text);create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);")
 await helper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active');await helper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
 for(const [u,role,s] of [[admin,'admin',aSession],[admin2,'admin',bSession],[alumna,'alumna',uSession]]){await db.query('insert into public.perfiles values($1,$2,\'activa\')',[u,role]);await db.query("insert into auth.users values($1,'synthetic@example.invalid',now(),false,null)",[u]);await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,u])}
 await applyMigration(db,'20261204120500_reto_mensajes_diarios.sql')
 const table='public.reto_mensajes_diarios';assert.equal(await one(db,"select relrowsecurity from pg_class where oid=$1::regclass",[table]),true)
 for(const role of ['anon','authenticated','service_role']){
  for(const verb of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,verb]),role==='service_role'&&verb==='SELECT')
  for(const f of ['leer_reto_mensajes_diarios_admin(uuid,uuid)','guardar_reto_mensaje_diario_admin(uuid,uuid,date,integer,text,text,text,boolean)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+f,'EXECUTE']),role==='service_role')
 }
 const list=(u=admin,s=aSession)=>svc(db,'select public.leer_reto_mensajes_diarios_admin($1,$2)',[u,s])
 const save=(u=admin,s=aSession,fecha='2026-12-31',revision=0,mensaje='Mensaje de prueba',activo=true)=>svc(db,'select public.guardar_reto_mensaje_diario_admin($1,$2,$3,$4,$5,$6,$7,$8)',[u,s,fecha,revision,'Vamos juntas',mensaje,'agenda',activo])
 assert.deepEqual(await list(),{status:'ok',mensajes:[]})
 assert.deepEqual(await list(admin,bSession),{status:'denied'});assert.equal((await save(alumna,uSession)).status,'denied')
 assert.equal((await save(admin,aSession,'2027-01-01')).status,'invalid')
 const today=await one(db,"select ((statement_timestamp() at time zone 'America/Argentina/Cordoba')::date)::text")
 if(today>'2026-12-31'){assert.equal((await save()).status,'invalid');return}
 const first=await save();assert.equal(first.status,'ok');assert.equal(first.revision,1);assert.equal(first.mensaje,'Mensaje de prueba')
 assert.equal((await save(admin2,bSession,'2026-12-31',0,'No sobrescribir')).status,'stale')
 assert.equal((await save(admin2,bSession,'2026-12-31',1,'Edición aprobada')).revision,2)
 assert.deepEqual((await list()).mensajes,[{fecha:'2026-12-31',apertura:'Vamos juntas',mensaje:'Edición aprobada',accion:'agenda',activo:true,revision:2}])
 assert.equal((await save(admin,aSession,'2026-12-31',2,'Edición aprobada',false)).activo,false)
 assert.equal((await list()).mensajes[0].revision,3);assert.equal(await one(db,'select count(*)::int from public.reto_mensajes_diarios'),1)
 await db.query('update public.perfiles set estado=\'inactiva\' where id=$1',[admin]);assert.deepEqual(await list(),{status:'denied'});assert.equal((await save(admin,aSession,'2026-12-31',3)).status,'denied')
 }finally{await db.close()}
})
