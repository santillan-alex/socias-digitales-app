const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000001',seller='biz_fixture',code='fixture-code',env={VERCEL_ENV:'production',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID:owner,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A:'https://whop.com/mujerblack/a?a=fixture-code',SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B:'https://whop.com/mujerblack/b?a=fixture-code'}
function setup({admin=true,active=true,stale=false,provider={ok:true,binding:{sellerId:seller,affiliateId:'aff_fixture',userId:'user_fixture',code}}}={}){
 let calls=0,authCalls=0
 const mod=load('src/lib/whop-affiliate-pilot-diagnostic-server.ts',{'server-only':{},'./admin-auth':{autorizarAdmin:async()=>{authCalls++;return !admin||stale&&authCalls===2?{error:{status:403}}:{user:{id:owner,email_confirmed_at:'confirmed'},supabase:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{id:owner,estado:active?'activa':'inactiva'},error:null})})})})}}}},'./reto-catalogo':{idReto:id=>id===owner},'./test-accounts':{esCuentaPrueba:()=>false},'./whop-single-affiliate':{codeFromNativeLink:x=>x===env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A?code:null},'./whop-single-affiliate-internal':{internalPilotForOwner:(id,c,e)=>id===owner&&c===code&&e.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED==='true'&&e.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B===env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B?[{}]:null},'./whop-single-affiliate-provider':{diagnosticarAfiliacionWhop:async c=>{assert.equal(c,code);calls++;return provider}},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller}})
 return {mod,calls:()=>calls}
}
const req=new Request('https://example.invalid/api/admin/whop/affiliate-pilot-diagnostic',{method:'POST',headers:{origin:'https://example.invalid'}})
test('private diagnostic returns only exact immutable evidence, rechecks auth, no approval or writes',async()=>{
 const x=setup();assert.deepEqual(await x.mod.consultarDiagnosticoPiloto(req,env),{status:200,body:{estado:'verificado',sellerId:seller,affiliateId:'aff_fixture',userId:'user_fixture'}});assert.equal(x.calls(),1)
 for(const opts of [{admin:false},{active:false},{stale:true}]){const x=setup(opts);assert.equal((await x.mod.consultarDiagnosticoPiloto(req,env)).status,403);assert.equal(x.calls(),opts.stale?1:0)}
 for(const e of [{...env,VERCEL_ENV:'preview'},{...env,SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'false'},{...env,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B:'wrong'},{...env,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED:'false'}]){const x=setup();assert.equal((await x.mod.consultarDiagnosticoPiloto(req,e)).status,403);assert.equal(x.calls(),0)}
 assert.doesNotMatch(read('src/lib/whop-affiliate-pilot-diagnostic-server.ts'),/\.update\(|\.insert\(|\.rpc\(|createAdminClient\(/)
})
test('failure is classified; no arbitrary IDs/code or provider payload',async()=>{
 const x=setup({provider:{ok:false,reason:'http',httpStatus:403,raw:'private'}});assert.deepEqual(await x.mod.consultarDiagnosticoPiloto(req,env),{status:200,body:{estado:'http',httpStatus:403}})
 const y=setup({provider:{ok:true,binding:{sellerId:'biz_other',affiliateId:'aff_fixture',userId:'user_fixture',code}}});assert.deepEqual(await y.mod.consultarDiagnosticoPiloto(req,env),{status:200,body:{estado:'invalid_binding'}})
})
test('explicit POST only, rejects body, queries and cross-origin before lookup',async()=>{
 let calls=0;const route=load('src/app/api/admin/whop/affiliate-pilot-diagnostic/route.ts',{'@/lib/whop-connection-server':{whopJson:(b,s=200)=>Response.json(b,{status:s})},'@/lib/whop-affiliate-pilot-diagnostic-server':{consultarDiagnosticoPiloto:async()=>{calls++;return {status:200,body:{estado:'verificado'}}}}})
 assert.equal(route.GET,undefined);assert.equal((await route.POST(req)).status,200);assert.equal(calls,1)
 for(const r of [new Request(req.url,{method:'POST',headers:{origin:'https://else.invalid'}}),new Request(req.url+'?code=other',{method:'POST',headers:{origin:'https://example.invalid'}}),new Request(req.url,{method:'POST',headers:{origin:'https://example.invalid'},body:'{"code":"other"}'})])assert.equal((await route.POST(r)).status,403)
 assert.equal(calls,1)
})
