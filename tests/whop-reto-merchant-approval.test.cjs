/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const load=(p,deps={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',ownerId='ad9e0000-0000-0000-0000-000000000001',userId='user_synthetic',code='test-socias',sourceProductId='prod_source'
const input={ownerId,userId,code,reference:code,source:'verified_oauth'}
const linkInput={...input,source:'native_link',sourceProductId,reference:'https://whop.com/mujerblack/example?a='+code}
const env={VERCEL_ENV:'production',SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED:'true',SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',WHOP_API_KEY:'SYNTHETIC_TEST_KEY'}
const legacy=(p={})=>({id:'aff_synthetic',company:{id:seller},status:'active',user:{id:userId,username:code},...p})
const product=(p={})=>({id:'apaf_synthetic',product:{id:sourceProductId},status:'active',user:{id:userId,username:code},...p})
const otherLegacy=legacy({id:'aff_other',user:{id:'user_other',username:'other'}})
const otherProduct=product({id:'apaf_other',product:{id:'prod_other'},user:{id:'user_other',username:'other'}})
const paged=(data=[],page_info={has_next_page:false})=>({data,page_info})
const reference=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{},'./reto-catalogo':{},'./whop-personal-native-links':{nativeProductLink:x=>typeof x==='string'&&/^https:\/\/whop\.com\/mujerblack\/[a-z0-9-]+\?a=[A-Za-z0-9-]{1,80}$/.test(x)?{url:x,productUrl:x.split('?')[0]}:null}})
function fixture(opts={}){
 const calls=[],checkpoints=[]
 const api=load('src/lib/whop-reto-merchant-approval-server.ts',{'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},
  './whop-single-affiliate':reference,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:opts.noMerchant?'sin_permiso':'verificado',cuenta:{id:opts.wrongMerchant?'biz_wrong':seller}}),leerAcotado:r=>r.json()}})
 const transport=async(url,request)=>{
  const u=new URL(url),type=u.pathname.split('/')[3],id=u.pathname.split('/')[4],method=request.method
  calls.push({u,method,body:request.body})
  assert.equal(u.origin,'https://api.whop.com');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');assert.equal(request.headers.Authorization,'Bearer SYNTHETIC_TEST_KEY');assert.equal(request.headers['Api-Version-Date'],'2026-12-01')
  if(type==='users'&&method==='GET'){assert.equal(id,userId);assert.equal(u.searchParams.get('include_balance'),'false');return Response.json(opts.profile??{id:userId,username:code})}
  if(type==='products'&&method==='GET')return Response.json({id,account:{id:opts.foreignProduct?'biz_foreign':seller}})
  if(type==='accounts'&&id===seller&&u.pathname.endsWith('/affiliate_program')&&method==='GET')return Response.json(opts.program??{application_required:false})
  if((type==='affiliates'||type==='product_affiliates')&&!id&&method==='GET'){
   assert.equal(u.searchParams.get('account_id'),seller);assert.equal(u.searchParams.get('first'),'50')
   const scope=type+'_'+(u.searchParams.has('product_ids')?'source':u.searchParams.get('status')??(u.searchParams.has('query')?'query':'all'))
   if(scope.endsWith('_query'))assert.equal(u.searchParams.get('query'),code)
   if(scope.endsWith('_source'))assert.equal(u.searchParams.get('product_ids'),sourceProductId)
   if(opts.readFailure===scope)return Response.json({message:'do not propagate provider detail'},{status:403})
   if(opts.pages?.[scope])return Response.json(u.searchParams.has('after')?opts.pages[scope][1]:opts.pages[scope][0])
   return Response.json(paged(opts.rows?.[scope]??[]))
  }
  if(type==='affiliates'&&!id&&method==='POST'){
   assert.deepEqual(JSON.parse(request.body),{account_id:seller,user_identifier:userId});assert.equal(request.headers['Content-Type'],'application/json');assert.equal(checkpoints.length,1)
   if(opts.throwWrite)throw Error('sensitive provider detail')
   if(opts.writeHTTP)return Response.json({message:'sensitive provider detail'},{status:opts.writeHTTP})
   return Response.json(opts.created??legacy())
  }
  if(type==='affiliates'&&id==='aff_synthetic'&&method==='GET')return Response.json(opts.readback??legacy())
  throw Error('unexpected mock request')
 }
 const before=async()=>{checkpoints.push(calls.length);if(opts.throwCheck)throw Error('stale');return opts.allowWrite??true}
 return {api,calls,checkpoints,run:(i=input,e=env,b=before)=>api.aprobarAfiliacionWhopReto(i,b,e,transport),code:(uid=userId,e=env)=>api.leerCodigoWhopVerificado(uid,e,transport),writes:()=>calls.filter(x=>x.method==='POST')}
}

test('exact verified OAuth subject exposes only its fresh Whop code, with no writes or arbitrary path',async()=>{
 const f=fixture();assert.equal(await f.code(),code);assert.equal(f.calls.length,1);assert.equal(f.writes().length,0)
 for(const opts of [{profile:{id:'user_wrong',username:code}},{profile:{id:userId,username:'bad code'}},{noMerchant:true},{wrongMerchant:true}]){const g=fixture(opts);assert.equal(await g.code(),null);assert.equal(g.writes().length,0)}
 for(const patch of [{VERCEL_ENV:'preview'},{SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY:'false'},{SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED:'false'},{SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'false'}]){const g=fixture();assert.equal(await g.code(userId,{...env,...patch}),null);assert.equal(g.calls.length,0)}
 const g=fixture();assert.equal(await g.code('../accounts/me'),null);assert.equal(g.calls.length,0)
})
test('production flags, UUID, OAuth subject and exact consented canonical reference are mandatory before provider reads',async()=>{
 for(const i of [{...input,ownerId:'not-an-id'},{...input,userId:'../accounts/me'},{...input,code:'some body'},{...input,reference:'other'},{...input,source:'unknown'},{...input,sourceProductId},{...linkInput,source:'verified_oauth'},{...linkInput,sourceProductId:undefined},{...linkInput,reference:'https://example.invalid/x?a='+code},{...linkInput,reference:linkInput.reference+'&other=1'}]){
  const f=fixture();assert.equal(await f.run(i),'blocked');assert.equal(f.calls.length,0)
 }
 for(const patch of [{VERCEL_ENV:'preview'},{WHOP_ENVIRONMENT:'sandbox'},{SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_ENABLED:'false'},{SOCIAS_WHOP_RETO_MERCHANT_APPROVAL_SCHEMA_READY:undefined},{SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'false'},{WHOP_API_KEY:'key\nunsafe'}]){
  const f=fixture();assert.equal(await f.run(input,{...env,...patch}),'blocked');assert.equal(f.calls.length,0)
 }
 for(const opts of [{wrongMerchant:true},{noMerchant:true},{profile:{id:'user_other',username:code}},{profile:{id:userId,username:'OTHER'}}]){
  const f=fixture(opts);assert.equal(await f.run(),'identity_unconfirmed');assert.equal(f.writes().length,0);assert.equal(f.checkpoints.length,0)
 }
})
test('create sends one documented exact body only after complete legacy/product reads, product ownership and fresh persisted consent check',async()=>{
 for(const i of [input,linkInput]){
  const f=fixture({rows:{affiliates_all:[otherLegacy],product_affiliates_all:[otherProduct]}})
  assert.equal(await f.run(i),'created');assert.equal(f.writes().length,1);assert.equal(f.checkpoints.length,1)
  const writeIndex=f.calls.indexOf(f.writes()[0]);assert.equal(f.checkpoints[0],writeIndex)
  const pre=f.calls.slice(0,writeIndex),tail=f.calls.slice(writeIndex+1)
  for(const type of ['affiliates','product_affiliates']){
   const rows=pre.filter(x=>x.u.pathname==='/api/v1/'+type)
   assert.ok(rows.some(x=>!x.u.searchParams.has('status')&&!x.u.searchParams.has('query')&&!x.u.searchParams.has('product_ids')))
   assert.ok(rows.some(x=>x.u.searchParams.get('query')===code))
   assert.ok(rows.some(x=>x.u.searchParams.get('status')==='active'))
   assert.ok(rows.some(x=>x.u.searchParams.get('status')==='archived'))
   assert.ok(!rows.some(x=>x.u.searchParams.get('status')==='deleted'))
  }
  if(i.source==='native_link'){assert.ok(pre.some(x=>x.u.pathname==='/api/v1/products/'+sourceProductId));assert.ok(pre.some(x=>x.u.searchParams.get('product_ids')===sourceProductId))}
  assert.equal(tail.length,1);assert.equal(tail[0].u.pathname,'/api/v1/affiliates/aff_synthetic')
 }
})
test('an existing exact legacy or product enrollment is returned read-only; unrelated source never creates a broad account record',async()=>{
 const codeOnly=fixture({readFailure:'product_affiliates_all',rows:{affiliates_all:[legacy()],affiliates_active:[legacy()]}});assert.equal(await codeOnly.run(),'already_active');assert.equal(codeOnly.writes().length,0);assert.equal(codeOnly.checkpoints.length,0);assert.ok(codeOnly.calls.some(x=>x.u.pathname==='/api/v1/affiliates/aff_synthetic'))
 const enrolled=fixture({readFailure:'product_affiliates_all',rows:{product_affiliates_source:[product()]}});assert.equal(await enrolled.run(linkInput),'already_active');assert.equal(enrolled.writes().length,0);assert.equal(enrolled.checkpoints.length,0)
 const archivedNative=fixture({rows:{affiliates_all:[legacy()],product_affiliates_source:[product({status:'archived'})]}});assert.equal(await archivedNative.run(linkInput),'blocked');assert.equal(archivedNative.writes().length,0)
 const other=fixture({rows:{product_affiliates_all:[product({product:{id:'prod_other'}})]}});assert.equal(await other.run(linkInput),'blocked');assert.equal(other.writes().length,0)
 const any=fixture({rows:{product_affiliates_all:[product({product:{id:'prod_other'}})]}});assert.equal(await any.run(),'already_active');assert.equal(any.writes().length,0);assert.ok(any.calls.some(x=>x.u.pathname==='/api/v1/products/prod_other'))
})
test('closed merchant program treats product-only approval as partial; explicit durable general approval is dispatched once with no rate or product override',async()=>{
 const rows={product_affiliates_query:[product()],product_affiliates_all:[product()],product_affiliates_active:[product()]}
 const f=fixture({rows,program:{application_required:true}});assert.equal(await f.run(),'created');assert.equal(f.writes().length,1);assert.equal(f.checkpoints.length,1)
 assert.deepEqual(JSON.parse(f.writes()[0].body),{account_id:seller,user_identifier:userId})
 const before=f.calls.slice(0,f.calls.indexOf(f.writes()[0]));assert.equal(before.filter(x=>x.u.pathname.endsWith('/affiliates')&&x.u.searchParams.get('status')==='archived').length,2,'account evidence is read again before general approval')
 for(const [opts,status] of [
  [{program:{}},'read_unavailable'],
  [{program:{application_required:true},allowWrite:false},'blocked'],
  [{program:{application_required:true},readFailure:'product_affiliates_all'},'read_unavailable'],
  [{program:{application_required:true},rows:{...rows,product_affiliates_archived:[product({id:'apaf_archived',product:{id:'prod_other'},status:'archived'})]}},'blocked'],
 ]){const g=fixture({rows,...opts});assert.equal(await g.run(),status);assert.equal(g.writes().length,0)}
 const denied=fixture({rows,program:{application_required:true},writeHTTP:422});assert.equal(await denied.run(),'write_denied');assert.equal(denied.writes().length,1,'provider rejection of overlap is never retried')
})
test('archive, deleted/null, wrong exact identity, duplicate and conflicting evidence veto creation',async()=>{
 for(const rows of [
  {affiliates_archived:[legacy({status:'archived'})]},{affiliates_all:[legacy({status:'deleted'})]},{affiliates_all:[legacy({status:null})]},
  {product_affiliates_archived:[product({status:'archived'})]},{product_affiliates_all:[product({status:null})]},{product_affiliates_all:[product({status:'deleted'})]},
  {affiliates_all:[legacy({user:{id:'user_wrong',username:code}})]},{product_affiliates_all:[product({user:{id:userId,username:'changed'}})]},
  {affiliates_all:[legacy({user:{id:'user_wrong',username:code.toUpperCase()}})]},{affiliates_all:[legacy(),legacy({id:'aff_duplicate'})]},
  {product_affiliates_all:[product(),product({id:'apaf_duplicate'})]},
 ]){const f=fixture({rows});assert.equal(await f.run(),'blocked');assert.equal(f.writes().length,0);assert.equal(f.checkpoints.length,0)}
})
test('complete bounded reads fail closed for malformed rows, duplicate pages, status/account mismatch, external product, and stale reads',async()=>{
 for(const opts of [{readFailure:'product_affiliates_all'},{readFailure:'affiliates_archived'},{rows:{affiliates_all:[legacy({company:{id:'biz_other'}})]}},
  {rows:{affiliates_all:[legacy(),legacy()]}},{rows:{product_affiliates_active:[product({status:'archived'})]}},
  {pages:{product_affiliates_all:[paged([otherProduct],{has_next_page:true,end_cursor:'same'}),paged([otherProduct],{has_next_page:true,end_cursor:'same'})]}},
  {pages:{product_affiliates_all:[{...paged([otherProduct]),total_count:2}]}},
  {rows:{affiliates_all:[legacy()]},readback:legacy({status:'archived'})}]){
  const f=fixture(opts);assert.equal(await f.run(),'read_unavailable');assert.equal(f.writes().length,0)
 }
 const f=fixture({foreignProduct:true});assert.equal(await f.run(linkInput),'read_unavailable');assert.equal(f.writes().length,0)
})
test('mandatory final consent/claim callback blocks all provider writes when lost, opaque, or throwing',async()=>{
 for(const opts of [{allowWrite:false},{throwCheck:true},{allowWrite:'yes'}]){const f=fixture(opts);assert.equal(await f.run(),'blocked');assert.equal(f.checkpoints.length,1);assert.equal(f.writes().length,0)}
 const f=fixture();assert.equal(await f.run(input,env,null),'blocked');assert.equal(f.calls.length,0)
})
test('no provider failures or ambiguous writes retry; success requires exact official readback and returns no PII',async()=>{
 for(const [opts,outcome] of [[{writeHTTP:403},'write_denied'],[{writeHTTP:429},'write_unconfirmed'],[{writeHTTP:503},'write_unconfirmed'],[{throwWrite:true},'write_unconfirmed'],[{created:legacy({status:'archived'})},'write_unconfirmed'],[{readback:legacy({status:'deleted'})},'write_unconfirmed'],[{readback:legacy({id:'aff_different'})},'write_unconfirmed'],[{readback:legacy({user:{id:'user_other',username:code}})},'write_unconfirmed']]){
  const f=fixture(opts);assert.equal(await f.run(),outcome);assert.equal(f.writes().length,1);assert.equal(f.checkpoints.length,1)
 }
})
