import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,countCredits,owner} from './fixtures/reto-whop-sql-fixture.mjs'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE':false
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),admin=id(83),session=id(84),other=id(85),otherSession=id(86),welcome=id(300),envios=id(301),a=id(302),b=id(303),free=id(304)
const key=n=>'reto-diciembre/'+n+'/private-fixture.mp4'
async function helper(db,file,name){const s=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=s.indexOf('create function public.'+name+'(');await db.exec(s.slice(i,s.indexOf('$$;',i)+3))}
async function fixture(fn,{ambiguous=false}={}){
 const db=await setupInboxFixture(PGlite);try{
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create table public.reto_diciembre_clases(id uuid primary key,titulo text not null,descripcion text not null default \'\',orden integer not null,activo boolean not null,video_key text);grant select,insert,update on public.reto_diciembre_clases to service_role;')
  await helper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
  await helper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
  for(const [u,s,role] of [[admin,session,'admin'],[other,otherSession,'alumna']]){
   await db.query("insert into public.perfiles values($1,$2,'activa')",[u,role])
   await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[u])
   await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,u])
  }
  await applyMigration(db,'20261202212306_reto_welcome_and_learning_progress.sql')
  await applyMigration(db,'20261203020320_reto_sequential_learning_progress.sql')
  await db.query("insert into public.reto_diciembre_clases(id,titulo,orden,activo,video_key,tipo) values($1,'Bienvenida al Reto Diciembre',0,true,$2,'bienvenida'),($3,'Envios',0,true,$4,'clase')",[welcome,key(welcome),envios,key(envios)])
  await db.query("insert into public.reto_diciembre_progreso(usuaria_id,clase_id) values($1,$2),($1,$3)",[owner,welcome,envios])
  if(ambiguous)await db.query("insert into public.reto_diciembre_clases(id,titulo,orden,activo,tipo) values($1,'Otra clase sin revisar',1,false,'clase')",[a])
  await fn(db)
 }finally{await db.close()}
}
const migration='20261204123234_reto_diciembre_modulos.sql'
const manage=(db,input,u=admin,s=session)=>svc(db,'select public.guardar_reto_modulos_admin($1,$2,$3::jsonb)',[u,s,JSON.stringify(input)])
const list=(db,u=admin,s=session)=>svc(db,'select public.leer_reto_modulos_admin($1,$2)',[u,s])
const complete=(db,c,u=owner,k=key(c))=>svc(db,'select public.registrar_progreso_reto_diciembre_secuencial($1,$2,$3)',[u,c,k])
test('actual migration moves only existing Envios, preserves video/progress, service-only admin and module sequence',{skip},async()=>fixture(async db=>{
 const before=(await db.query('select id,titulo,orden,activo,video_key,tipo from public.reto_diciembre_clases order by id')).rows
 const progress=(await db.query('select * from public.reto_diciembre_progreso order by clase_id')).rows,credits=await countCredits(db)
 await applyMigration(db,migration)
 assert.deepEqual((await db.query('select id,titulo,orden,activo,video_key,tipo from public.reto_diciembre_clases order by id')).rows,before)
 assert.deepEqual((await db.query('select * from public.reto_diciembre_progreso order by clase_id')).rows,progress)
 const mods=await list(db),boot=mods.modulos.find(m=>m.titulo==='Bootcamp'),tools=mods.modulos.find(m=>m.titulo==='Herramientas para el negocio')
 assert.equal(boot.acceso,'secuencial');assert.equal(tools.acceso,'libre');assert.equal(mods.clases.find(c=>c.id===welcome).moduloId,null);assert.equal(mods.clases.find(c=>c.id===envios).moduloId,tools.id)
 assert.doesNotMatch(JSON.stringify(mods),/video_key|private-fixture/)
 assert.equal((await list(db,other,otherSession)).status,'denied');assert.equal((await list(db,admin,otherSession)).status,'denied')
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.reto_diciembre_modulos','UPDATE']),false)
  assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.guardar_reto_modulos_admin(uuid,uuid,jsonb)','EXECUTE']),role==='service_role')
  assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.registrar_progreso_reto_diciembre_secuencial(uuid,uuid,text)','EXECUTE']),role==='service_role')
 }
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.reto_diciembre_modulos'::regclass"),true)
 // Original class writer (without module) defaults to Bootcamp.
 await db.exec('set role service_role')
 try{await db.query("insert into public.reto_diciembre_clases(id,titulo,orden,activo,video_key,tipo) values($1,'Clase 1',1,true,$2,'clase'),($3,'Clase 2',2,true,$4,'clase'),($5,'Herramienta extra',5,true,$6,'clase')",[a,key(a),b,key(b),free,key(free)])}finally{await db.exec('reset role')}
 let state=await list(db);assert.equal(state.clases.find(c=>c.id===a).moduloId,boot.id)
 assert.equal((await manage(db,{accion:'asignar',id:welcome,revision:1,moduloId:tools.id,orden:1})).status,'invalid')
 const moved=await manage(db,{accion:'asignar',id:free,revision:1,moduloId:tools.id,orden:5})
 assert.equal(moved.status,'ok');assert.equal(moved.clase.revision,2)
 assert.equal((await manage(db,{accion:'asignar',id:free,revision:1,moduloId:boot.id,orden:5})).status,'stale')
 assert.equal((await complete(db,b)),null)
 assert.equal((await complete(db,a,other)),null,'Farmasi-only/without Reto membership remains denied')
 assert.equal((await complete(db,free,admin)),null,'admin cannot complete')
 assert.equal((await complete(db,free)).clase_id,free,'free tool independent of unfinished Bootcamp')
 assert.equal((await complete(db,a)).clase_id,a);assert.equal((await complete(db,b)).clase_id,b)
 assert.equal((await complete(db,a,owner,'different')),null)
 assert.equal((await manage(db,{accion:'editar',id:tools.id,revision:tools.revision,titulo:tools.titulo,descripcion:'',orden:2,acceso:'secuencial'})).status,'invalid','seed tools never locked')
 const added={accion:'crear',requestId:id(900),titulo:'Otro bloque',descripcion:'',orden:3,acceso:'secuencial'}
 const created=await manage(db,added);assert.equal(created.status,'ok');assert.deepEqual(await manage(db,added),created)
 assert.equal((await manage(db,{...added,titulo:'Cambio'})).status,'stale')
 assert.equal((await manage(db,{...added,owner:other})).status,'invalid')
 assert.equal((await manage(db,added,other,otherSession)).status,'denied')
 const changed=await manage(db,{accion:'editar',id:created.modulo.id,revision:1,titulo:'Bloque nuevo',descripcion:'Clases',orden:4,acceso:'libre'});assert.equal(changed.modulo.revision,2)
 // Video state mutations do not bump module revision, old order writer does.
 await db.query("update public.reto_diciembre_clases set activo=false where id=$1",[free]);assert.equal(await one(db,'select revision_modulo from public.reto_diciembre_clases where id=$1',[free]),2)
 await db.query("update public.reto_diciembre_clases set orden=6 where id=$1",[free]);assert.equal(await one(db,'select revision_modulo from public.reto_diciembre_clases where id=$1',[free]),3)
 assert.equal(await countCredits(db),credits)
}))
test('unreviewed historical class fails closed without mutating existing video or classes',{skip},async()=>fixture(async db=>{
 const before=await one(db,'select count(*)::int from public.reto_diciembre_clases')
 await assert.rejects(applyMigration(db,migration),/review historical Reto module assignments/)
 await db.exec('rollback')
 assert.equal(await one(db,'select count(*)::int from public.reto_diciembre_clases'),before)
 assert.equal(await one(db,"select to_regclass('public.reto_diciembre_modulos')"),null)
},{ambiguous:true}))
