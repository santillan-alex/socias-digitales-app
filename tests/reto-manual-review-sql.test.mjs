import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {repo,setupInboxFixture,applyMigration,one,svc,enqueue,claim,complete,finish,proof,owner,countCredits,simulateQuarantineReadyForIsolatedFixture} from './fixtures/reto-whop-sql-fixture.mjs'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const uuid=x=>'00000000-0000-4000-8000-'+String(x).padStart(12,'0'),admin=uuid(83),admin2=uuid(84),adminSession=uuid(85),adminSession2=uuid(86),ownerSession=uuid(87)
const hot=uuid(101),whop=uuid(102),old=uuid(103),unavailable=uuid(104),legacyApproved=uuid(105),nextWhop=uuid(108)
const gen=(n)=>n.toString(16).padStart(64,'0'),ref=id=>gen(Number(id.slice(-3))),receipt=id=>gen(1000+Number(id.slice(-3))),key=id=>'reto-business/'+owner+'/'+id+'/'+receipt(id)+'.webp'
async function helper(db,file,name){const sql=await fs.readFile(path.join(repo,'supabase/migrations',file),'utf8'),i=sql.indexOf('create function public.'+name+'('),end=sql.indexOf('$$;',i);await db.exec(sql.slice(i,end+3))}
const submit=(db,id,provider)=>svc(db,'select public.reto_business_submit_manual($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,$11)',[owner,id,provider,ref(id),'2026-12-02','ARS',170000,null,null,receipt(id),key(id)])
const legacy=(db,id,action)=>svc(db,'select public.reto_business_review_manual($1,$2,1,$3,$4,$5,null,null)',[admin,id,action,action==='approved'?ref(id):null,action==='approved'?170000:null])
const review=(db,id,action,options={})=>{
 const input={actor:admin,session:adminSession,revision:1,reference:action==='approved'?ref(id):null,gross:action==='approved'?170000:null,cCur:null,cMinor:null,reason:action==='rejected'?'Operación no comprobada.':null,external:action==='approved',...options}
 return svc(db,'select public.reto_business_review_manual_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[input.actor,input.session,id,input.revision,action,input.reference,input.gross,input.cCur,input.cMinor,input.reason,input.external])
}
async function status(db,id){return (await db.query('select state,revision,proof_key,claimed_gross_minor from public.reto_business_sales where id=$1',[id])).rows[0]}
test('actual additive review migration: reason+admin session+CAS, legacy rollback, Whop no screenshot approval or new declaration, native imports unaffected',{skip:!PGlite},async()=>{
 const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'})
 try{
  await simulateQuarantineReadyForIsolatedFixture(db)
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)')
  await helper(db,'20261202211225_whop_oauth_verified_user_identity.sql','whop_oauth_session_is_active')
  await helper(db,'20261203011550_whop_reto_merchant_approval.sql','whop_reto_merchant_live_session')
  await db.query("insert into public.perfiles values($1,'admin','activa'),($2,'admin','activa')",[admin,admin2])
  for(const [who,s] of [[admin,adminSession],[admin2,adminSession2],[owner,ownerSession]]){
   if(who!==owner)await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[who])
   await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,who])
  }
  for(const [id,provider] of [[hot,'hotmart'],[whop,'whop'],[old,'mercadopago'],[unavailable,'otro'],[legacyApproved,'whop']]){
   await db.query("insert into storage.objects values('resultados',$1)",[key(id)])
   assert.equal(await submit(db,id,provider),'pending')
   if(id===unavailable)await db.query("delete from storage.objects where bucket_id='resultados' and name=$1",[key(id)])
  }
  assert.equal(await legacy(db,old,'rejected'),'rejected');assert.equal(await legacy(db,legacyApproved,'approved'),'approved')
  const before=await status(db,whop),creditsBefore=await countCredits(db)
  await applyMigration(db,'20261204190000_reto_manual_review_reason.sql')
  assert.deepEqual(await status(db,whop),before);assert.equal(await countCredits(db),creditsBefore)
  const acl='public.reto_business_review_manual_v2(uuid,uuid,uuid,integer,text,text,bigint,text,bigint,text,boolean)'
  for(const role of ['anon','authenticated','service_role']){
   assert.equal(await one(db,'select has_function_privilege($1,$2,\'EXECUTE\')',[role,acl]),role==='service_role')
   assert.equal(await one(db,'select has_table_privilege($1,$2,\'SELECT\')',[role,'public.reto_business_reviews']),role==='service_role')
   for(const perm of ['UPDATE','DELETE'])assert.equal(await one(db,'select has_table_privilege($1,$2,$3)',[role,'public.reto_business_reviews',perm]),false)
  }
  assert.equal(await one(db,"select relrowsecurity from pg_class where oid='public.reto_business_reviews'::regclass"),true)
  assert.equal(await one(db,'select rejection_reason from public.reto_business_reviews where sale_id=$1',[old]),null)
  await db.query("insert into storage.objects values('resultados',$1)",[key(nextWhop)])
  await assert.rejects(()=>submit(db,nextWhop,'whop'),/Whop provider verification required/)
  assert.equal(await status(db,nextWhop),undefined)
  await assert.rejects(()=>legacy(db,hot,'approved'),/External verification required/);assert.equal(await countCredits(db),creditsBefore)
  await assert.rejects(()=>legacy(db,hot,'rejected'),/Rejection reason required/);assert.equal((await status(db,hot)).state,'pending')
  assert.equal(await review(db,whop,'approved'),'provider_verification_required')
  for(const opts of [{reason:null},{reason:'x'},{reason:'   '},{reason:'line\nextra'},{reason:'x'.repeat(301)},{external:true},{gross:1}])assert.equal(await review(db,whop,'rejected',opts),'invalid')
  for(const opts of [{actor:owner,session:ownerSession},{session:ownerSession},{actor:admin2,session:adminSession}])assert.equal(await review(db,whop,'rejected',opts),'denied')
  assert.equal(await review(db,whop,'rejected'),'rejected');assert.equal(await review(db,whop,'rejected'),'rejected')
  assert.equal(await review(db,whop,'rejected',{reason:'Otro motivo.'}),'conflict')
  assert.equal(await review(db,whop,'rejected',{actor:admin2,session:adminSession2}),'conflict')
  assert.equal(await one(db,'select count(*)::int from public.reto_business_reviews where sale_id=$1',[whop]),1)
  assert.equal(await one(db,'select rejection_reason from public.reto_business_reviews where sale_id=$1',[whop]),'Operación no comprobada.')
  const after=await status(db,whop);assert.equal(after.state,'rejected');assert.equal(after.revision,2);assert.equal(after.proof_key,before.proof_key);assert.equal(after.claimed_gross_minor,before.claimed_gross_minor)
  assert.equal(await one(db,"select count(*)::int from storage.objects where bucket_id='resultados' and name=$1",[key(whop)]),1)
  assert.equal(await countCredits(db),creditsBefore)
  assert.equal(await review(db,unavailable,'approved'),'proof_missing')
  assert.equal(await review(db,hot,'approved',{external:false}),'invalid');assert.equal(await review(db,hot,'approved',{reference:gen(999)}),'invalid')
  assert.equal(await review(db,hot,'approved',{cCur:'USD',cMinor:170000}),'invalid')
  assert.equal(await review(db,hot,'approved'),'approved');assert.equal(await review(db,hot,'approved'),'approved');assert.equal(await review(db,hot,'approved',{gross:170001}),'conflict')
  assert.equal(await countCredits(db),creditsBefore+1);assert.equal(await one(db,'select verified_externally from public.reto_business_reviews where sale_id=$1',[hot]),true)
  assert.equal(await review(db,hot,'reversed',{revision:2}),'reversed');assert.equal(await review(db,hot,'reversed',{revision:2}),'reversed')
  assert.equal(await one(db,"select sum(gross_ars_minor)::int from public.reto_business_ledger where sale_id=$1",[hot]),0)
  assert.equal(await review(db,legacyApproved,'reversed',{revision:2}),'reversed');assert.equal(await one(db,"select sum(gross_ars_minor)::int from public.reto_business_ledger where sale_id=$1",[legacyApproved]),0)
  const native='pay_ManualReviewFixture';assert.equal(await enqueue(db,'msg_ManualReviewFixture',native),'queued');const batch=await claim(db,1);assert.equal(await complete(db,batch,batch.jobs[0],proof(native,{grossMinor:178123})),'imported');assert.equal(await finish(db,batch.syncLease),true)
  assert.equal(await countCredits(db),creditsBefore+2)
 }finally{await db.close()}
})
