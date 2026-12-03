/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},globals={}){
 const mod={exports:{}}
 new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),mod,mod.exports,...Object.values(globals))
 return mod.exports
}
const seller='biz_wCQ2aqZn3wJXuV',secret='ws_'+ 'a'.repeat(64),cron='cron_'+ 'z'.repeat(44),p1='pay_FixtureOne',p2='pay_FixtureTwo',p3='pay_FixtureThree',msg='msg_FixtureOne'
const verifier=load('src/lib/reto-whop-inbox-verifier.ts',{'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller}}),now=new Date('2026-12-03T03:20:00.000Z').getTime()
const payload=(changes={})=>({id:msg,api_version:'v1',api_version_date:'2026-12-01',type:'payment.succeeded',account_id:seller,timestamp:new Date(now-1000).toISOString(),data:{id:p1,account_id:seller,customer_email:'buyer-private@example.invalid',metadata:{private:'not retained'}},...changes})
function signed(value,time=now,key=secret,id=msg){
 const body=typeof value==='string'?value:JSON.stringify(value),raw=Buffer.from(body,'utf8'),timestamp=String(Math.trunc(time/1000)),sig=crypto.createHmac('sha256',key).update(id+'.'+timestamp+'.'+body).digest('base64')
 return {body,raw,headers:new Headers({'content-type':'application/json','webhook-id':id,'webhook-timestamp':timestamp,'webhook-signature':'v1,'+sig})}
}
const check=({raw,headers},at=now,key=secret)=>verifier.verificarEventoWhopReto(raw,headers,key,at)
test('signed raw v1 Whop payload yields only bounded IDs and digest, not buyer data',()=>{
 const exact=signed(payload()),r=check(exact)
 assert.deepEqual(r,{status:'verified',event:{messageId:msg,accountId:seller,type:'payment.succeeded',paymentId:p1,digest:crypto.createHash('sha256').update(exact.raw).digest('hex'),eventAt:new Date(now-1000).toISOString()}})
 assert.doesNotMatch(JSON.stringify(r),/buyer-private|metadata|secret|private@example/)
 const reordered=signed(JSON.stringify(payload(),null,2));assert.equal(check(reordered).status,'verified')
 assert.equal(check({...reordered,raw:exact.raw}).status,'invalid_signature')
 // Multiple v1 signatures support rotation while comparing only actual 32-byte digests.
 exact.headers.set('webhook-signature','v1,'+Buffer.alloc(32).toString('base64')+' '+exact.headers.get('webhook-signature'));assert.equal(check(exact).status,'verified')
})
test('missing, tampered, stale/future, wrong secret, malformed and old envelope pin requests fail closed',()=>{
 for(const header of ['webhook-id','webhook-timestamp','webhook-signature']){const v=signed(payload());v.headers.delete(header);assert.equal(check(v).status,'invalid_signature')}
 for(const time of [now-301000,now+301000])assert.equal(check(signed(payload(),time)).status,'invalid_signature')
 assert.equal(check(signed(payload(),now,'ws_'+'b'.repeat(64))).status,'invalid_signature')
 assert.equal(check(signed(payload()),now,'invalid').status,'invalid_signature')
 const v=signed(payload());v.headers.set('webhook-signature','v2,'+Buffer.alloc(32).toString('base64'));assert.equal(check(v).status,'invalid_signature')
 for(const p of [payload({id:'msg_Another'}),payload({api_version:'v5'}),payload({api_version_date:'2026-08-01'}),payload({timestamp:'invalid'}),payload({data:{account_id:seller,id:'pay_/invalid'}}),payload({data:{id:p1}})])assert.equal(check(signed(p)).status,'invalid_event')
 assert.equal(check(signed('{not json')).status,'invalid_event')
})
test('wrong merchant or conflicting nested resource never reaches the inbox; only documented adverse events resolve exact IDs',()=>{
 for(const p of [payload({account_id:'biz_Wrong'}),payload({data:{id:p1,account_id:'biz_Wrong'}}),payload({type:'refund.created',data:{payment:{id:p1,account_id:'biz_Wrong'}}})])assert.equal(check(signed(p)).status,'wrong_merchant')
 assert.equal(check(signed(payload({type:'payment.failed'}))).status,'unsupported')
 for(const type of ['refund.created','refund.updated','dispute.created','dispute.updated','resolution_center_case.created','resolution_center_case.updated','resolution_center_case.decided']){
  const r=check(signed(payload({type,data:{id:'resource_unused',payment:{id:p2,customer_email:'private'}}})))
  assert.equal(r.status,'verified');assert.equal(r.event.paymentId,p2);assert.equal(r.event.type,type)
 }
 assert.equal(check(signed(payload({type:'dispute_alert.created',data:{payment_id:p3}}))).event.paymentId,p3)
 assert.equal(check(signed(payload({type:'dispute_alert.created',data:{payment_id:null}}))).event.paymentId,null)
})
test('body read is bounded and rejects non-JSON, mismatched length, oversize and compressed requests',async()=>{
 const url=verifier.WHOP_RETO_WEBHOOK_URL,valid=signed(payload())
 assert.deepEqual(Buffer.from(await verifier.leerCuerpoWebhookWhop(new Request(url,{method:'POST',headers:valid.headers,body:valid.body}))),valid.raw)
 for(const headers of [{},{'content-type':'text/plain'},{'content-type':'application/json','content-encoding':'gzip'},{'content-type':'application/json','content-length':'1'},{'content-type':'application/json','content-length':String(verifier.MAX_WHOP_WEBHOOK_BYTES+1)}]){
  assert.equal(await verifier.leerCuerpoWebhookWhop(new Request(url,{method:'POST',headers,body:valid.body})),null)
 }
 assert.equal(await verifier.leerCuerpoWebhookWhop(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:new Uint8Array(verifier.MAX_WHOP_WEBHOOK_BYTES+1)})),null)
})
const flags={VERCEL_ENV:'production',WHOP_ENVIRONMENT:'production',WHOP_WEBHOOK_SECRET:secret,CRON_SECRET:cron,WHOP_API_KEY:'fixture-read-only',WHOP_OAUTH_CLIENT_ID:'app_Fixture',SOCIAS_RETO_WHOP_INBOX_ENABLED:'true',SOCIAS_RETO_WHOP_INBOX_SCHEMA_READY:'true',SOCIAS_RETO_WHOP_AUTO_WORKER_ENABLED:'true',SOCIAS_RETO_WHOP_AUTO_QUARANTINE_READY:'true',SOCIAS_RETO_WHOP_SYNC_ENABLED:'true',SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY:'true',SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED:'true',SOCIAS_RETO_BUSINESS_ENABLED:'true',SOCIAS_RETO_BUSINESS_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_OAUTH_ENABLED:'true',RETO_DICIEMBRE_ENABLED:'true',RETO_ENCUESTA_ENABLED:'true',RETO_ENCUESTA_SCHEMA_READY:'true',SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED:'true',SOCIAS_RETO_REVOLUTION_ENABLED:'true'}
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),job=(n,pay,riskReason=null)=>({paymentId:pay,claimId:uuid(n),generation:2,attempts:1,riskReason}),lease=uuid(99)
const proof=(pay=p1,delta={})=>({paymentId:pay,merchantId:seller,productId:'prod_Fixture',variantId:'plan_Fixture',membershipId:'mem_Fixture',affiliateId:'aff_Fixture',affiliateUserId:'user_Affiliate',saleDate:'2026-12-02',grossCurrency:'ARS',grossMinor:100000,commissionCurrency:'ARS',commissionMinor:30000,paidAt:'2026-12-02T20:00:00.000Z',updatedAt:'2026-12-02T20:01:00.000Z',...delta})
function service(opts={}){
 const calls=[],providerCalls=[],events=new Map(),env={...flags,...opts.env}
 const rpc=async(name,args)=>{
  calls.push({name,args})
  if(name==='enqueue_reto_whop_inbox_event'){
   if(opts.dbFailure)return {error:{private:'hidden'}}
   const old=events.get(args.p_message_id)
   if(old)return {data:old.p_digest===args.p_digest?'duplicate':'conflict'}
   events.set(args.p_message_id,args);return {data:args.p_payment_id?'queued':'unmatched'}
  }
  if(name==='claim_reto_whop_inbox_batch')return {data:opts.batch??{status:'claimed',syncLease:lease,jobs:[job(1,p1),job(2,p2,'refund_or_dispute'),job(3,p3)]}}
  if(name==='complete_reto_whop_inbox_import')return {data:opts.importOutcome??'imported'}
  if(name==='complete_reto_whop_inbox_noncredit')return {data:args.p_retry?'retry':'held'}
  if(name==='finish_reto_whop_sales_sync')return {data:opts.finishFail?false:true}
  return {error:{}}
 }
 const deps={'server-only':{},'./supabase/admin':{createAdminClient:()=>({rpc}),isAdminSupabaseConfigured:()=>opts.configured!==false},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./reto-whop-sales-provider':{leerVentaWhopReto:async pay=>{providerCalls.push(pay);return opts.provider?opts.provider(pay):pay===p3?{estado:'revisar',paymentId:p3,reason:'commission_unverified'}:{estado:'verificada',venta:proof(pay)}}},'./reto-catalogo':{idReto:x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)},'./reto-whop-inbox-verifier':verifier}
 const mod=load('src/lib/reto-whop-inbox-server.ts',deps,{process:{env}})
 return {mod,calls,providerCalls,events,env}
}
test('receipt and worker are default-off, separate, canonical and secret-protected',async()=>{
 for(const missing of ['SOCIAS_RETO_WHOP_INBOX_ENABLED','SOCIAS_RETO_WHOP_INBOX_SCHEMA_READY','WHOP_WEBHOOK_SECRET']){const f=service({env:{[missing]:undefined}});assert.equal(f.mod.whopInboxHabilitado(),false);assert.equal(f.mod.whopInboxWorkerHabilitado(),false);assert.equal(await f.mod.guardarEventoWhopReto(check(signed(payload())).event),'error');assert.equal(f.calls.length,0)}
 for(const missing of ['SOCIAS_RETO_WHOP_AUTO_WORKER_ENABLED','SOCIAS_RETO_WHOP_AUTO_QUARANTINE_READY','SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED','CRON_SECRET']){const f=service({env:{[missing]:undefined}});assert.equal(f.mod.whopInboxHabilitado(),true);assert.equal(f.mod.whopInboxWorkerHabilitado(),false);assert.equal((await f.mod.procesarInboxWhopReto()).status,'deshabilitado');assert.equal(f.calls.length,0)}
 assert.equal(service({env:{VERCEL_ENV:'preview'}}).mod.whopInboxHabilitado(),false);assert.equal(service({env:{CRON_SECRET:secret}}).mod.whopInboxWorkerHabilitado(),false)
 const f=service();for(const auth of [null,'Bearer '+secret,'Bearer '+cron+'x','bearer '+cron])assert.equal(f.mod.autorizarCronWhopReto(auth),false);assert.equal(f.mod.autorizarCronWhopReto('Bearer '+cron),true)
 const dbDisabled=service({batch:{status:'disabled'}});assert.equal((await dbDisabled.mod.procesarInboxWhopReto()).status,'deshabilitado');assert.deepEqual(dbDisabled.providerCalls,[])
})
test('durable signed route acknowledges duplicate only after enqueue, rejects foreign/tampered, fails retryably if DB fails',async()=>{
 const f=service(),route=load('src/app/api/whop/reto-events/route.ts',{'@/lib/reto-whop-inbox-verifier':verifier,'@/lib/reto-whop-inbox-server':f.mod},{process:{env:f.env}})
 const at=Date.now(),body=signed(payload({timestamp:new Date(at-1000).toISOString()}),at),req=(b=body,url=verifier.WHOP_RETO_WEBHOOK_URL)=>new Request(url,{method:'POST',headers:b.headers,body:b.body})
 assert.equal((await route.POST(req())).status,204);assert.equal((await route.POST(req())).status,204);assert.equal(f.events.size,1);assert.equal(f.calls.length,2)
 const conflict=signed(payload({timestamp:new Date(at-1000).toISOString(),data:{id:p2,account_id:seller}}),at)
 assert.equal((await route.POST(req(conflict))).status,409);assert.equal(f.events.size,1)
 const wrong=signed(payload({account_id:'biz_wrong',timestamp:new Date(at-1000).toISOString()}),at);assert.equal((await route.POST(req(wrong))).status,403)
 const bad=signed(payload({timestamp:new Date(at-1000).toISOString()}),at,'ws_'+'b'.repeat(64));assert.equal((await route.POST(req(bad))).status,401)
 assert.equal((await route.POST(req(body,verifier.WHOP_RETO_WEBHOOK_URL+'?x=1'))).status,404);assert.equal(f.events.size,1)
 const fail=service({dbFailure:true}),retry=load('src/app/api/whop/reto-events/route.ts',{'@/lib/reto-whop-inbox-verifier':verifier,'@/lib/reto-whop-inbox-server':fail.mod},{process:{env:fail.env}})
 assert.equal((await retry.POST(req())).status,503)
 assert.deepEqual(Object.keys(f.calls[0].args).sort(),['p_account_id','p_digest','p_event_at','p_message_id','p_payment_id','p_type'])
})
test('worker never lists merchant payments; exact positive proof imports, adverse signal holds despite current paid, missing fee retries',async()=>{
 const f=service(),r=await f.mod.procesarInboxWhopReto()
 assert.deepEqual(r,{status:'lista',claimed:3,imported:1,alreadyImported:0,held:1,retry:1,stale:0})
 assert.deepEqual(f.providerCalls,[p1,p2,p3])
 const imports=f.calls.filter(c=>c.name==='complete_reto_whop_inbox_import');assert.equal(imports.length,1);assert.equal(imports[0].args.p_proof.paymentId,p1);assert.equal(imports[0].args.p_sync_lease,lease);assert.equal(imports[0].args.p_generation,2)
 const e=imports[0].args.p_proof,{updatedAt,...canonical}=e;assert.ok(updatedAt);assert.equal(imports[0].args.p_digest,crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex'))
 const noncredits=f.calls.filter(c=>c.name==='complete_reto_whop_inbox_noncredit').map(c=>c.args)
 assert.ok(noncredits.some(x=>x.p_reason==='refund_or_dispute'&&x.p_retry===false));assert.ok(noncredits.some(x=>x.p_reason==='commission_unverified'&&x.p_retry===true))
 assert.equal(f.calls.at(-1).name,'finish_reto_whop_sales_sync');assert.doesNotMatch(JSON.stringify(r),/pay_|aff_|user_|fixture/i)
})
test('malformed proof, stale claim, provider failure or unknown DB outcomes fail closed without a second credit',async()=>{
 const singleton={status:'claimed',syncLease:lease,jobs:[job(1,p1)]}
 for(const wrong of [proof(p2),proof(p1,{merchantId:'biz_wrong'}),proof(p1,{commissionCurrency:'USD'}),proof(p1,{commissionMinor:100001})]){
  const f=service({batch:singleton,provider:()=>({estado:'verificada',venta:wrong})});assert.equal((await f.mod.procesarInboxWhopReto()).held,1);assert.ok(!f.calls.some(c=>c.name==='complete_reto_whop_inbox_import'))
 }
 const stale=service({batch:singleton,importOutcome:'stale'});assert.equal((await stale.mod.procesarInboxWhopReto()).stale,1);assert.equal(stale.calls.filter(c=>c.name==='complete_reto_whop_inbox_import').length,1)
 const fail=service({batch:singleton,provider:()=>({estado:'denegado'})});assert.equal((await fail.mod.procesarInboxWhopReto()).retry,1)
 const unknown=service({batch:singleton,importOutcome:'unknown'});assert.equal((await unknown.mod.procesarInboxWhopReto()).status,'error')
 const finish=service({batch:singleton,finishFail:true});assert.equal((await finish.mod.procesarInboxWhopReto()).status,'error')
 const duplicate=service({batch:{status:'claimed',syncLease:lease,jobs:[job(1,p1),job(2,p1)]}});assert.equal((await duplicate.mod.procesarInboxWhopReto()).status,'error');assert.deepEqual(duplicate.providerCalls,[])
})
test('proposed SQL keeps readiness false, exact event dedupe, locked generation CAS and existing service-only ledger import',()=>{
 const sql=read('supabase/migrations/20261203031500_reto_whop_exact_inbox_foundation.sql')
 assert.match(sql,/quarantine_ready boolean not null default false/);assert.match(sql,/values\(true,false\)/)
 assert.match(sql,/message_id text primary key/);assert.match(sql,/on conflict\(message_id\) do nothing/);assert.match(sql,/old_event\.body_digest=p_digest/);assert.match(sql,/event_conflict/)
 assert.match(sql,/generation=j\.generation\+1/);assert.match(sql,/limit p_limit for update skip locked/);assert.match(sql,/j\.generation<>p_generation/);assert.match(sql,/j\.risk_reason is not null or p_proof/)
 assert.match(sql,/public\.import_reto_whop_sales_payment\(p_sync_lease,p_proof,p_digest,p_client_id\)/)
 assert.match(sql,/j\.attempts<8/);assert.match(sql,/make_interval\(secs=>case j\.attempts/)
 assert.match(sql,/revoke all on public\.reto_whop_inbox_control,public\.reto_whop_inbox_events,public\.reto_whop_inbox_jobs from public,anon,authenticated,service_role/)
 assert.equal((sql.match(/enable row level security/g)||[]).length,3);assert.doesNotMatch(sql.replace(/^--.*$/gm,''),/update public\.reto_business_ledger|insert into public\.reto_business_ledger|grant .* to authenticated|set quarantine_ready=true/i)
})
