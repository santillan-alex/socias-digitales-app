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
function fixture(opts={}){
 const calls=[]
 const provider=load('src/lib/whop-single-affiliate-provider.ts',{'server-only':{},'./whop-connection':connection,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:opts.identityDenied?'sin_permiso':'verificado',cuenta:{id:opts.foreignIdentity?'biz_other':seller}}),leerAcotado:r=>r.json()},'./whop-single-affiliate':rules})
 const transport=async(raw,request)=>{
  const url=new URL(raw);calls.push({url,request});assert.equal(url.origin,'https://api.whop.com');assert.equal(request.method,'GET');assert.equal(request.redirect,'error');assert.equal(request.headers.Authorization,'Bearer synthetic')
  if(opts.transportError)throw Error('synthetic')
  if(opts.httpError)return Response.json({ignored:'not forwarded'},{status:opts.httpError})
  if(url.pathname==='/api/v1/affiliates')return Response.json({data:opts.legacy?[{id:opts.legacyId??legacy.affiliateId,company:{id:seller},status:'active',user:{id:uid,username:code}}]:[],page_info:{has_next_page:false}})
  assert.equal(request.headers['Api-Version-Date'],'2026-12-01')
  if(url.pathname==='/api/v1/product_affiliates'){
   assert.equal(url.searchParams.get('account_id'),seller);assert.equal(url.searchParams.get('query'),code);assert.equal(url.searchParams.get('first'),'50');assert.equal(url.searchParams.has('status'),false,'Archived target evidence must not be filtered out')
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
