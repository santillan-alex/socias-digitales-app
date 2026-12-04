import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,enqueue,claim,complete,hold,finish,proof,owner,uid,client,seller,countCredits,simulateQuarantineReadyForIsolatedFixture} from './fixtures/reto-whop-sql-fixture.mjs'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),admin=id(83),other=id(84),ownSession=id(85),otherSession=id(86),adminSession=id(87)
const p='pay_RecognitionFixture',p2='pay_RecognitionOther',p3='pay_RecognitionOversize',paid='2026-12-02T20:00:00Z',transfer='2026-12-02T21:10:00Z',digest='c'.repeat(64)
const rows=async(db,sql,args=[])=>{await db.exec('set role service_role');try{return (await db.query(sql,args)).rows}finally{await db.exec('reset role')}}
async function installHelper(db,file,name){const sql=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=sql.indexOf('create function public.'+name+'('),end=sql.indexOf('$$;',i);await db.exec(sql.slice(i,end+3))}
async function setup(fn){const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'});try{
 await simulateQuarantineReadyForIsolatedFixture(db)
 await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)')
 await installHelper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
 await installHelper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
 await db.query("insert into public.perfiles values($1,'admin','activa'),($2,'alumna','activa')",[admin,other])
 await db.exec("alter table public.perfiles add column nombre text default 'Fixture'")
 for(const [u,s] of [[owner,ownSession],[other,otherSession],[admin,adminSession]]){if(u!==owner)await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[u]);await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,u])}
 await db.query("insert into public.reto_diciembre_membresias values($1,'aprobada')",[other]);await db.query("insert into public.whop_single_affiliate_connections values($1,'revisada',$2,'user_Other','legacy_affiliate','aff_Other',null,2,1)",[other,seller]);await db.query("insert into public.whop_oauth_verified_identities values($1,'user_Other','https://api.whop.com',$2,null,now()-interval '1 day',now()+interval '7 days')",[other,client]);await db.query("insert into public.catalogo_personal_aliases values($1,true,3,'other',1)",[other])
 for(const file of ['20261203034500_reto_business_prize_milestones.sql','20261203214000_reto_business_monthly_dashboard.sql','20261204165500_reto_pending_manual_commission.sql','20261204172500_reto_internal_commission_settlement.sql','20261204173000_reto_internal_recognition_financial_read.sql'])await applyMigration(db,file)
 await fn(db)
 }finally{await db.close()}}
const declare=(db,payment=p)=>svc(db,'select public.registrar_reto_comision_interna($1,$2,$3,$4,$5,3000,$6,$6,$7,3,$8,$9)',[admin,adminSession,payment,owner,26200000,paid,uid,digest,payment===p?16175:null])
const settle=(db,commission,{actor=admin,session=adminSession,payment=p,who=owner,subject=uid,currency='USD',amount=4856,at=transfer,method='whop_transfer_manual',evidence='whop_system_dm'}={})=>svc(db,'select public.registrar_reto_liquidacion_interna($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[actor,session,commission,payment,who,subject,currency,amount,at,method,evidence])
const history=(db,a=owner,s=ownSession,r='alumna')=>rows(db,'select * from public.leer_reto_reconocimientos_internos($1,$2,$3)',[a,s,r])
const audits=(db,a=owner,s=ownSession,r='alumna')=>rows(db,'select * from public.leer_reto_comisiones_internas_v2($1,$2,$3)',[a,s,r])
const totals=async(db,who=owner)=>(await rows(db,'select * from public.reto_business_totals($1)',[who]))[0]
const panel=db=>svc(db,'select public.leer_reto_negocio_panel($1,$2,false,$3)',[owner,ownSession,'mes'])
const expectAmounts=(row,g,c)=>{assert.equal(row.gross_ars_minor,String(g));assert.equal(row.gross_usd_minor,'0');assert.equal(row.commission_ars_minor,'0');assert.equal(row.commission_usd_minor,String(c));assert.equal(row.unknown_commissions,0)}
test('actual three migrations: exact paid transfer is private, idempotent, contributes one ARS gross and actual USD commission to every canonical read, then quarantines/refunds or switches to native without double count',{skip:!PGlite},()=>setup(async db=>{
 const fns=['public.registrar_reto_liquidacion_interna(uuid,uuid,uuid,text,uuid,text,text,bigint,timestamptz,text,text)','public.leer_reto_comisiones_internas_v2(uuid,uuid,text)','public.leer_reto_reconocimientos_internos(uuid,uuid,text)','public.reto_internal_recognized_balances(uuid)']
 for(const role of ['anon','authenticated','service_role']){
  for(const v of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.reto_internal_commission_settlements',v]),false)
  for(const f of fns)assert.equal(await one(db,"select has_function_privilege($1,$2,'EXECUTE')",[role,f]),role==='service_role')
 }
 assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.reto_internal_commission_settlements'::regclass"),true)
 assert.equal(await enqueue(db,'msg_RecognitionFixture',p),'queued');const d=await declare(db),commission=d.id;assert.equal(d.status,'saved')
 expectAmounts(await totals(db),0,0);assert.equal((await history(db)).length,0)
 for(const x of [{actor:owner,session:ownSession},{session:otherSession},{who:other},{subject:'user_Other'},{payment:'pay_Missing'},{currency:'ARS'},{amount:0},{amount:16176},{method:'whop_affiliate_reward'},{evidence:'other'},{at:'2026-12-02T19:59:00Z'}])assert.notEqual((await settle(db,commission,x)).status,'saved')
 assert.deepEqual(await settle(db,commission),{status:'saved',id:commission});assert.deepEqual(await settle(db,commission),{status:'existing',id:commission});assert.equal((await settle(db,commission,{amount:4857})).status,'conflict')
 const a=(await audits(db))[0];assert.equal(a.state,'pagada');assert.equal(a.commission_ars_minor,7860000);assert.equal(a.provider_gross_usd_minor,16175);assert.equal(a.actual_currency,'USD');assert.equal(a.actual_minor,4856);assert.equal(a.evidence_digest,null);assert.equal(a.payment_id,null)
 const adm=(await audits(db,admin,adminSession,'admin'))[0];assert.equal(adm.payment_id,p);assert.match(adm.evidence_digest,/^[a-f0-9]{64}$/)
 assert.equal((await rows(db,'select * from public.leer_reto_comisiones_internas($1,$2,$3)',[owner,ownSession,'alumna']))[0].state,'pagada')
 const h=await history(db);assert.equal(h.length,1);assert.equal(h[0].id,commission);assert.equal(h[0].gross_ars_minor,'26200000');assert.equal(h[0].commission_usd_minor,'4856');assert.equal(h[0].provider_gross_usd_minor,'16175');assert.equal(h[0].payment_id,undefined);assert.equal(h[0].evidence_digest,undefined)
 assert.deepEqual(await history(db,other,otherSession),[]);await assert.rejects(history(db,other,ownSession));await assert.rejects(history(db,owner,ownSession,'admin'))
 expectAmounts(await totals(db),26200000,4856);expectAmounts(await totals(db,other),0,0);assert.equal(await svc(db,'select public.reconcile_reto_prizes($1)',[owner]),0)
 const all=await rows(db,'select * from public.reto_business_totals(null) order by owner_id');assert.equal(all.length,2);expectAmounts(all.find(x=>x.owner_id===owner),26200000,4856)
 const platforms=await rows(db,'select * from public.reto_business_platform_totals($1,false)',[owner]);assert.equal(platforms.length,1);assert.equal(platforms[0].provider,'whop');expectAmounts(platforms[0],26200000,4856)
 assert.deepEqual(await rows(db,'select * from public.reto_business_platform_totals($1,true)',[owner]),[])
 const v=await panel(db);assert.equal(v.status,'ok');expectAmounts(v.totales,26200000,4856);expectAmounts(v.meta_totales,26200000,4856);expectAmounts(v.dias.find(x=>x.fecha==='2026-12-02'),26200000,4856);assert.equal(v.totales.ventas,1)
 assert.equal(await countCredits(db),0);assert.equal(await one(db,'select count(*)::int from public.reto_business_sales'),0);assert.equal(await one(db,'select count(*)::int from public.reto_whop_sales_imports'),0)
 // One actual system-notice fingerprint cannot be attached to another payment.
 assert.equal(await enqueue(db,'msg_RecognitionOther',p2),'queued');const d2=await declare(db,p2);assert.equal(d2.status,'saved')
 assert.equal((await settle(db,d2.id,{payment:p2})).status,'conflict');expectAmounts(await totals(db),26200000,4856)
 assert.equal((await settle(db,d2.id,{payment:p2,at:'2026-12-02T21:12:00Z'})).status,'saved');expectAmounts(await totals(db),52400000,9712)
 // Actual existing milestone reconciler uses the canonical gross projection;
 // one milestone, no duplicate notification, and delivered audit is durable.
 assert.equal(await svc(db,'select public.reconcile_reto_prizes($1)',[owner]),1);assert.equal(await svc(db,'select public.reconcile_reto_prizes($1)',[owner]),0)
 let prizes=await rows(db,'select * from public.reto_prize_read($1)',[owner]);assert.equal(prizes.length,1);assert.equal(prizes[0].threshold,300);assert.equal(prizes[0].current_hundredths,'30823')
 assert.equal(await svc(db,"select public.reto_prize_action($1,$2,300,'deliver')",[admin,owner]),'ok')
 const delivered=(await rows(db,'select * from public.reto_prize_read($1)',[owner]))[0].delivered_at;assert.ok(delivered)
 assert.equal(await enqueue(db,'msg_RecognitionRefund',p2,'refund.created'),'queued');expectAmounts(await totals(db),26200000,4856);
 prizes=await rows(db,'select * from public.reto_prize_read($1)',[owner]);assert.equal(prizes.length,1);assert.equal(prizes[0].current_hundredths,'15411');assert.deepEqual(prizes[0].delivered_at,delivered);assert.equal(await svc(db,'select public.reconcile_reto_prizes($1)',[owner]),0);assert.equal((await audits(db)).find(x=>x.id===d2.id).state,'pagada_en_revision');assert.equal((await history(db)).length,1)
 // Actual amount above the legacy dashboard's representable gross is
 // preserved for audit, never converted or allowed to poison the cohort.
 assert.equal(await enqueue(db,'msg_RecognitionOversize',p3),'queued');const d3=await declare(db,p3);assert.equal(d3.status,'saved')
 assert.equal((await settle(db,d3.id,{payment:p3,amount:20000,at:'2026-12-02T21:14:00Z'})).status,'saved')
 const oversize=(await audits(db)).find(x=>x.id===d3.id);assert.equal(oversize.state,'pagada_en_revision');assert.equal(oversize.actual_minor,20000);expectAmounts(await totals(db),26200000,4856);assert.equal((await history(db)).length,1)
 // Native provider proof later supplants, not supplements, internal recognition.
 const batch=await claim(db,3);assert.equal(batch.status,'claimed')
 for(const j of batch.jobs){if(j.paymentId===p){const native=proof(p,{grossMinor:26200000,commissionCurrency:'USD',commissionMinor:4856});assert.equal(await complete(db,batch,j,native),'imported')}else if(j.paymentId===p2)assert.equal(await hold(db,batch,j,'refund_or_dispute'),'held');else if(j.paymentId===p3)assert.equal(await hold(db,batch,j,'affiliate_unverified'),'held');else assert.fail('unexpected job')}
 assert.equal(await finish(db,batch.syncLease),true)
 expectAmounts(await totals(db),26200000,4856);assert.equal((await history(db)).length,0);assert.equal((await audits(db)).find(x=>x.id===commission).state,'pagada_en_revision');assert.equal(await countCredits(db),1);assert.equal(await one(db,'select count(*)::int from public.reto_internal_commission_settlements'),3)
 assert.equal(await enqueue(db,'msg_RecognitionNativeRefund',p,'refund.created'),'queued');expectAmounts(await totals(db),0,0);assert.equal((await panel(db)).totales.ventas,0);assert.equal(await countCredits(db),1)
}))
