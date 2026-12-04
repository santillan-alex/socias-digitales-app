import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,countCredits,simulateQuarantineReadyForIsolatedFixture,owner,seller,client} from './fixtures/reto-whop-sql-fixture.mjs'
const modulePath=process.env.SOCIAS_PGLITE_MODULE
const PGlite=modulePath?(await import(pathToFileURL(modulePath).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const admin=id(83),other=id(84),ownSession=id(85),otherSession=id(86),adminSession=id(87),testOwner='06bb7999-997b-49c8-ba80-b8d05bca4a84',testSession=id(88)
async function installHelper(db,file,name){const sql=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=sql.indexOf('create function public.'+name+'('),end=sql.indexOf('$$;',i);await db.exec(sql.slice(i,end+3))}
async function fixture(fn){const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'});try{
 await simulateQuarantineReadyForIsolatedFixture(db)
 await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)')
 await installHelper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
 await installHelper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
 await db.query("insert into public.perfiles values($1,'admin','activa'),($2,'alumna','activa'),($3,'alumna','activa')",[admin,other,testOwner])
 for(const [u,s] of [[owner,ownSession],[other,otherSession],[admin,adminSession],[testOwner,testSession]]){
  if(u!==owner)await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[u])
  await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,u])
 }
 for(const [u,suffix] of [[other,'Other'],[testOwner,'Pilot']]){
  await db.query("insert into public.reto_diciembre_membresias values($1,'aprobada')",[u])
  await db.query("insert into public.whop_single_affiliate_connections values($1,'revisada',$2,$3,'legacy_affiliate',$4,null,2,1)",[u,seller,'user_'+suffix,'aff_'+suffix])
  await db.query("insert into public.whop_oauth_verified_identities values($1,$2,'https://api.whop.com',$3,null,now()-interval '1 day',now()+interval '7 days')",[u,'user_'+suffix,client])
 }
 await applyMigration(db,'20261203214000_reto_business_monthly_dashboard.sql')
 await applyMigration(db,'20261204120233_reto_agenda_personal.sql')
 await fn(db)
 }finally{await db.close()}}
const create=(n=101,more={})=>({accion:'crear',requestId:id(n),tipo:'tarea',fecha:'2026-12-04',titulo:'Preparar materiales',detalle:'Dos líneas\nsegunda',hora:'09:30',...more})
const save=(db,input,u=owner,s=ownSession,test=false)=>svc(db,'select public.guardar_reto_agenda_personal($1,$2,$3,$4::jsonb)',[u,s,test,JSON.stringify(input)])
const read=(db,u=owner,s=ownSession,test=false,desde='2026-11-29',hasta='2027-01-09')=>svc(db,'select public.leer_reto_agenda_personal($1,$2,$3,$4::date,$5::date)',[u,s,test,desde,hasta])
test('actual private agenda SQL: service-only, own session and two owners, exact idempotency, CAS lifecycle/range', {skip},async()=>fixture(async db=>{
 const table='public.reto_agenda_personal'
 assert.equal(await one(db,'select relrowsecurity from pg_class where oid=$1::regclass',[table]),true)
 for(const role of ['anon','authenticated','service_role']){
  for(const verb of ['select','insert','update','delete'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,verb]),false)
  for(const f of ['leer_reto_agenda_personal(uuid,uuid,boolean,date,date)','guardar_reto_agenda_personal(uuid,uuid,boolean,jsonb)'])assert.equal(await one(db,'select has_function_privilege($1,$2,$3)',[role,'public.'+f,'EXECUTE']),role==='service_role')
 }
 assert.deepEqual(await read(db),{status:'ok',items:[]})
 assert.equal((await read(db,other,ownSession)).status,'denied')
 assert.equal((await read(db,admin,adminSession)).status,'denied')
 assert.equal((await save(db,create(),owner,otherSession)).status,'denied')
 assert.equal((await save(db,create(),owner,ownSession,true)).status,'denied')
 const a=await save(db,create())
 assert.equal(a.status,'ok');assert.deepEqual(a.item,{id:id(101),tipo:'tarea',fecha:'2026-12-04',titulo:'Preparar materiales',detalle:'Dos líneas\nsegunda',hora:'09:30',completada:false,revision:1})
 assert.deepEqual(await save(db,create()),a)
 assert.equal((await save(db,create(101,{titulo:'Otro'}))).status,'stale')
 const b=await save(db,create(101,{titulo:'Otra dueña'}),other,otherSession)
 assert.equal(b.status,'ok');assert.equal(b.item.id,id(101))
 assert.deepEqual((await read(db)).items,[a.item]);assert.deepEqual((await read(db,other,otherSession)).items,[b.item])
 const c=await save(db,{accion:'editar',id:id(101),revision:1,fecha:'2026-12-20',titulo:'Preparación',detalle:null,hora:null})
 assert.equal(c.status,'ok');assert.equal(c.item.revision,2);assert.equal(c.item.fecha,'2026-12-20');assert.equal(c.item.tipo,'tarea')
 assert.equal((await save(db,{accion:'completar',id:id(101),revision:1,completada:true})).status,'stale')
 const done=await save(db,{accion:'completar',id:id(101),revision:2,completada:true})
 assert.equal(done.item.completada,true);assert.equal(done.item.revision,3)
 const undone=await save(db,{accion:'completar',id:id(101),revision:3,completada:false});assert.equal(undone.item.completada,false)
 assert.equal((await save(db,{accion:'eliminar',id:id(101),revision:3})).status,'stale')
 const deleted=await save(db,{accion:'eliminar',id:id(101),revision:4});assert.deepEqual(deleted,{status:'ok',id:id(101)})
 assert.deepEqual(await save(db,{accion:'eliminar',id:id(101),revision:4}),deleted)
 assert.equal((await save(db,create())).status,'stale')
 assert.deepEqual((await read(db)).items,[]);assert.deepEqual((await read(db,other,otherSession)).items,[b.item])
 assert.deepEqual((await db.query('select tipo,fecha,titulo,detalle,hora,completada,eliminada_at is not null as tombstone from public.reto_agenda_personal where owner_id=$1 and id=$2',[owner,id(101)])).rows,[{tipo:null,fecha:null,titulo:null,detalle:null,hora:null,completada:false,tombstone:true}])
 for(const bad of [create(102,{owner_id:other}),create(103,{fecha:'2027-01-01'}),create(104,{fecha:'2026-12-32'}),create(105,{hora:'24:00'}),create(106,{titulo:' ' }),create(107,{titulo:'x'.repeat(121)}),create(108,{detalle:'x'.repeat(1001)}),create(109,{detalle:'A\u202eB'}),create(110,{titulo:'t\nt'}),{accion:'eliminar',id:id(101),revision:1.5},{accion:'eliminar',id:id(101),revision:'4'}])assert.equal((await save(db,bad)).status,'invalid',JSON.stringify(bad).slice(0,100))
 const note=await save(db,create(112,{tipo:'nota',titulo:'Nota',hora:null}));assert.equal(note.status,'ok')
 assert.equal((await save(db,{accion:'completar',id:id(112),revision:1,completada:true})).status,'invalid')
 assert.deepEqual((await read(db,owner,ownSession,false,'2026-12-01','2026-12-03')).items,[])
 assert.equal((await read(db,owner,ownSession,false,'2026-12-01','2027-01-12')).status,'invalid')
 assert.equal((await read(db,owner,ownSession,false,'2026-12-09','2026-12-01')).status,'invalid')
 const pilot=await save(db,create(101),testOwner,testSession,true);assert.equal(pilot.status,'ok')
 assert.equal((await read(db,testOwner,testSession,false)).status,'denied');assert.deepEqual((await read(db,testOwner,testSession,true)).items,[pilot.item])
 // Revoking the exact session blocks reads and updates; no record changes.
 await db.query('update auth.sessions set not_after=now()-interval \'1 day\' where id=$1',[ownSession]);assert.equal((await read(db)).status,'denied');assert.equal((await save(db,create(113))).status,'denied')
}))
test('actual SQL capacity per-day and total active, atomic stale revisions in one transaction',{skip},async()=>fixture(async db=>{
 const baseline=await countCredits(db)
 for(let i=1;i<=40;i++)assert.equal((await save(db,create(300+i))).status,'ok')
 assert.equal((await save(db,create(341))).status,'limit')
 const otherDay=await save(db,create(342,{fecha:'2026-12-05'}));assert.equal(otherDay.status,'ok')
 const blocked=await save(db,{accion:'editar',id:otherDay.item.id,revision:1,fecha:'2026-12-04',titulo:'Mover',detalle:null,hora:null});assert.equal(blocked.status,'limit')
 const del=await save(db,{accion:'eliminar',id:id(301),revision:1});assert.equal(del.status,'ok')
 assert.equal((await save(db,create(341))).status,'ok')
 const current=(await read(db)).items.find(x=>x.id===id(302));assert.equal(current.revision,1)
 // Same expected revision: exactly one can win, the competing write is stale.
 const x=await save(db,{accion:'completar',id:id(302),revision:1,completada:true})
 const y=await save(db,{accion:'completar',id:id(302),revision:1,completada:false})
 assert.equal(x.status,'ok');assert.equal(y.status,'stale')
 // Fill test-only rows on other dates to prove the total capacity (fixture DB only).
 await db.query("insert into public.reto_agenda_personal(owner_id,id,tipo,fecha,titulo,revision) select $1,('00000000-0000-4000-8000-'||lpad((10000+i)::text,12,'0'))::uuid,'nota',date '2026-12-10'+((i-1)/20),'Fixture',1 from generate_series(1,259)i",[owner])
 assert.equal((await read(db)).items.length,300)
 assert.equal((await save(db,create(391,{fecha:'2026-12-30'}))).status,'limit')
 assert.equal(await countCredits(db),baseline)
}))
