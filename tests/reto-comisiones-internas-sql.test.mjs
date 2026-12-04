import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),admin=id(1),session=id(2),owner=id(3),other=id(4),ownSession=id(5),otherSession=id(6)
const payment='pay_fixture',paid='2026-12-04T14:56:45Z',updated='2026-12-04T14:56:45Z'
const svc=async(db,sql,args=[])=>{await db.exec('set role service_role');try{return await db.query(sql,args)}finally{await db.exec('reset role')}}
async function fixture(fn){const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create table perfiles(id uuid primary key, role text not null,active boolean not null,nombre text not null);
 create table sessions(id uuid primary key,actor uuid not null,active boolean not null);
 create table eligible(owner_id uuid primary key);
 create table catalogo_personal_aliases(owner_id uuid primary key,muestra_publica boolean,version_consentimiento_muestra integer,revision_muestra integer,slug text);
 create table whop_single_affiliate_connections(owner_id uuid primary key,showcase_revision integer,state text,seller_id text,whop_user_id text);
 create table reto_whop_inbox_events(message_id text primary key,body_digest text,account_id text,payment_id text,event_type text,event_at timestamptz,conflict_at timestamptz,disposition text);
 create table reto_whop_inbox_jobs(payment_id text primary key,status text,risk_reason text,last_reason text);
 create table reto_whop_sales_imports(payment_id text primary key,owner_id uuid,is_test boolean,sale_id uuid,review_reason text);
 create table reto_business_sales(provider text,is_test boolean,reference_digest text,owner_id uuid,origin text,sale_date date,gross_currency text,claimed_gross_minor bigint);
 create table reto_business_ledger(amount int);
 create function whop_reto_merchant_live_session(a uuid,s uuid,r text) returns boolean language sql stable as $$select exists(select 1 from public.perfiles p join public.sessions q on q.actor=p.id where p.id=a and p.role=r and p.active and q.id=s and q.active)$$;
 create function reto_business_eligible(a uuid) returns boolean language sql stable as $$select exists(select 1 from public.eligible where owner_id=a)$$;`)
 for(const [who,s,role] of [[admin,session,'admin'],[owner,ownSession,'alumna'],[other,otherSession,'alumna']]){await db.query('insert into perfiles values($1,$2,true,$3)',[who,role,'Fixture '+who.slice(-2)]);await db.query('insert into sessions values($1,$2,true)',[s,who]);if(role==='alumna'){await db.query('insert into eligible values($1)',[who]);await db.query("insert into catalogo_personal_aliases values($1,true,3,2,$2)",[who,who===owner?'ana':'maria']);await db.query("insert into whop_single_affiliate_connections values($1,2,'revisada','biz_wCQ2aqZn3wJXuV',$2)",[who,who===owner?'user_Owner':'user_Other'])}}
 await db.query("insert into reto_whop_inbox_events values('msg_fixture',$1,'biz_wCQ2aqZn3wJXuV',$2,'payment.succeeded',$3::timestamptz,null,'queued')",['a'.repeat(64),payment,paid]);await db.query("insert into reto_whop_inbox_jobs values($1,'retry',null,'affiliate_unverified')",[payment]);
 await db.exec(await fs.readFile(new URL('../supabase/migrations/20261204165500_reto_pending_manual_commission.sql',import.meta.url),'utf8')); await fn(db)
 }finally{await db.close()}}
const declare=(db,{actor=admin,s=session,p=payment,o=owner,g=26200000,r=3000,subject=o===owner?'user_Owner':'user_Other',lineCount=3,digest='c'.repeat(64)}={})=>svc(db,'select registrar_reto_comision_interna($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) result',[actor,s,p,o,g,r,paid,updated,subject,lineCount,digest]).then(x=>x.rows[0].result)
const read=(db,actor,s,role)=>svc(db,'select * from leer_reto_comisiones_internas($1,$2,$3)',[actor,s,role]).then(x=>x.rows)
test('manual internal commission is private, exact, duplicate safe and never changes ledger or rankings; eventual refund/provider reconciliation holds',{skip:!PGlite},()=>fixture(async db=>{
 const q=(await db.query("select has_table_privilege('anon','reto_internal_commission_adjustments','SELECT') anon,has_table_privilege('authenticated','reto_internal_commission_adjustments','SELECT') auth,has_table_privilege('service_role','reto_internal_commission_adjustments','INSERT') insert_svc,has_function_privilege('authenticated','registrar_reto_comision_interna(uuid,uuid,text,uuid,bigint,integer,timestamptz,timestamptz,text,integer,text,bigint)','EXECUTE') auth_rpc,has_function_privilege('service_role','registrar_reto_comision_interna(uuid,uuid,text,uuid,bigint,integer,timestamptz,timestamptz,text,integer,text,bigint)','EXECUTE') svc_rpc")).rows[0];assert.deepEqual(q,{anon:false,auth:false,insert_svc:false,auth_rpc:false,svc_rpc:true})
 assert.equal((await declare(db,{actor:owner,s:ownSession})).status,'denied');assert.equal((await declare(db,{s:ownSession})).status,'denied');assert.equal((await declare(db,{p:'pay_unknown'})).status,'review')
 assert.equal((await declare(db,{r:10001})).status,'invalid');assert.equal((await declare(db,{g:0})).status,'invalid');assert.equal((await declare(db,{lineCount:1})).status,'invalid');assert.equal((await declare(db,{digest:'bogus'})).status,'invalid');assert.equal((await declare(db,{subject:'user_Wrong'})).status,'denied')
 const candidates=(await svc(db,'select * from leer_reto_comisiones_internas_candidatas($1,$2)',[admin,session])).rows;assert.deepEqual(candidates.map(x=>x.id).sort(),[owner,other].sort());await assert.rejects(svc(db,'select * from leer_reto_comisiones_internas_candidatas($1,$2)',[owner,ownSession]));
 const first=await declare(db);assert.equal(first.status,'saved');assert.deepEqual(await declare(db),{status:'existing',id:first.id});assert.equal((await declare(db,{o:other})).status,'conflict');assert.equal((await declare(db,{r:2500})).status,'invalid');assert.equal((await declare(db,{r:10000})).status,'invalid');
 let a=await read(db,admin,session,'admin'),own=await read(db,owner,ownSession,'alumna');assert.equal(a.length,1);assert.equal(a[0].gross_ars_minor,26200000);assert.equal(a[0].commission_ars_minor,7860000);assert.deepEqual(Object.keys(a[0]).sort(),['commission_ars_minor','declared_at','gross_ars_minor','id','owner_id','payment_id','provider_paid_at','rate_bps','state']);assert.equal(a[0].state,'pendiente');assert.equal(a[0].payment_id,payment);assert.equal(own.length,1);assert.equal(own[0].payment_id,null);assert.deepEqual(await read(db,other,otherSession,'alumna'),[]);await assert.rejects(read(db,owner,ownSession,'admin'));await assert.rejects(read(db,admin,ownSession,'admin'))
 await db.exec("update reto_whop_inbox_jobs set status='held',last_reason='attempt_limit'");assert.equal((await read(db,admin,session,'admin'))[0].state,'pendiente')
 await db.query("insert into reto_whop_sales_imports values($1,$2,false,$3,null)",[payment,owner,id(70)]);assert.equal((await read(db,admin,session,'admin'))[0].state,'atribucion_proveedor');await db.query('update reto_whop_sales_imports set owner_id=$1',[other]);assert.equal((await read(db,admin,session,'admin'))[0].state,'registro_existente');
 await db.query("insert into reto_whop_inbox_events values('msg_refund',$1,'biz_wCQ2aqZn3wJXuV',$2,'refund.created',$3::timestamptz,null,'queued')",['b'.repeat(64),payment,paid]);assert.equal((await read(db,admin,session,'admin'))[0].state,'revision_pago');
 const counts=(await db.query('select (select count(*)::int from reto_business_sales) sales,(select count(*)::int from reto_business_ledger) ledger,(select count(*)::int from reto_internal_commission_adjustments) internal')).rows[0];assert.deepEqual(counts,{sales:0,ledger:0,internal:1});
}))
test('prior provider import / manual collision or adverse event prevents new exception; revoked owner proof cannot be used',{skip:!PGlite},()=>fixture(async db=>{
 await db.query("insert into reto_whop_sales_imports values($1,$2,false,$3,null)",[payment,owner,id(71)]);assert.equal((await declare(db)).status,'conflict');await db.exec('delete from reto_whop_sales_imports');
 await db.query("insert into reto_business_sales values('whop',false,encode(sha256(convert_to('whop'||chr(10)||$1,'UTF8')),'hex'),$2,'manual','2026-12-04','ARS',26200000)",[payment,owner]);assert.equal((await declare(db)).status,'conflict');await db.exec('delete from reto_business_sales');
 await db.exec("update reto_whop_inbox_jobs set risk_reason='refund_or_dispute'");assert.equal((await declare(db)).status,'review');await db.exec('update reto_whop_inbox_jobs set risk_reason=null');
 await db.exec('update catalogo_personal_aliases set muestra_publica=false');assert.equal((await declare(db)).status,'denied');assert.equal((await db.query('select count(*)::int n from reto_internal_commission_adjustments')).rows[0].n,0)
}))
