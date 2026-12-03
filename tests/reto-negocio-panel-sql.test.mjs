import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,enqueue,claim,complete,finish,cooldown,countCredits,simulateQuarantineReadyForIsolatedFixture,owner,product,variant,seller,client} from './fixtures/reto-whop-sql-fixture.mjs'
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
 await fn(db)
 }finally{await db.close()}}
const panel=(db,u=owner,s=ownSession,test=false,period='mes')=>svc(db,'select public.leer_reto_negocio_panel($1,$2,$3,$4)',[u,s,test,period])
const goal=(db,u=owner,s=ownSession,test=false,mes='2026-12',rev=0,minor=50000)=>svc(db,'select public.guardar_reto_negocio_meta($1,$2,$3,$4,$5,$6)',[u,s,test,mes,rev,minor])
async function manual(db,u,n,date,gross,currency,commission,ccurrency,state='approved'){
 const sale=id(n),ref=n.toString(16).padStart(64,'0'),receipt=(n+1000).toString(16).padStart(64,'0'),key='reto-business/'+u+'/'+sale+'/'+receipt+'.webp'
 await db.query("insert into storage.objects values('resultados',$1)",[key])
 assert.equal(await svc(db,'select public.reto_business_submit_manual($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[u,sale,'hotmart',ref,date,currency,gross,ccurrency,commission,receipt,key]),'pending')
 if(state==='pending')return
 assert.equal(await svc(db,'select public.reto_business_review_manual($1,$2,$3,$4,$5,$6,$7,$8)',[admin,sale,1,'approved',ref,gross,ccurrency,commission]),'approved')
 if(state==='reversed')assert.equal(await svc(db,'select public.reto_business_review_manual($1,$2,$3,$4,$5,$6,$7,$8)',[admin,sale,2,'reversed',null,null,null,null]),'reversed')
}
test('actual period ledger projection matches existing totals, own isolation, unknown commissions, quarantine/reversal and monthly goal CAS',{skip},async()=>fixture(async db=>{
 const table='public.reto_business_monthly_goals'
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid=$1::regclass",[table]),true)
 for(const role of ['anon','authenticated','service_role']){
  for(const verb of ['select','insert','update','delete'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,table,verb]),false)
  for(const f of ['leer_reto_negocio_panel(uuid,uuid,boolean,text)','guardar_reto_negocio_meta(uuid,uuid,boolean,text,integer,bigint)'])assert.equal(await one(db,"select has_function_privilege($1,$2,'EXECUTE')",[role,'public.'+f]),role==='service_role')
 }
 for(const [date,open] of [['2026-11-30',false],['2026-12-01',true],['2026-12-31',true],['2027-01-01',false]])assert.equal(await one(db,'select public.reto_business_panel_edition_open($1::date)',[date]),open)
 const initial=await panel(db),mes='2026-12',day=initial.hasta
 assert.equal(initial.status,'ok');assert.equal(initial.desde,'2026-12-01');assert.deepEqual(initial.meta,{mes,objetivo_usd_minor:null,revision:0,editable:initial.hoy<='2026-12-31'})
 assert.equal(initial.dias.length,Number(day.slice(8,10)));assert.equal(initial.totales.ventas,0)
 assert.equal((await panel(db,other,ownSession)).status,'denied');assert.equal((await panel(db,admin,adminSession)).status,'denied');assert.equal((await panel(db,owner,ownSession,true)).status,'denied')
 for(const p of ['7d','10d']){const x=await panel(db,owner,ownSession,false,p);assert.equal(x.dias.length,Math.min(Number(day.slice(8,10)),p==='7d'?7:10));assert.equal(x.hasta,day);assert.equal(x.meta.mes,mes)}
 if(!initial.meta.editable){assert.equal((await goal(db,owner,ownSession,false,mes,0,50000)).status,'closed');assert.equal(await one(db,'select count(*)::int from public.reto_business_monthly_goals'),0);return}
 assert.equal((await goal(db,owner,ownSession,false,'2000-01')).status,'stale')
 const first=await goal(db,owner,ownSession,false,mes,0,50000);assert.deepEqual(first,{status:'ok',mes,revision:1,objetivo_usd_minor:'50000'})
 assert.equal((await goal(db,owner,ownSession,false,mes,0,70000)).status,'stale')
 assert.equal((await goal(db,other,ownSession,false,mes,0,70000)).status,'denied')
 assert.equal((await panel(db,other,otherSession)).meta.revision,0)
 assert.equal((await goal(db,owner,ownSession,false,mes,1,0)).status,'invalid')
 assert.equal((await goal(db,owner,ownSession,false,mes,1,75000)).status,'ok')
 assert.deepEqual((await panel(db,owner,ownSession,false,'7d')).meta,{mes,objetivo_usd_minor:'75000',revision:2,editable:true})
 assert.equal((await panel(db,testOwner,testSession,true)).vista_previa,true)
 assert.equal((await panel(db,testOwner,testSession,false)).status,'denied')
 assert.equal((await goal(db,testOwner,testSession,true,mes,0,90000)).status,'ok')
 assert.equal((await panel(db,testOwner,testSession,true)).meta.objetivo_usd_minor,'90000')
 // This test intentionally uses the real published edition fixtures while
 // testing the original net sales dates without using production.
 if(day>='2026-12-02'){
  await manual(db,owner,301,'2026-12-01',10000,'USD',2500,'USD')
  await db.query("insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,actor_id) values('fixture:partial', $1,$2,'refund','manual',0,-1000,0,-250,true,'USD',$3)",[id(301),owner,admin])
  await manual(db,owner,302,'2026-12-02',170000,'ARS',null,null)
  await manual(db,owner,303,'2026-12-02',510000,'ARS',100000,'ARS','reversed')
  await manual(db,owner,304,'2026-12-02',170000,'ARS',null,null,'pending')
  await manual(db,other,305,'2026-12-02',100000,'USD',10000,'USD')
  await manual(db,testOwner,306,'2026-12-02',40000,'USD',10000,'USD')
  const pay='pay_PanelFixture';assert.equal(await enqueue(db,'msg_PanelCredit',pay),'queued')
  const batch=await claim(db,1);assert.equal(await complete(db,batch,batch.jobs[0]),'imported');assert.equal(await finish(db,batch.syncLease),true)
  const before=await countCredits(db),view=await panel(db),testView=await panel(db,testOwner,testSession,true)
  if(day>='2026-12-02'){
   assert.deepEqual(view.totales,{gross_ars_minor:'340000',gross_usd_minor:'9000',commission_ars_minor:'51000',commission_usd_minor:'2250',unknown_commissions:1,ventas:3})
   const totals=await svc(db,'select to_jsonb(t) from public.reto_business_totals($1) t',[owner])
   for(const k of ['gross_ars_minor','gross_usd_minor','commission_ars_minor','commission_usd_minor','unknown_commissions'])assert.equal(view.totales[k],totals[k])
   assert.equal(view.dias.find(d=>d.fecha==='2026-12-01').ventas,1);assert.equal(view.dias.find(d=>d.fecha==='2026-12-02').ventas,2)
   assert.equal(testView.totales.gross_usd_minor,'40000');assert.equal(testView.totales.ventas,1)
   assert.equal((await panel(db,other,otherSession)).totales.gross_usd_minor,'100000')
  }
  await enqueue(db,'msg_PanelRefund',pay,'refund.created')
  const held=await panel(db)
  if(day>='2026-12-02'){assert.equal(held.totales.gross_ars_minor,'170000');assert.equal(held.totales.ventas,2)}
  assert.equal(await countCredits(db),before,'dashboard and goal never mutate commercial ledger')
 }
 await db.query("update auth.sessions set not_after=now()-interval '1 minute' where id=$1",[ownSession])
 assert.equal((await panel(db)).status,'denied');assert.equal((await goal(db,owner,ownSession,false,mes,2,100)).status,'denied')
 assert.equal(await one(db,'select count(*)::int from public.reto_business_monthly_goals'),2)
}))
