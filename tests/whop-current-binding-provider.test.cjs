/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',code='fixture-code',uid='user_fixture',source='prod_source',target='prod_target'
const env={WHOP_API_KEY:'synthetic',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true'}
const reto=load('src/lib/reto-catalogo.ts'),photo=load('src/lib/whop-photo.ts'),connection={WHOP_EXPECTED_BUSINESS:seller}
const mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':connection,'./whop-photo':photo})
const native=load('src/lib/whop-personal-native-links.ts',{'./whop-public-catalog':mirror,'./reto-catalogo':reto})
const rules=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':connection,'./whop-public-catalog':mirror,'./whop-personal-native-links':native,'./reto-catalogo':reto})
const enrollment=(productId=source,patch={})=>({id:productId===source?'apaf_source':'apaf_target',status:'active',product:{id:productId},user:{id:uid,username:code},...patch})
const binding={sellerId:seller,affiliateId:'apaf_source',userId:uid,code,proofKind:'product_affiliate',proofProductId:source}
const legacy={sellerId:seller,affiliateId:'aff_legacy',userId:uid,code}
const product=id=>({id,account:{id:seller},global_affiliate_status:'enabled',global_affiliate_percentage:30})
const legacyRow=(patch={})=>({id:legacy.affiliateId,company:{id:seller},status:'active',user:{id:uid,username:code},...patch})
function fixture(opts={}){
 const calls=[]
 const provider=load('src/lib/whop-single-affiliate-provider.ts',{'server-only':{},'./whop-connection':connection,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:opts.identityDenied?'sin_permiso':'verificado',cuenta:{id:opts.foreignIdentity?'biz_other':seller}}),leerAcotado:r=>r.json()},'./whop-single-affiliate':rules})
 const transport=async(raw,request)=>{
  const url=new URL(raw);calls.push({url,request});assert.equal(url.origin,'https://api.whop.com');assert.equal(request.method,'GET');assert.equal(request.redirect,'error');assert.equal(request.headers.Authorization,'Bearer synthetic')
  if(opts.transportError)throw Error('synthetic')
  if(opts.httpError)return Response.json({ignored:'not forwarded'},{status:opts.httpError})
  if(opts.pathHTTP?.[url.pathname])return Response.json({ignored:'private-provider-payload'},{status:opts.pathHTTP[url.pathname]})
  if(Object.hasOwn(opts.pathRaw??{},url.pathname))return Response.json(opts.pathRaw[url.pathname])
  if(url.pathname==='/api/v1/affiliates'){
   assert.equal(url.searchParams.get('account_id'),seller);assert.equal(url.searchParams.get('status'),'active')
   if(!url.searchParams.has('query')){
    assert.equal(url.searchParams.get('first'),'50')
    const pages=opts.legacyAccountPages,next=url.searchParams.get('after'),page=pages?(next?pages[1]:pages[0]):null
    return Response.json(page??{data:opts.legacyAccountRows??(opts.legacy?[legacyRow({id:opts.legacyId??legacy.affiliateId})]:[]),page_info:{has_next_page:false}})
   }
   return Response.json({data:opts.legacySearchRows??(opts.legacy?[legacyRow({id:opts.legacyId??legacy.affiliateId})]:[]),page_info:{has_next_page:false}})
  }
  assert.equal(request.headers['Api-Version-Date'],'2026-12-01')
  if(url.pathname==='/api/v1/product_affiliates'){
   assert.equal(url.searchParams.get('account_id'),seller);assert.equal(url.searchParams.get('first'),'50');assert.equal(url.searchParams.has('status'),false,'Archived target evidence must not be filtered out')
   const productId=url.searchParams.get('product_ids')
   if(productId){
    assert.equal(url.searchParams.has('query'),false)
    return Response.json(opts.exactProductRaw?.[productId]??{data:opts.exactProductRows?.[productId]??(opts.rows??[enrollment()]).filter(row=>row.product.id===productId),page_info:{has_next_page:false}})
   }
   assert.equal(url.searchParams.get('query'),code)
   if(opts.raw!==undefined)return Response.json(opts.raw)
   const next=url.searchParams.get('after'),page=opts.pages?(next?opts.pages[1]:opts.pages[0]):null
   return Response.json(page??{data:opts.rows??[enrollment()],page_info:{has_next_page:false}})
  }
  if(url.pathname.startsWith('/api/v1/products/')){
   const id=url.pathname.split('/').at(-1)
   return Response.json({...product(id),...(opts.products?.[id]??{})})
  }
  if(url.pathname==='/api/v1/accounts/'+seller+'/affiliate_program')return Response.json(opts.program??{application_required:false})
  throw Error('Unexpected mock route')
 }
 return {provider,transport,calls}
}
test('current product affiliate binds real apaf source/user/account, with no fabricated global ID or provider writes',async()=>{
 const f=fixture(),r=await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport)
 assert.deepEqual(r,{ok:true,binding});assert.equal(f.calls.some(x=>x.url.pathname==='/api/v1/affiliates'),false)
 assert.deepEqual(await f.provider.verificarVinculacionWhop(binding,env,f.transport),binding)
 assert.equal(f.calls.every(x=>x.request.method==='GET'),true)
})
test('legacy exact four-field binding is retained when there is no current enrollment and is not silently rewritten',async()=>{
 const f=fixture({rows:[],legacy:true})
 assert.deepEqual(await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport),{ok:true,binding:legacy})
 const withBoth=fixture({legacy:true})
 assert.deepEqual(await withBoth.provider.verificarVinculacionWhop(legacy,env,withBoth.transport),legacy)
 const changed=fixture({legacy:true,legacyId:'aff_other'});assert.equal(await changed.provider.verificarVinculacionWhop(legacy,env,changed.transport),null)
})
test('source seller, proof ID, product, immutable user and archived enrollment must match',async()=>{
 for(const opts of [{products:{[source]:{account:{id:'biz_other'}}}},{rows:[enrollment(source,{id:'apaf_other'})]},{rows:[enrollment(source,{user:{id:'user_other',username:code}})]},{rows:[enrollment(source,{status:'archived'})]},{rows:[enrollment(target)]},{foreignIdentity:true},{identityDenied:true}]){
  const f=fixture(opts);assert.equal(await f.provider.verificarVinculacionWhop(binding,env,f.transport),null)
 }
 const f=fixture();assert.equal((await f.provider.diagnosticarVinculacionWhop(code,'not-a-product',env,f.transport)).ok,false);assert.equal(f.calls.length,0)
})
test('prefix search and pagination require an exact unique user and complete non-repeated pages',async()=>{
 const prefixed=enrollment(target,{id:'apaf_prefixed',user:{id:'user_other',username:code+'-more'}})
 const f=fixture({pages:[{data:[prefixed],page_info:{has_next_page:true,end_cursor:'next'}},{data:[enrollment()],page_info:{has_next_page:false}}]})
 assert.deepEqual(await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport),{ok:true,binding});assert.equal(f.calls.filter(x=>x.url.pathname.endsWith('/product_affiliates')).length,2)
 const ambiguous=fixture({rows:[enrollment(),enrollment(target,{user:{id:'user_other',username:code}})]});assert.equal((await ambiguous.provider.diagnosticarVinculacionWhop(code,source,env,ambiguous.transport)).ok,false)
 const duplicate=fixture({rows:[enrollment(),enrollment()]});assert.equal((await duplicate.provider.diagnosticarVinculacionWhop(code,source,env,duplicate.transport)).ok,false)
 for(const raw of [{data:[],page_info:{has_next_page:true}},{data:[],page_info:{}},{data:[enrollment(source,{id:'aff_wrong'})],page_info:{has_next_page:false}}]){const bad=fixture({raw});assert.equal((await bad.provider.diagnosticarVinculacionWhop(code,source,env,bad.transport)).ok,false)}
})
test('source-specific list proves a fresh exact enrollment omitted from the username index and checks its target independently',async()=>{
 const unrelated=enrollment(source,{id:'apaf_different',user:{id:'user_other',username:'different-name'}})
 const f=fixture({rows:[],exactProductRows:{[source]:[unrelated,enrollment()],[target]:[enrollment(target)]},program:{application_required:true}})
 assert.deepEqual(await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport),{ok:true,binding})
 assert.deepEqual(await f.provider.verificarVinculacionWhop(binding,env,f.transport),binding)
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(binding,target,env,f.transport),{ok:true,reason:'enrollment_active'})
 assert.ok(f.calls.some(x=>x.url.searchParams.get('product_ids')===source&&!x.url.searchParams.has('query')))
 assert.ok(f.calls.some(x=>x.url.searchParams.get('product_ids')===target&&!x.url.searchParams.has('query')))
 assert.ok(f.calls.every(x=>x.request.method==='GET'))
})
test('bounded legacy account list matches exactly across pages when username search returns no result',async()=>{
 const unrelated=legacyRow({id:'aff_other',user:{id:'user_other',username:'other-name'}})
 const f=fixture({rows:[],legacySearchRows:[],legacyAccountPages:[{data:[unrelated],page_info:{has_next_page:true,end_cursor:'next'}},{data:[legacyRow()],page_info:{has_next_page:false}}],exactProductRows:{[target]:[enrollment(target,{status:'archived'})]}})
 assert.deepEqual(await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport),{ok:true,binding:legacy})
 assert.deepEqual(await f.provider.verificarVinculacionWhop(legacy,env,f.transport),legacy)
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(legacy,target,env,f.transport),{ok:false,reason:'target_archived'})
 assert.ok(f.calls.some(x=>x.url.pathname.endsWith('/affiliates')&&!x.url.searchParams.has('query')&&x.url.searchParams.get('after')==='next'))
})
test('fallback refuses unknown, ambiguous, archived, out-of-product, or unbounded results without inventing evidence',async()=>{
 const badCases=[
  {exactProductRows:{[source]:[enrollment(source,{status:'archived'})]},legacy:true},
  {exactProductRows:{[source]:[enrollment(target)]},legacy:true},
  {exactProductRows:{[source]:[enrollment(),enrollment(source,{id:'apaf_other',user:{id:'user_other',username:code}})]}},
  {exactProductRaw:{[source]:{data:[enrollment()],page_info:{has_next_page:true,end_cursor:'repeats'}}},legacy:true},
  {legacySearchRows:[],legacyAccountRows:[legacyRow(),legacyRow({id:'aff_other',user:{id:'user_other',username:code}})]},
  {legacySearchRows:[],legacyAccountPages:[{data:[legacyRow()],page_info:{has_next_page:true,end_cursor:'next'}},{data:[legacyRow()],page_info:{has_next_page:false}}]},
  {legacySearchRows:[],legacyAccountRows:[legacyRow({status:'archived'})]},
  {legacySearchRows:[],legacyAccountRows:[]},
 ]
 for(const opts of badCases){const f=fixture({rows:[],...opts});assert.equal((await f.provider.diagnosticarVinculacionWhop(code,source,env,f.transport)).ok,false,JSON.stringify(opts))}
})
test('active exact target enrollment permits custom participation without inventing a commission',async()=>{
 const f=fixture({rows:[enrollment(),enrollment(target)],products:{[target]:{global_affiliate_status:'disabled',global_affiliate_percentage:null}},program:{application_required:true}})
 assert.equal(await f.provider.verificarPermisoProductoWhop(binding,target,env,f.transport),true)
 assert.equal(f.calls.some(x=>x.url.pathname.endsWith('/affiliate_program')),false)
})
test('only an open global program with explicit positive target offer permits a target without enrollment',async()=>{
 const f=fixture();assert.equal(await f.provider.verificarPermisoProductoWhop(binding,target,env,f.transport),true)
 for(const opts of [{program:{application_required:true}},{program:{}},{products:{[target]:{global_affiliate_status:'disabled'}}},{products:{[target]:{global_affiliate_percentage:0}}},{products:{[target]:{global_affiliate_percentage:null}}},{products:{[target]:{global_affiliate_percentage:101}}},{products:{[target]:{account:{id:'biz_other'}}}}]){
  const denied=fixture(opts);assert.equal(await denied.provider.verificarPermisoProductoWhop(binding,target,env,denied.transport),false)
 }
})
test('explicit target withdrawal or mixed target identity wins over open global eligibility',async()=>{
 for(const rows of [[enrollment(),enrollment(target,{status:'archived'})],[enrollment(),enrollment(target),enrollment(target,{id:'apaf_archived',status:'archived'})],[enrollment(),enrollment(target,{user:{id:'user_other',username:code}})]]){
  const f=fixture({rows});assert.equal(await f.provider.verificarPermisoProductoWhop(binding,target,env,f.transport),false)
 }
})
test('disabled reads, provider failure and malformed stored binding do not grant target access',async()=>{
 for(const opts of [{httpError:403},{httpError:429},{transportError:true}]){const f=fixture(opts);assert.equal(await f.provider.verificarPermisoProductoWhop(binding,target,env,f.transport),false)}
 const f=fixture();assert.equal(await f.provider.verificarPermisoProductoWhop(binding,target,{},f.transport),false);assert.equal(f.calls.length,0)
 assert.equal(await f.provider.verificarPermisoProductoWhop({...binding,affiliateId:'aff_fake'},target,env,f.transport),false);assert.equal(f.calls.length,0)
})

test('permission diagnostic preserves boolean behavior and exposes fixed reasons without private provider data',async()=>{
 const cases=[
  [{legacy:true,rows:[enrollment(target)]},legacy,{ok:true,reason:'enrollment_active'}],
  [{legacy:true,rows:[]},legacy,{ok:true,reason:'account_affiliate_active'}],
  [{identityDenied:true},legacy,{ok:false,reason:'identity'}],
  [{legacy:true,legacyId:'aff_other'},legacy,{ok:false,reason:'source_changed'}],
  [{legacy:true,rows:[],pathHTTP:{'/api/v1/product_affiliates':403}},legacy,{ok:false,reason:'enrollment_http_denied'}],
  [{legacy:true,rows:[],pathHTTP:{'/api/v1/product_affiliates':429}},legacy,{ok:false,reason:'enrollment_http_rate_limited'}],
  [{legacy:true,raw:{data:[],page_info:{has_next_page:true}}},legacy,{ok:false,reason:'enrollment_incomplete'}],
  [{legacy:true,raw:{private:'not exposed'}},legacy,{ok:false,reason:'enrollment_invalid_response'}],
  [{legacy:true,rows:[enrollment(source,{status:'unexpected'})]},legacy,{ok:false,reason:'enrollment_invalid_response'}],
  [{legacy:true,pathHTTP:{['/api/v1/products/'+target]:403}},legacy,{ok:false,reason:'product_http_denied'}],
  [{legacy:true,products:{[target]:{account:{id:'biz_other'}}}},legacy,{ok:false,reason:'product_ownership'}],
  [{legacy:true,rows:[enrollment(target,{status:'archived'})]},legacy,{ok:false,reason:'target_archived'}],
  [{legacy:true,rows:[enrollment(target,{user:{id:'user_other',username:code}})]},legacy,{ok:false,reason:'target_identity'}],
  [{legacy:true,rows:[enrollment(target),enrollment(target,{id:'apaf_other'})]},legacy,{ok:false,reason:'target_duplicate'}],
  [{legacy:true,rows:[],products:{[target]:{global_affiliate_status:'disabled'}}},legacy,{ok:false,reason:'global_disabled'}],
  [{legacy:true,rows:[],products:{[target]:{global_affiliate_percentage:0}}},legacy,{ok:false,reason:'global_rate'}],
  [{rows:[enrollment()],program:{application_required:true}},binding,{ok:false,reason:'application_required'}],
  [{rows:[enrollment()],program:{}},binding,{ok:false,reason:'program_invalid_response'}],
  [{rows:[enrollment()],pathHTTP:{['/api/v1/accounts/'+seller+'/affiliate_program']:503}},binding,{ok:false,reason:'program_http_unavailable'}],
  [{pathHTTP:{['/api/v1/products/'+source]:404}},binding,{ok:false,reason:'source_http'}],
  [{products:{[source]:{account:{id:'biz_other'}}}},binding,{ok:false,reason:'source_ownership'}],
  [{rows:[enrollment(source,{status:'archived'})]},binding,{ok:false,reason:'source_archived'}],
 ]
 for(const [opts,stored,expected] of cases){
  const f=fixture(opts),actual=await f.provider.diagnosticarPermisoProductoWhop(stored,target,env,f.transport)
  assert.deepEqual(actual,expected,JSON.stringify(opts))
  assert.equal(await f.provider.verificarPermisoProductoWhop(stored,target,env,f.transport),expected.ok)
  assert.deepEqual(Object.keys(actual).sort(),['ok','reason'])
  assert.doesNotMatch(JSON.stringify(actual),/private|synthetic|fixture-code|apaf_|aff_|user_|biz_|prod_/)
 }
})
test('permission diagnostic validates inputs before reads and sanitizes transport errors',async()=>{
 const f=fixture()
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(binding,'invalid',env,f.transport),{ok:false,reason:'product_invalid'})
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop({...binding,affiliateId:'aff_fake'},target,env,f.transport),{ok:false,reason:'binding_invalid'})
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(binding,target,{},f.transport),{ok:false,reason:'disabled'})
 assert.equal(f.calls.length,0)
 const broken=fixture({transportError:true})
 const actual=await broken.provider.diagnosticarPermisoProductoWhop(legacy,target,env,broken.transport)
 assert.deepEqual(actual,{ok:false,reason:'source_transport'});assert.doesNotMatch(JSON.stringify(actual),/synthetic/)
})

test('account approval is retained when applications are required, without bypassing target offers or withdrawals',async()=>{
 const f=fixture({legacy:true,rows:[],program:{application_required:true}});assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(legacy,target,env,f.transport),{ok:true,reason:'account_affiliate_active'});assert.equal(f.calls.some(x=>x.url.pathname.endsWith('/affiliate_program')),false);
 assert.equal(f.calls.some(x=>x.url.searchParams.has('product_ids')),false,'Existing exact legacy search remains on its original proven read path')
 for(const opts of [{rows:[enrollment(target,{status:'archived'})]},{products:{[target]:{global_affiliate_status:'disabled'}}},{legacyId:'aff_changed'}]){const bad=fixture({legacy:true,rows:[],program:{application_required:true},...opts});assert.equal(await bad.provider.verificarPermisoProductoWhop(legacy,target,env,bad.transport),false)}
})

test('a fresh linkless OAuth proof prefers the exact approved account over an arbitrary product enrollment',async()=>{
 const f=fixture({legacy:true,rows:[enrollment(source)],program:{application_required:true}})
 const result=await f.provider.diagnosticarVinculacionWhop(code,undefined,env,f.transport)
 assert.deepEqual(result,{ok:true,binding:legacy})
 assert.equal(f.calls.some(x=>x.url.pathname.endsWith('/product_affiliates')),false,'positive exact account proof needs no arbitrary product')
 assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(result.binding,target,env,f.transport),{ok:true,reason:'account_affiliate_active'})
 assert.equal(f.calls.some(x=>x.url.pathname.endsWith('/affiliate_program')),false,'account application was already approved')
 assert.ok(f.calls.every(x=>x.request.method==='GET'))
})
test('linkless exact account proof never bypasses current target archive, identity, duplicate or offer checks',async()=>{
 for(const [options,reason] of [
  [{rows:[enrollment(source),enrollment(target,{status:'archived'})]},'target_archived'],
  [{rows:[enrollment(target,{user:{id:'user_other',username:code}})]},'target_identity'],
  [{rows:[enrollment(target),enrollment(target,{id:'apaf_other'})]},'target_duplicate'],
  [{rows:[enrollment(source)],products:{[target]:{global_affiliate_status:'disabled'}}},'global_disabled'],
  [{rows:[enrollment(source)],products:{[target]:{global_affiliate_percentage:0}}},'global_rate'],
  [{rows:[enrollment(source)],products:{[target]:{account:{id:'biz_other'}}}},'product_ownership'],
 ]){
  const f=fixture({legacy:true,program:{application_required:true},...options})
  const result=await f.provider.diagnosticarVinculacionWhop(code,undefined,env,f.transport)
  assert.deepEqual(result,{ok:true,binding:legacy})
  assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(result.binding,target,env,f.transport),{ok:false,reason})
 }
 const fallback=fixture({legacySearchRows:[],legacyAccountRows:[legacyRow()],rows:[enrollment(source)],exactProductRows:{[target]:[enrollment(target,{status:'archived'})]},program:{application_required:true}})
 const result=await fallback.provider.diagnosticarVinculacionWhop(code,undefined,env,fallback.transport)
 assert.deepEqual(result,{ok:true,binding:legacy})
 assert.deepEqual(await fallback.provider.diagnosticarPermisoProductoWhop(result.binding,target,env,fallback.transport),{ok:false,reason:'target_archived'})
})
test('linkless without verified account proof remains product-specific; a separate exact general approval permits globally enabled targets without rewriting the source',async()=>{
 const productOnly=fixture({rows:[enrollment(source)],program:{application_required:true}})
 assert.deepEqual(await productOnly.provider.diagnosticarVinculacionWhop(code,undefined,env,productOnly.transport),{ok:true,binding})
 assert.deepEqual(await productOnly.provider.diagnosticarPermisoProductoWhop(binding,target,env,productOnly.transport),{ok:false,reason:'application_required'})
 const both=fixture({legacy:true,rows:[enrollment(source)],program:{application_required:true}})
 assert.deepEqual(await both.provider.diagnosticarVinculacionWhop(code,source,env,both.transport),{ok:true,binding})
 assert.deepEqual(await both.provider.verificarVinculacionWhop(binding,env,both.transport),binding)
 assert.deepEqual(await both.provider.diagnosticarPermisoProductoWhop(binding,target,env,both.transport),{ok:true,reason:'account_affiliate_active'})
 assert.deepEqual(await both.provider.verificarVinculacionWhop(binding,env,both.transport),binding,'stored product proof must remain unchanged')
 const archived=fixture({legacy:true,rows:[enrollment(source,{status:'archived'})]})
 assert.equal((await archived.provider.diagnosticarVinculacionWhop(code,source,env,archived.transport)).ok,false)
})
test('new exact general permission never bypasses archived target, mismatched subject, global offer, incomplete provider or source proof',async()=>{
 for(const [opts,reason] of [
  [{exactProductRows:{[target]:[enrollment(target,{status:'archived'})]}},'target_archived'],
  [{legacySearchRows:[legacyRow({user:{id:'user_other',username:code}})]},'account_identity'],
  [{products:{[target]:{global_affiliate_status:'disabled'}}},'global_disabled'],
  [{products:{[target]:{global_affiliate_percentage:0}}},'global_rate'],
  [{pathHTTP:{'/api/v1/affiliates':503}},'program_http_unavailable'],
  [{rows:[enrollment(source,{status:'archived'})]},'source_archived'],
 ]){
  const f=fixture({legacy:true,program:{application_required:true},...opts})
  assert.deepEqual(await f.provider.diagnosticarPermisoProductoWhop(binding,target,env,f.transport),{ok:false,reason})
 }
 const general=fixture({legacySearchRows:[],legacyAccountRows:[legacyRow()],program:{application_required:true}})
 assert.deepEqual(await general.provider.diagnosticarPermisoProductoWhop(binding,target,env,general.transport),{ok:true,reason:'account_affiliate_active'})
})
test('catalog onboarding can distinguish a partial enrollment from the verified general program',async()=>{
 for(const [opts,expected] of [
  [{program:{application_required:true}},{ok:false,reason:'application_required'}],
  [{program:{application_required:true},legacy:true},{ok:true,reason:'account_affiliate_active'}],
  [{program:{application_required:false}},{ok:true,reason:'global_open'}],
  [{program:{application_required:true},legacySearchRows:[legacyRow({user:{id:'user_other',username:code}})]},{ok:false,reason:'account_identity'}],
  [{program:{}},{ok:false,reason:'program_invalid_response'}],
 ]){const f=fixture(opts);assert.deepEqual(await f.provider.diagnosticarAlcanceCatalogoWhop(binding,env,f.transport),expected);assert.ok(f.calls.every(x=>x.request.method==='GET'))}
})
