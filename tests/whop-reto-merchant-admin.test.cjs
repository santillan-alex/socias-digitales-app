/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',session='00000000-0000-4000-8000-000000000003',attempt='00000000-0000-4000-8000-000000000004'
const userId='user_fixture',username='verified-code',client='app_fixture',seller='biz_wCQ2aqZn3wJXuV',link='https://whop.com/mujerblack/fixture?a='+username
const env={VERCEL_ENV:'production',SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED:'true',SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY:'true',SOCIAS_WHOP_OAUTH_ENABLED:'true',WHOP_OAUTH_CLIENT_ID:client}
const dto=(reference=username,revision=1,state='pendiente')=>({ownerId:owner,state,revision,showcaseRevision:3,reference:{reference,code:username},binding:state==='revisada'?{sellerId:seller,affiliateId:'aff_fixture',userId,code:username}:null})
const reto=load('src/lib/reto-catalogo.ts')
function setup(opts={}){
 let calls=[],row=opts.row??null,marker=opts.marker??null,claimed=false,dispatch=false,reverified=false,finished=opts.preAttemptSuccess?'created':null,proofSaved=false,recordCalls=0
 const supabase={auth:{getUser:async()=>({data:{user:opts.noUser?null:{id:owner,email:'fixture@example.invalid',email_confirmed_at:'now',is_anonymous:opts.anon}}}),getClaims:async()=>({data:{claims:{sub:owner,session_id:opts.badSession?'bad':session}}})}}
 const service={from(table){let payload,filters={};let q={select(){return q},eq(k,v){filters[k]=v;return q},update(x){payload=x;return q},async maybeSingle(){
  if(table==='whop_single_affiliate_connections')return {data:row,error:opts.recordError?{}:null}
  if(table==='whop_reto_merchant_requests')return {data:marker,error:opts.markerError?{}:null}
  if(table==='reto_diciembre_membresias')return {data:opts.notReto?null:{usuaria_id:owner,estado:opts.revoked?'revocada':'pendiente'},error:opts.membershipError?{}:null}
  if(table==='whop_reto_merchant_approval_attempts'){calls.push(['finish',payload,filters]);finished=payload.outcome;return {data:{outcome:payload.outcome}}}
  if(table==='whop_catalogo_public_snapshot')return {data:opts.sourceStale?null:{native:true}}
  throw Error('unhandled')
 }};return q},rpc:async(name,args)=>{
  calls.push([name,args])
  if(name==='request_whop_reto_merchant_approval'){
   assert.equal(args.p_actor,owner);assert.equal(args.p_session,session);assert.equal(args.p_whop_user_id,userId);assert.equal(args.p_code,username)
   if(opts.consentStale)return {data:{status:'blocked'}}
   row=row??dto();marker={owner_id:owner,seller_id:seller,client_id:client,whop_user_id:userId,code:row.reference.code,reference:row.reference.reference,connection_revision:row.revision,showcase_revision:row.showcaseRevision,consent_version:1,...opts.markerOverride};return {data:{status:'requested',revision:row.revision}}
  }
  if(name==='read_whop_reto_merchant_approval')return {data:opts.revoked?'waiting':opts.merchantStatus??(opts.preAttemptSuccess?'created':'ready')}
  if(name==='read_whop_reto_merchant_general_proof_status'){
   if(opts.generalProofReadError)return {error:{}}
   if(!['created','already_active'].includes(finished)||opts.inapplicableProof)return {data:{status:'not_applicable'}}
   if(proofSaved)return {data:{status:'recorded'}}
   return {data:{status:'pending',attempt_id:attempt,user_id:userId,code:username,reference:row?.reference.reference,showcase_revision:3,source_affiliate_id:'apaf_fixture',source_product_id:'prod_fixture',...opts.proofContextOverride}}
  }
  if(name==='record_whop_reto_merchant_general_proof'){
   assert.equal(args.p_attempt,attempt);assert.equal(args.p_general_affiliate_id,'aff_general');recordCalls++
   if(opts.recordFailsFirst&&recordCalls===1)return {error:{}}
   proofSaved=true;return {data:'recorded'}
  }
  if(name==='claim_whop_reto_merchant_approval'){if(claimed||opts.duplicate)return {data:{status:'attempt_exists'}};claimed=true;return {data:{status:'claimed',attempt_id:attempt,user_id:userId,code:username,reference:opts.native?link:username,showcase_revision:3}}}
  if(name==='claim_whop_reto_merchant_read_retry'){assert.equal(args.p_confirmed,true);if(claimed||opts.retryRejected)return {data:{status:'attempt_exists'}};claimed=true;return {data:{status:'claimed',attempt_id:attempt,user_id:userId,code:username,reference:username,showcase_revision:3}}}
  if(name==='confirm_whop_reto_merchant_write'){assert.equal(args.p_attempt,attempt);if(dispatch||opts.consentStale)return {data:false};dispatch=true;return {data:true}}
  throw Error('RPC')
 }}
 const legacy={singleCodeOwnerEnabled:()=>opts.flag!==false,revalidarMiConexionWhopReto:async()=>{calls.push(['reverify']);reverified=true;if(opts.changedAfterVerify)row=dto(row.reference.reference,row.revision+1,'revisada');if(opts.reverifyThrow)throw Error('verification failed');if(opts.reverifyError)return {status:503,diagnostic:'whop_verification_unavailable'};if(opts.changedAfterVerify)return {status:409,record:row,diagnostic:'reto_activation_unconfirmed'};return opts.existingActive?{status:200,record:dto(row.reference.reference,row.revision+1,'revisada'),diagnostic:'connection_verified'}:{status:200,record:row,diagnostic:'whop_no_exact_match'}}}
 const m=load('src/lib/whop-reto-merchant-admin-server.ts',{
  'server-only':{},'./admin-auth':{autorizarAdmin:async()=>opts.notAdmin?{error:{status:403}}:{user:{id:admin,email:'fixture@example.invalid',email_confirmed_at:'now'},supabase:{auth:{getClaims:async()=>({data:{claims:{sub:admin,session_id:session}}})}}}},
  './supabase/server':{createClient:async()=>supabase},'./supabase/admin':{createAdminClient:()=>service},
  './reto-encuesta-access':{encuestaRetoPara:()=>opts.flag!==false},'./reto-experience':{retoExperienciaNuevaPara:()=>opts.flag!==false,whopOAuthPropietarioPermitido:()=>opts.flag!==false},'./test-accounts':{esCuentaPrueba:()=>opts.qa===true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>opts.qa===true},
  './whop-oauth-server':{leerMiIdentidadWhopVerificada:async()=>opts.noIdentity?null:{ownerId:owner,userId:opts.identityChangedAfter&&reverified?'user_Other':userId}},'./catalogo-personal-server':{leerMiMuestra:async()=>({elegible:!opts.noConsent,muestra:{publica:!opts.noConsent,revision:3}})},'./reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>!opts.notReto&&!opts.revoked},
  './reto-catalogo':reto,'./whop-single-affiliate':{singleCodeDto:x=>x,parseSingleReference:r=>typeof r==='string'?{reference:r,code:r===link?username:r}:null,validateReferenceInSnapshot:(r,s)=>r===link&&s?{proof:{productId:'prod_fixture'}}:null},
  './whop-public-catalog':{WHOP_MIRROR_KEY:'mujerblack'},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-reto-merchant-approval-server':{leerCodigoWhopVerificado:async uid=>{calls.push(['providerRead',uid]);return opts.codeMismatch?null:username},aprobarAfiliacionWhopReto:async(input,beforeWrite)=>{calls.push(['providerPreflight',input]);if(opts.existingActive)return 'already_active';if(opts.providerFail)return 'read_unavailable';if(!await beforeWrite())return 'blocked';calls.push(['providerWrite']);return opts.unknown?'provider arbitrary message':'created'}},
  './whop-single-affiliate-provider':{diagnosticarAfiliacionWhop:async actual=>{calls.push(['generalProofGET',actual]);return opts.generalReadFails?{ok:false,reason:'http'}:{ok:true,binding:{sellerId:seller,affiliateId:'aff_general',userId,code:username,...opts.providerGeneralOverride}}}},
  './whop-single-affiliate-server':legacy
 })
 return {m,calls,service}
}
function flags(){Object.assign(process.env,env)}
const request={confirmed:true,expected:null,consentVersion:1},approval={ownerId:owner,expected:1,confirmed:true},webRequest=new Request('https://example.invalid/api/admin/whop-reto-merchant-approval',{method:'POST'})
test('student request trusts only server verified own OAuth + Reto and current consent; no direct provider create',async()=>{
 flags()
 for(const x of [{notReto:true},{revoked:true},{noIdentity:true},{noConsent:true},{anon:true},{flag:false},{badSession:true}]){
  const r=setup(x);assert.notEqual((await r.m.solicitarAfiliacionWhopReto(request)).status,200);assert.deepEqual(r.calls,[]);assert.deepEqual(await r.m.leerMiSolicitudAfiliacionWhopReto(),{available:false,requested:false})
 }
 const r=setup();assert.equal((await r.m.solicitarAfiliacionWhopReto({...request,code:'user-input'})).status,400);assert.deepEqual(r.calls,[])
 const out=await r.m.solicitarAfiliacionWhopReto(request);assert.equal(out.status,200);assert.equal(out.record.reference.reference,username);assert.equal(out.merchantRequested,true);assert.deepEqual(r.calls.map(x=>x[0]),['providerRead','request_whop_reto_merchant_approval','reverify'])
})
test('pending native link uses same exact reference/revision; stale reference or consent blocks',async()=>{
 flags()
 const r=setup({row:dto(link,4)});const out=await r.m.solicitarAfiliacionWhopReto({...request,expected:4});assert.equal(out.status,200);assert.equal(out.record.reference.reference,link);assert.equal(out.record.revision,4)
 for(const opts of [{sourceStale:true},{codeMismatch:true},{consentStale:true}]){
  const r=setup({row:dto(link,4),...opts});assert.notEqual((await r.m.solicitarAfiliacionWhopReto({...request,expected:4})).status,200);assert(!r.calls.some(x=>x[0]==='reverify'))
 }
 const already=setup({existingActive:true});assert.equal((await already.m.solicitarAfiliacionWhopReto(request)).diagnostic,'connection_verified');assert(!already.calls.some(x=>x[0]==='providerWrite'))
})
test('failed Whop verification returns an exactly read back durable request, never activation or another request',async()=>{
 flags()
 for(const fixture of [{reverifyError:true},{reverifyThrow:true}]){
  const r=setup(fixture),out=await r.m.solicitarAfiliacionWhopReto(request)
  assert.equal(out.status,200);assert.equal(out.merchantRequested,true);assert.equal(out.diagnostic,'whop_verification_unavailable');assert.deepEqual(out.record,dto());assert.deepEqual(await r.m.leerMiSolicitudAfiliacionWhopReto(),{available:true,requested:true})
  assert.equal(r.calls.filter(c=>c[0]==='request_whop_reto_merchant_approval').length,1);assert.equal(r.calls.filter(c=>c[0]==='reverify').length,1);assert(!r.calls.some(c=>c[0]==='providerWrite'))
 }
 for(const fixture of [{markerOverride:{whop_user_id:'user_Other'}},{markerOverride:{seller_id:'biz_Other'}},{markerOverride:{connection_revision:2}},{markerOverride:{showcase_revision:4}},{markerOverride:{reference:'different'}},{markerError:true},{identityChangedAfter:true},{changedAfterVerify:true}]){
  const r=setup({reverifyError:true,...fixture}),out=await r.m.solicitarAfiliacionWhopReto(request)
  assert.notEqual(out.status,200);assert.equal(out.merchantRequested,undefined);assert.equal(out.diagnostic,undefined);assert(!r.calls.some(c=>c[0]==='providerWrite'))
 }
})
test('admin action requires exact consented claim, rechecks before one external write, never retries',async()=>{
 flags()
 for(const x of [{notAdmin:true},{flag:false},{duplicate:true}]){
  const r=setup(x);assert.notEqual(await r.m.ejecutarAprobacionWhopReto(webRequest,approval),'created');assert(!r.calls.some(c=>c[0]==='providerPreflight'))
 }
 const r=setup();assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,{...approval,code:username}),'invalid_request');assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,approval),'created');assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,approval),'attempt_exists')
 assert.equal(r.calls.filter(c=>c[0]==='providerWrite').length,1);assert.deepEqual(r.calls.map(c=>c[0]),['claim_whop_reto_merchant_approval','providerPreflight','confirm_whop_reto_merchant_write','providerWrite','finish','claim_whop_reto_merchant_approval'])
 for(const opts of [{consentStale:true},{qa:true},{native:true,sourceStale:true}]){
  const r=setup(opts);assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,approval),'blocked');assert(!r.calls.some(c=>c[0]==='providerWrite'))
 }
 const q=setup({qa:true,existingActive:true});assert.equal(await q.m.ejecutarAprobacionWhopReto(webRequest,approval),'already_active');assert(!q.calls.some(c=>c[0]==='providerWrite'))
 const ambiguous=setup({unknown:true});assert.equal(await ambiguous.m.ejecutarAprobacionWhopReto(webRequest,approval),'write_unconfirmed');assert.equal(await ambiguous.m.ejecutarAprobacionWhopReto(webRequest,approval),'attempt_exists')
})
test('reviewed source-product upgrade records an exact additive proof; retry after persistence error only reads, never repeats merchant write',async()=>{
 flags()
 const reviewed={...dto(username,2,'revisada'),binding:{sellerId:seller,affiliateId:'apaf_fixture',userId,code:username,proofKind:'product_affiliate',proofProductId:'prod_fixture'}}
 const r=setup({row:reviewed,recordFailsFirst:true}),upgrade={...approval,expected:2}
 assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'proof_pending')
 assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'already_active')
 assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'already_active')
 assert.equal(r.calls.filter(c=>c[0]==='providerWrite').length,1)
 assert.equal(r.calls.filter(c=>c[0]==='generalProofGET').length,2)
 assert.equal(r.calls.filter(c=>c[0]==='record_whop_reto_merchant_general_proof').length,2)
 const recovered=setup({row:reviewed,duplicate:true,preAttemptSuccess:true})
 const m=await recovered.m.leerEstadosAprobacionWhopRetoAdmin(recovered.service,[{ownerId:owner,revision:2}]);assert.equal(m.get(owner),'proof_pending')
 assert.equal(await recovered.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'already_active')
 assert.equal(recovered.calls.filter(c=>c[0]==='providerWrite'||c[0]==='providerPreflight').length,0)
 for(const opts of [{proofContextOverride:{user_id:'user_other'}},{proofContextOverride:{showcase_revision:8}},{providerGeneralOverride:{userId:'user_other'}},{providerGeneralOverride:{sellerId:'biz_other'}},{providerGeneralOverride:{code:'different'}},{providerGeneralOverride:{affiliateId:'apaf_other'}},{generalReadFails:true}]){
  const fail=setup({row:reviewed,duplicate:true,preAttemptSuccess:true,...opts})
  assert.equal(await fail.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'proof_pending')
  assert(!fail.calls.some(c=>c[0]==='providerWrite'||c[0]==='record_whop_reto_merchant_general_proof'))
 }
 const unrelated=setup({row:reviewed,duplicate:true})
 assert.equal(await unrelated.m.ejecutarAprobacionWhopReto(webRequest,upgrade),'attempt_exists')
 assert(!unrelated.calls.some(c=>c[0]==='generalProofGET'||c[0]==='providerWrite'))
})
test('admin review mode remains legacy for non-Reto, blocked on retired Reto and DB failure',async()=>{
 flags()
 for(const [opts,expected] of [[{notReto:true},'legacy'],[{revoked:true},'waiting'],[{membershipError:true},'unavailable'],[{notAdmin:true},'unavailable'],[{},'ready']]){
  const r=setup(opts);const m=await r.m.leerEstadosAprobacionWhopRetoAdmin(r.service,[{ownerId:owner,revision:1}]);assert.equal(m.get(owner),expected)
 }
})
test('migration restricts claim/reservation to service, uses two independent uniqueness guards and does not grant access',()=>{
 const sql=read('supabase/migrations/20261203011550_whop_reto_merchant_approval.sql')
 assert.match(sql,/unique\(seller_id,whop_user_id\)/);assert.match(sql,/\(seller_id,lower\(code\)\)/);assert.match(sql,/on conflict do nothing returning attempt_id/);assert.match(sql,/dispatch_reserved_at is null/);assert.match(sql,/grant execute[^;]+to service_role;/s);assert.match(sql,/enable row level security/);assert.doesNotMatch(sql,/update public\.reto_diciembre_membresias|insert into public\.reto_diciembre_membresias|update public\.perfiles/i)
})

test('explicit pre-dispatch read retry uses only the dedicated claim and never falls back to ordinary approval',async()=>{
 flags()
 const req={...approval,retry:true}
 for(const bad of [{...approval,retry:false},{...approval,retry:'true'},{...req,confirmed:false},{...req,extra:true}]){const r=setup();assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,bad),'invalid_request');assert.deepEqual(r.calls,[])}
 for(const opts of [{notAdmin:true},{flag:false},{retryRejected:true}]){const r=setup(opts);assert.notEqual(await r.m.ejecutarAprobacionWhopReto(webRequest,req),'created');assert(!r.calls.some(c=>c[0]==='providerPreflight'||c[0]==='providerWrite'||c[0]==='claim_whop_reto_merchant_approval'))}
 const r=setup();assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,req),'created');assert.equal(await r.m.ejecutarAprobacionWhopReto(webRequest,req),'attempt_exists');assert.equal(r.calls.filter(c=>c[0]==='providerWrite').length,1);assert(!r.calls.some(c=>c[0]==='claim_whop_reto_merchant_approval'));assert.equal(r.calls[0][0],'claim_whop_reto_merchant_read_retry')
 const failed=setup({providerFail:true});assert.equal(await failed.m.ejecutarAprobacionWhopReto(webRequest,req),'read_unavailable');assert(!failed.calls.some(c=>c[0]==='providerWrite'||c[0]==='confirm_whop_reto_merchant_write'))
 const a=setup({merchantStatus:'read_retry_ready'});assert.equal((await a.m.leerEstadosAprobacionWhopRetoAdmin(a.service,[{ownerId:owner,revision:1}])).get(owner),'read_retry_ready')
})
test('same-origin POST route forwards the explicit retry flag only to the authenticated retry handler',async()=>{
 flags();const r=setup(),bounded=[]
 const route=load('src/app/api/admin/whop-reto-merchant-approval/route.ts',{
  '@/lib/whop-reto-merchant-admin-server':r.m,
  '@/lib/class-cover-server':{leerImagenAcotada:async(req,max)=>{bounded.push(max);const a=new Uint8Array(await req.arrayBuffer());if(a.length>max)throw Error('too large');return a}},
  '@/lib/whop-connection-server':{whopJson:(body,status)=>Response.json(body,{status})}
 })
 const req=(body,origin='https://example.invalid',query='')=>new Request('https://example.invalid/api/admin/whop-reto-merchant-approval'+query,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
 assert.equal((await route.POST(req({...approval,retry:true},'https://elsewhere.invalid'))).status,403)
 assert.equal((await route.POST(req({...approval,retry:true},'https://example.invalid','?retry=1'))).status,403)
 assert.deepEqual(r.calls,[]);assert.equal(bounded.length,0)
 assert.equal((await route.POST(req({...approval,retry:false}))).status,400)
 assert.equal((await route.POST(req({...approval,retry:true,extra:'x'.repeat(1200)}))).status,400)
 assert.deepEqual(r.calls,[])
 const res=await route.POST(req({...approval,retry:true}));assert.equal(res.status,200);assert.deepEqual(await res.json(),{estado:'created'})
 assert.equal(r.calls[0][0],'claim_whop_reto_merchant_read_retry');assert.equal(r.calls.filter(c=>c[0]==='providerWrite').length,1)
 assert(bounded.every(n=>n===1024))
})
