/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const load=(p,deps={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='7113b596-5e18-4a72-822e-21b85d8c611c',actor='ac2e0000-0000-0000-0000-000000000001',session='ac2e0000-0000-0000-0000-000000000002',table='whop_explicit_second_test_affiliate_attempt',retryTable='whop_explicit_second_test_affiliate_retry',thirdTable='whop_explicit_second_test_affiliate_third',origin='https://app.sociasdigitales.com',url=origin+'/api/admin/whop-piloto-crear'
const env={VERCEL_ENV:'production',SOCIAS_WHOP_EXPLICIT_CREATE_TEST_OWNER_ID:owner,SOCIAS_WHOP_EXPLICIT_CREATE_TEST_RETRY_ENABLED:'false',SOCIAS_WHOP_EXPLICIT_CREATE_TEST_THIRD_ENABLED:'false',SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY:'true',SOCIAS_WHOP_OAUTH_ENABLED:'true',WHOP_OAUTH_CLIENT_ID:'app_QNNmSWRkPNwTr1'}
const statuses=load('src/lib/whop-explicit-affiliate-pilot.ts')
const req=(body={confirm:true},headers={},dest=url)=>new Request(dest,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)})
async function configured(fn,patch={}){const old={};for(const k of Object.keys(env)){old[k]=process.env[k];process.env[k]=env[k]}for(const [k,v] of Object.entries(patch)){if(v===undefined)delete process.env[k];else process.env[k]=v}try{return await fn()}finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}}
function fixture(opts={}){
 let claims=0,provider=0,finishes=0,dbReads=0,record=opts.record??null,retryRecord=opts.retryRecord??null,thirdRecord=opts.thirdRecord??null
 const user={id:actor,email:'not-persisted@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 const tables=[table,retryTable,thirdTable],rpcNames=['claim_whop_explicit_second_test_affiliate_attempt','claim_whop_explicit_second_test_affiliate_retry','claim_whop_explicit_second_test_affiliate_third']
 const current=i=>i===2?thirdRecord:i===1?retryRecord:record
 const store=(i,v)=>{if(i===2)thirdRecord=v;else if(i===1)retryRecord=v;else record=v}
 const denied=v=>v?.outcome==='write_denied'&&v.claimed_by===actor&&!!v.finished_at
 const db={rpc:async(name,args)=>{
  claims++;const i=rpcNames.indexOf(name);assert.ok(i>=0);assert.deepEqual(args,{p_actor:actor,p_session:session});if(opts.rpcError)return {error:{},data:null}
  if(i>0&&!denied(record)||i===2&&!denied(retryRecord))return {data:{status:'blocked'}}
  if(current(i))return {data:{status:'attempt_exists'}}
  if(opts.claimStatus)return {data:{status:opts.claimStatus}}
  store(i,{outcome:'claimed',claimed_by:actor})
  return {data:{status:'claimed',user_id:opts.uid??'user_testFixture'}}
 },from(name){
  const i=tables.indexOf(name);assert.ok(i>=0);dbReads++;let patch
  const q={select(field){assert.ok(field==='outcome'||i<2&&field==='outcome,claimed_by');return q},eq(k,v){if(k==='owner_id')assert.equal(v,owner);else assert.deepEqual([k,v],['outcome','claimed']);return q},update(v){finishes++;assert.deepEqual(Object.keys(v).sort(),['finished_at','outcome']);patch=v;return q},async maybeSingle(){if(patch){if(opts.finishError)return{data:null,error:{}};const old=current(i);assert.equal(old.outcome,'claimed');store(i,{...old,...patch})}return {data:current(i),error:opts.readError?{}:null}}};return q
 }}
 const adminProfile={select(f){assert.equal(f,'id,rol,estado');return this},eq(k,v){assert.deepEqual([k,v],['id',actor]);return this},async maybeSingle(){return {data:{id:actor,rol:'admin',estado:'activa',...opts.profile},error:opts.profileError?{}:null}}}
 const service=load('src/lib/whop-explicit-affiliate-pilot-server.ts',{'server-only':{},'./admin-auth':{autorizarAdmin:async()=>opts.denied?{error:Response.json({},{status:403})}:{user,supabase:{from(name){assert.equal(name,'perfiles');return adminProfile},auth:{getClaims:async()=>({data:{claims:{sub:opts.claimSub??actor,session_id:opts.sid??session}},error:opts.claimError?{}:null})}}}},'./supabase/admin':{createAdminClient:()=>db},'./reto-encuesta-access':{encuestaRetoPara:id=>id===owner&&!opts.noSurvey},'./catalogo-test-pilot':{permitePilotoComercialPrueba:id=>id===owner&&!opts.noTest},'./reto-experience':{propietarioPermitidoEnPiloto:id=>id===owner&&!opts.noOAuthScope},'./whop-affiliate-create-pilot-server':{WHOP_AFFILIATE_CREATE_PILOT_OWNER:owner,WHOP_AFFILIATE_CREATE_PILOT_CODE:'surecombine9b',crearAfiliacionWhopPiloto:async input=>{provider++;assert.deepEqual(input,{ownerId:owner,userId:'user_testFixture',code:'surecombine9b'});if(opts.throwProvider)throw Error('must not leak');return opts.providerStatus??'created'}},'./whop-explicit-affiliate-pilot':statuses})
 return {service,get calls(){return {claims,provider,finishes,dbReads}},get record(){return record},get retryRecord(){return retryRecord},get thirdRecord(){return thirdRecord}}
}
test('only current confirmed active administrator may reach the single claim',()=>configured(async()=>{
 for(const opts of [{denied:true},{user:{is_anonymous:true}},{user:{email_confirmed_at:null}},{user:{email:null}},{profile:{estado:'inactiva'}},{profile:{rol:'alumna'}},{profileError:true},{claimSub:owner},{sid:'not-a-uuid'},{claimError:true}]){
  const f=fixture(opts);assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'denied');assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'denied');assert.deepEqual(f.calls,{claims:0,provider:0,finishes:0,dbReads:0})
 }
}))
test('flags fail closed for other UUID, preview, missing verified app/rollout/OAuth/QA scope',async()=>{
 for(const patch of [{SOCIAS_WHOP_EXPLICIT_CREATE_TEST_OWNER_ID:undefined},{SOCIAS_WHOP_EXPLICIT_CREATE_TEST_OWNER_ID:actor},{VERCEL_ENV:'preview'},{SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED:'false'},{SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:undefined},{SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY:'false'},{SOCIAS_WHOP_OAUTH_ENABLED:'false'},{WHOP_OAUTH_CLIENT_ID:'app_other'}])await configured(async()=>{const f=fixture();assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'disabled');assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'disabled');assert.equal(f.calls.claims,0)},patch)
 await configured(async()=>{for(const opts of [{noSurvey:true},{noTest:true},{noOAuthScope:true}]){const f=fixture(opts);assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'disabled');assert.equal(f.calls.claims,0)}})
})
test('an atomic existing claim, ineligible account or invalid identity cannot call Whop',()=>configured(async()=>{
 for(const [opts,outcome] of [[{claimStatus:'blocked'},'blocked'],[{claimStatus:'denied'},'denied'],[{claimStatus:'attempt_exists'},'attempt_exists'],[{rpcError:true},'unavailable'],[{record:{outcome:'claimed'}},'attempt_exists'],[{uid:'bad'},'unavailable']]){const f=fixture(opts);assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),outcome);assert.equal(f.calls.provider,0);assert.equal(f.calls.finishes,0)}
}))
test('normal and concurrent requests use one durable claim and do not change cohort or attach links',()=>configured(async()=>{
 const f=fixture();assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'ready');assert.equal(f.calls.claims,0);const result=await Promise.all([f.service.ejecutarCrearWhopPiloto(req()),f.service.ejecutarCrearWhopPiloto(req())]);assert.deepEqual(result.sort(),['attempt_exists','created']);assert.equal(f.calls.provider,1);assert.equal(f.calls.finishes,1);assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'created');assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'attempt_exists');assert.equal(f.calls.provider,1)
}))
test('provider failures and unknown responses are recorded once, not emitted or retried',()=>configured(async()=>{
 for(const [opts,outcome,stored] of [[{throwProvider:true},'write_unconfirmed','write_unconfirmed'],[{providerStatus:'hidden provider response'},'write_unconfirmed','write_unconfirmed'],[{providerStatus:'read_unavailable'},'read_unavailable','read_unavailable'],[{providerStatus:'already_active'},'already_active','already_active'],[{finishError:true},'claimed','claimed']]){const f=fixture(opts);assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),outcome);assert.equal(f.record.outcome,stored);assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'attempt_exists');assert.equal(f.calls.provider,1)}
}))
test('HTTP route allows only exact same-origin POST with explicit confirm, no caller owner or code',async()=>{
 let writes=[]
 const route=load('src/app/api/admin/whop-piloto-crear/route.ts',{'@/lib/whop-explicit-affiliate-pilot-server':{ejecutarCrearWhopPiloto:async(_request,attempt)=>{writes.push(attempt);return 'created'}},'@/lib/class-cover-server':{leerImagenAcotada:async(r,max)=>{const b=new Uint8Array(await r.arrayBuffer());if(b.byteLength>max)throw Error('large');return b}},'@/lib/whop-connection-server':{whopJson:(body,status=200)=>Response.json(body,{status})}})
 assert.equal(route.GET,undefined)
 for(const r of [req({confirm:true},{origin:'https://wrong.example'}),req({confirm:true},{},url+'?owner=x'),req({confirm:true},{},origin+'/different'),req({confirm:true},{'content-type':'text/plain'}),req({confirm:false}),req({confirm:true,userId:'x'}),req({confirm:true,code:'surecombine9b'}),req({confirm:true,owner}),req({confirm:true,attempt:1}),req({confirm:true,attempt:'2'}),req({confirm:true,attempt:2,owner}),req({confirm:true,attempt:3,owner}),req({confirm:true,attempt:'3'}),req({confirm:true,attempt:4}),req(null),req([])]){const result=await route.POST(r);assert.ok(result.status>=400);assert.deepEqual(await result.json(),{status:'invalid_request'})}
 assert.deepEqual(writes,[]);const result=await route.POST(req());assert.equal(result.status,200);assert.deepEqual(await result.json(),{status:'created'});assert.deepEqual(writes,[1]);const retry=await route.POST(req({confirm:true,attempt:2}));assert.equal(retry.status,200);assert.deepEqual(writes,[1,2]);const third=await route.POST(req({confirm:true,attempt:3}));assert.equal(third.status,200);assert.deepEqual(writes,[1,2,3])
})
test('migration reserves exactly one service-only attempt and verifies persisted prior consent and identity, never approves cohort',()=>{
 const sql=read('supabase/migrations/20261203001020_whop_explicit_second_test_affiliate_attempt.sql');assert.match(sql,/primary key check \(owner_id='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid\)/);assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on function public\.claim_whop_explicit_second_test_affiliate_attempt\(uuid,uuid\) from public,anon,authenticated,service_role/);assert.match(sql,/grant execute on function public\.claim_whop_explicit_second_test_affiliate_attempt\(uuid,uuid\) to service_role/);assert.match(sql,/on conflict do nothing/);assert.match(sql,/whop_oauth_session_is_active\(p_actor,p_session\)/);assert.match(sql,/email_confirmed_at is not null/);assert.match(sql,/reto_encuesta_respuestas/);assert.match(sql,/expires_at>statement_timestamp\(\)/);assert.match(sql,/c\.revision<>1/);assert.match(sql,/c\.state<>'pendiente'/);assert.match(sql,/version_consentimiento_muestra=3/);assert.match(sql,/revision_muestra=c\.showcase_revision/);assert.match(sql,/usuaria_id=target and estado='pendiente'/);assert.doesNotMatch(sql,/\b(update|delete from|insert into) public\.(reto_diciembre_membresias|whop_single_affiliate_connections|perfiles|reto_business_sales)/i)
})

const retryEnv={SOCIAS_WHOP_EXPLICIT_CREATE_TEST_RETRY_ENABLED:'true'}
const deniedFirst={outcome:'write_denied',claimed_by:actor,finished_at:'already recorded'}
test('stale first confirmation cannot consume a second attempt after rollout, and second requires its own flag',async()=>{
 await configured(async()=>{const f=fixture({record:deniedFirst});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'write_denied');assert.equal(await f.service.ejecutarCrearWhopPiloto(req({confirm:true,attempt:2}),2),'disabled');assert.equal(f.calls.claims,0)})
 await configured(async()=>{const f=fixture({record:deniedFirst});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'retry_ready');assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'disabled');assert.equal(f.calls.claims,0);assert.equal(f.calls.provider,0)},retryEnv)
})
test('only definite denied first attempt by same administrator can reserve a second attempt',()=>configured(async()=>{
 for(const first of [null,{outcome:'claimed',claimed_by:actor},{outcome:'write_unconfirmed',claimed_by:actor},{outcome:'read_unavailable',claimed_by:actor},{outcome:'created',claimed_by:actor},{outcome:'already_active',claimed_by:actor},{outcome:'write_denied',claimed_by:owner}]){
  const f=fixture({record:first});assert.notEqual(await f.service.leerEstadoCrearWhopPiloto(),'retry_ready');assert.equal(await f.service.ejecutarCrearWhopPiloto(req({confirm:true,attempt:2}),2),'blocked');assert.equal(f.calls.provider,0);assert.equal(f.retryRecord,null)
 }
},retryEnv))
test('second atomic claim records only the second outcome and never changes first audit, with concurrent POSTs',()=>configured(async()=>{
 const f=fixture({record:deniedFirst});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'retry_ready')
 const second=()=>f.service.ejecutarCrearWhopPiloto(req({confirm:true,attempt:2}),2)
 const result=await Promise.all([second(),second()]);assert.deepEqual(result.sort(),['attempt_exists','created']);assert.equal(f.calls.provider,1);assert.equal(f.calls.finishes,1);assert.deepEqual(f.record,deniedFirst);assert.equal(f.retryRecord.outcome,'created');assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'created');assert.equal(await second(),'attempt_exists');assert.equal(f.calls.provider,1)
},retryEnv))
test('second attempt ambiguity remains durable and cannot be retried even with both flags enabled',()=>configured(async()=>{
 for(const opts of [{throwProvider:true},{finishError:true},{providerStatus:'write_denied'}]){const f=fixture({record:deniedFirst,...opts});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'retry_ready');const second=()=>f.service.ejecutarCrearWhopPiloto(req({confirm:true,attempt:2}),2);assert.match(await second(),/^(write_unconfirmed|claimed|write_denied)$/);assert.equal(await second(),'attempt_exists');assert.equal(f.calls.provider,1);assert.deepEqual(f.record,deniedFirst);assert.notEqual(await f.service.leerEstadoCrearWhopPiloto(),'retry_ready')}
},retryEnv))
test('second migration links to the first durable audit, allows only terminal denial and rechecks all existing target prerequisites',()=>{
 const sql=read('supabase/migrations/20261203002114_whop_explicit_second_test_affiliate_retry_attempt.sql');const first=read('supabase/migrations/20261203001020_whop_explicit_second_test_affiliate_attempt.sql')
 assert.match(sql,/primary key references public\.whop_explicit_second_test_affiliate_attempt\(owner_id\) check \(owner_id='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid\)/);assert.match(sql,/where owner_id=target and claimed_by=p_actor\s+and outcome='write_denied' and finished_at is not null for share/);assert.match(sql,/on conflict do nothing/);assert.match(sql,/enable row level security/);assert.match(sql,/grant execute on function public\.claim_whop_explicit_second_test_affiliate_retry\(uuid,uuid\) to service_role/);assert.doesNotMatch(sql,/\b(update|delete from|insert into) public\.(whop_explicit_second_test_affiliate_attempt|reto_diciembre_membresias|whop_single_affiliate_connections|perfiles|reto_business_sales)\b/i)
 const checks=s=>s.slice(s.indexOf(' perform 1 from public.perfiles where id=target'),s.indexOf(' insert into public.whop_explicit_second_test_affiliate_'))
 assert.equal(checks(sql),checks(first))
})


const thirdEnv={...retryEnv,SOCIAS_WHOP_EXPLICIT_CREATE_TEST_THIRD_ENABLED:'true'},deniedSecond={outcome:'write_denied',claimed_by:actor,finished_at:'second already recorded'}
const thirdRequest=()=>req({confirm:true,attempt:3})
test('third flag cannot replace previous first or second confirmations and requires explicit two-stage authorization',async()=>{
 for(const patch of [{},{...retryEnv},{SOCIAS_WHOP_EXPLICIT_CREATE_TEST_THIRD_ENABLED:'true'}])await configured(async()=>{
  const f=fixture({record:deniedFirst,retryRecord:deniedSecond});assert.equal(await f.service.ejecutarCrearWhopPiloto(thirdRequest(),3),'disabled');assert.notEqual(await f.service.leerEstadoCrearWhopPiloto(),'third_ready');assert.equal(f.calls.claims,0)
 },patch)
 await configured(async()=>{const f=fixture({record:deniedFirst,retryRecord:deniedSecond});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'third_ready');assert.equal(await f.service.ejecutarCrearWhopPiloto(req()),'disabled');assert.equal(await f.service.ejecutarCrearWhopPiloto(req({confirm:true,attempt:2}),2),'disabled');assert.equal(f.calls.claims,0)},thirdEnv)
})
test('third claim requires two definite terminal write denials by the same active administrator, not an ambiguous or incomplete attempt',()=>configured(async()=>{
 const invalid=[null,{outcome:'claimed',claimed_by:actor},{outcome:'write_unconfirmed',claimed_by:actor,finished_at:'recorded'},{outcome:'created',claimed_by:actor,finished_at:'recorded'},{outcome:'already_active',claimed_by:actor,finished_at:'recorded'},{outcome:'write_denied',claimed_by:owner,finished_at:'recorded'},{outcome:'write_denied',claimed_by:actor,finished_at:null}]
 for(const row of invalid)for(const pair of [{record:row,retryRecord:deniedSecond},{record:deniedFirst,retryRecord:row}]){
  const f=fixture(pair);assert.equal(await f.service.ejecutarCrearWhopPiloto(thirdRequest(),3),'blocked');assert.equal(f.calls.provider,0);assert.equal(f.thirdRecord,null)
 }
},thirdEnv))
test('third atomic claim invokes provider once and writes only its own audit, even under concurrent requests',()=>configured(async()=>{
 const f=fixture({record:deniedFirst,retryRecord:deniedSecond});assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'third_ready')
 const third=()=>f.service.ejecutarCrearWhopPiloto(thirdRequest(),3)
 assert.deepEqual((await Promise.all([third(),third()])).sort(),['attempt_exists','created']);assert.deepEqual(f.record,deniedFirst);assert.deepEqual(f.retryRecord,deniedSecond);assert.equal(f.thirdRecord.outcome,'created');assert.equal(f.calls.provider,1);assert.equal(f.calls.finishes,1);assert.equal(await f.service.leerEstadoCrearWhopPiloto(),'created');assert.equal(await third(),'attempt_exists');assert.equal(f.calls.provider,1)
},thirdEnv))
test('third ambiguity or provider refusal remains terminal; neither previous record is reset',()=>configured(async()=>{
 for(const opts of [{throwProvider:true},{finishError:true},{providerStatus:'write_denied'}]){
  const f=fixture({record:deniedFirst,retryRecord:deniedSecond,...opts});const third=()=>f.service.ejecutarCrearWhopPiloto(thirdRequest(),3);assert.match(await third(),/^(write_unconfirmed|claimed|write_denied)$/);assert.equal(await third(),'attempt_exists');assert.equal(f.calls.provider,1);assert.deepEqual(f.record,deniedFirst);assert.deepEqual(f.retryRecord,deniedSecond);assert.notEqual(await f.service.leerEstadoCrearWhopPiloto(),'third_ready')
 }
},thirdEnv))
test('third migration locks both prior denials and preserves the existing narrow account checks and service-only ACL',()=>{
 const sql=read('supabase/migrations/20261203002941_whop_explicit_second_test_affiliate_third_attempt.sql'),first=read('supabase/migrations/20261203001020_whop_explicit_second_test_affiliate_attempt.sql')
 assert.match(sql,/primary key references public\.whop_explicit_second_test_affiliate_retry\(owner_id\) check \(owner_id='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid\)/)
 assert.match(sql,/perform 1 from public\.whop_explicit_second_test_affiliate_attempt where owner_id=target and claimed_by=p_actor\s+and outcome='write_denied' and finished_at is not null for share/)
 assert.match(sql,/perform 1 from public\.whop_explicit_second_test_affiliate_retry where owner_id=target and claimed_by=p_actor\s+and outcome='write_denied' and finished_at is not null for share/)
 assert.match(sql,/enable row level security/);assert.match(sql,/grant execute on function public\.claim_whop_explicit_second_test_affiliate_third\(uuid,uuid\) to service_role/);assert.match(sql,/on conflict do nothing/)
 assert.doesNotMatch(sql,/\b(update|delete from|insert into) public\.(whop_explicit_second_test_affiliate_attempt|whop_explicit_second_test_affiliate_retry|reto_diciembre_membresias|whop_single_affiliate_connections|perfiles|reto_business_sales)\b/i)
 const checks=s=>s.slice(s.indexOf(' perform 1 from public.perfiles where id=target'),s.indexOf(' insert into public.whop_explicit_second_test_affiliate_'))
 assert.equal(checks(sql),checks(first))
})
