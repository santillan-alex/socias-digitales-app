const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env});return m.exports}
const reto=load('src/lib/reto-catalogo.ts')
const owner='00000000-0000-4000-8000-000000000081',staff='00000000-0000-4000-8000-000000000085',session='00000000-0000-4000-8000-000000000086',other='00000000-0000-4000-8000-000000000087',code='fixture-code',seller='biz_wCQ2aqZn3wJXuV',client='app_fixture',uid='user_fixture'
const binding={sellerId:seller,affiliateId:'aff_fixture',userId:uid,code},reference={reference:code,code},reviewed={ownerId:owner,state:'revisada',revision:5,showcaseRevision:4,reference,binding}
const env={VERCEL_ENV:'production',SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_OAUTH_ENABLED:'true',WHOP_OAUTH_CLIENT_ID:client,SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED:'true',SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY:'true'}
function ownFixture(opts={}){
 let current=opts.connection??reviewed,reads=0,identityReads=0
 const calls=[],user={id:owner,email:'fixture@example.invalid',email_confirmed_at:'yes',is_anonymous:false}
 const auth={auth:{getUser:async()=>({error:null,data:{user:opts.noUser?null:user}}),getClaims:async()=>({error:null,data:{claims:{sub:opts.badSession?other:owner,session_id:session}}})}}
 const db={from(table){assert.equal(table,'whop_single_affiliate_connections');let id;const q={select(){return q},eq(k,v){assert.equal(k,'owner_id');id=v;return q},maybeSingle:async()=>({data:id===owner?current:null,error:null})};return q},rpc:async(name,args)=>{calls.push({name,args});assert.equal(name,'revalidar_reto_whop_showcase_propio');if(opts.rpcResult)return {data:opts.rpcResult};current={...current,revision:current.revision+1,showcaseRevision:args.p_new_showcase};return {data:{status:'ok',revision:current.revision,showcase_revision:current.showcaseRevision}}}}
 const m=load('src/lib/whop-single-affiliate-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>auth},'./supabase/admin':{createAdminClient:()=>db},'./admin-auth':{},'./reto-catalogo':reto,'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>false},'./catalogo-personal-server':{muestraPersonalHabilitada:()=>true,leerMiMuestra:async()=>({elegible:!opts.ineligible,muestra:{alias:'fixture',publica:!opts.privateAlias,revision:opts.aliasChanged&&reads>0?9:8}})},'./catalogo-personal':{aliasCatalogoPersonal:x=>x==='fixture'},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{},'./whop-single-affiliate':{singleCodeDto:x=>x},'./whop-single-affiliate-provider':{verificarVinculacionWhop:async b=>{reads++;if(opts.staleDuringProof)current={...current,revision:6};return opts.providerNone?null:opts.changedProof?{...b,affiliateId:'aff_Other'}:b}},'./whop-single-affiliate-internal':{},'./reto-affiliate-gate-server':{soyMiembroRetoDiciembreAprobado:async()=>!opts.revoked,soyInscriptaRetoDiciembreValida:async()=>true},'./whop-oauth-server':{leerMiIdentidadWhopVerificada:async()=>{identityReads++;return {ownerId:owner,userId:opts.wrongIdentity||opts.identityChanged&&identityReads>1?'user_Other':uid}}},'./whop-reto-merchant-admin-server':{}},opts.env??env)
 return {m,calls,get reads(){return reads},get current(){return current}}
}
const action={expected:5,showcaseRevision:8,confirmed:true}
test('explicit owner reconsent only legacy reviewed, exact proof, current alias, live identity and one CAS',async()=>{
 const f=ownFixture(),r=await f.m.revalidarConsentimientoMiWhopReto(action)
 assert.equal(r.status,200);assert.equal(r.diagnostic,'connection_verified');assert.deepEqual(r.record,{...reviewed,revision:6,showcaseRevision:8});assert.equal(f.reads,1);assert.equal(f.calls.length,1)
 assert.deepEqual(f.calls[0],{name:'revalidar_reto_whop_showcase_propio',args:{p_actor:owner,p_session:session,p_expected:5,p_old_showcase:4,p_new_showcase:8,p_alias:'fixture',p_client_id:client,p_user:uid,p_code:code,p_affiliate:'aff_fixture',p_reference:code,p_confirmed:true}})
 for(const raw of [{...action,ownerId:other},{...action,code:'different'},{...action,confirmed:false},{...action,expected:0}]){const x=ownFixture();assert.equal((await x.m.revalidarConsentimientoMiWhopReto(raw)).status,400);assert.equal(x.calls.length,0)}
 for(const opts of [{noUser:true},{ineligible:true},{privateAlias:true},{revoked:true},{badSession:true},{wrongIdentity:true},{identityChanged:true},{providerNone:true},{changedProof:true},{aliasChanged:true},{staleDuringProof:true},{connection:{...reviewed,binding:{...binding,affiliateId:'apaf_fixture',proofKind:'product_affiliate',proofProductId:'prod_x'}}}]){
  const x=ownFixture(opts);assert.notEqual((await x.m.revalidarConsentimientoMiWhopReto(action)).status,200);assert.equal(x.calls.length,0)
 }
 const stale=ownFixture({rpcResult:{status:'stale'}});assert.equal((await stale.m.revalidarConsentimientoMiWhopReto(action)).status,409)
})
function adminFixture(opts={}){
 const calls=[],ctx={status:'ready',revision:7,user_id:uid,code,reference:code,showcase_revision:2}
 let rpcCount=0
 const db={rpc:async(name,args)=>{assert.equal(name,'leer_whop_reto_pendiente_verificacion');calls.push({name,args});rpcCount++;return {data:opts.context??(opts.contextChanged&&rpcCount>1?{status:'stale'}:ctx)} }}
 const m=load('src/lib/whop-reto-merchant-admin-server.ts',{'server-only':{},'./admin-auth':{autorizarAdmin:async()=>opts.denied?{error:{status:403}}:{user:{id:staff,email:'fixture@example.invalid',email_confirmed_at:'now'},supabase:{auth:{getClaims:async()=>({data:{claims:{sub:staff,session_id:session}}})}}}},'./supabase/server':{},'./supabase/admin':{createAdminClient:()=>db},'./reto-encuesta-access':{encuestaRetoPara:()=>true},'./reto-experience':{retoExperienciaNuevaPara:()=>true,whopOAuthPropietarioPermitido:()=>true},'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-test-pilot':{},'./whop-oauth-server':{},'./catalogo-personal-server':{},'./reto-affiliate-gate-server':{},'./reto-catalogo':reto,'./whop-single-affiliate':{parseSingleReference:x=>({reference:x,code:x})},'./whop-public-catalog':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-reto-merchant-approval-server':{leerCodigoWhopVerificado:async()=>{calls.push('provider_identity_read');return opts.username===undefined?code:opts.username},aprobarAfiliacionWhopReto:async()=>{throw Error('must not write')}},'./whop-single-affiliate-server':{singleCodeOwnerEnabled:()=>true},'./whop-single-affiliate-provider':{diagnosticarVinculacionWhop:async()=>{calls.push('provider_affiliate_read');return opts.proof??{ok:true,binding}},diagnosticarAlcanceCatalogoWhop:async()=>opts.scope??{ok:true}}},env)
 return {m,calls}
}
const req=new Request('https://fixture.invalid/api/admin/whop-single-code/comprobar-pendiente',{method:'POST'}),check={ownerId:owner,expected:7,confirmed:true}
test('admin pending verification uses only exact current context and provider GET evidence; never approves/create/retries',async()=>{
 const f=adminFixture(),r=await f.m.comprobarPendienteWhopRetoAdmin(req,check)
 assert.deepEqual(r,{status:200,estado:'provider_verified',diagnostico:'owner_reverify_required'})
 assert.deepEqual(f.calls.map(x=>typeof x==='string'?x:x.name),['leer_whop_reto_pendiente_verificacion','provider_identity_read','provider_affiliate_read','leer_whop_reto_pendiente_verificacion'])
 assert.deepEqual(f.calls[0].args,{p_actor:staff,p_session:session,p_owner:owner,p_expected:7,p_client_id:client})
 const outcomes=[
  [{context:{status:'stale'}},409,'stale','stale'],[{context:{status:'blocked'}},409,'blocked','request_not_current'],[{denied:true},403,'blocked','denied'],
  [{proof:{ok:false,reason:'no_exact_match'}},200,'pending','provider_no_exact_match'],[{proof:{ok:false,reason:'incomplete'}},503,'unavailable','provider_incomplete'],[{proof:{ok:false,reason:'http'}},503,'unavailable','provider_http'],[{proof:{ok:false,reason:'invalid_response'}},503,'unavailable','provider_schema'],[{proof:{ok:true,binding:{...binding,userId:'user_Other'}}},409,'blocked','provider_identity_mismatch'],[{contextChanged:true},409,'stale','stale']
 ]
 for(const [opts,status,estado,diagnostico] of outcomes){const g=adminFixture(opts),r=await g.m.comprobarPendienteWhopRetoAdmin(req,check);assert.deepEqual(r,{status,estado,diagnostico});assert.doesNotMatch(JSON.stringify(r),/aff_fixture|user_fixture|fixture-code/)}
 for(const bad of [{...check,retry:true},{...check,code:'x'},{...check,confirmed:false}]){const g=adminFixture();assert.equal((await g.m.comprobarPendienteWhopRetoAdmin(req,bad)).status,400);assert.deepEqual(g.calls,[])}
})
test('both routes same-origin exact body, no overposted code or external writes',async()=>{
 const f=ownFixture(),a=adminFixture(),base='https://fixture.invalid',json=(body,status)=>Response.json(body,{status})
 const cover={'leerImagenAcotada':async(req,max)=>{const b=new Uint8Array(await req.arrayBuffer());if(b.length>max)throw Error();return b}}
 const ownRoute=load('src/app/api/whop-single-code/revalidate-consent/route.ts',{'@/lib/whop-single-affiliate-server':f.m,'@/lib/whop-connection-server':{whopJson:json},'@/lib/class-cover-server':cover}),staffRoute=load('src/app/api/admin/whop-single-code/comprobar-pendiente/route.ts',{'@/lib/whop-reto-merchant-admin-server':a.m,'@/lib/whop-connection-server':{whopJson:json},'@/lib/class-cover-server':cover})
 const post=(u,b,origin=base)=>new Request(base+u,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(b)})
 const u='/api/whop-single-code/revalidate-consent',v='/api/admin/whop-single-code/comprobar-pendiente'
 assert.equal((await ownRoute.POST(post(u,action,'https://evil.invalid'))).status,403);assert.equal((await staffRoute.POST(post(v,check,'https://evil.invalid'))).status,403)
 assert.equal((await ownRoute.POST(post(u,{...action,ownerId:other}))).status,400);assert.deepEqual(f.calls,[])
 assert.equal((await ownRoute.POST(post(u,action))).status,200);assert.equal((await staffRoute.POST(post(v,check))).status,200)
})
