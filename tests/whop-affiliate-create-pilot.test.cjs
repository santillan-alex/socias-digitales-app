/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',ownerId='7113b596-5e18-4a72-822e-21b85d8c611c',code='surecombine9b',userId='user_fixture'
const input={ownerId,userId,code}
const env={VERCEL_ENV:'production',SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',WHOP_API_KEY:'synthetic_key'}
const row=(patch={})=>({id:'aff_fixture',company:{id:seller},status:'active',user:{id:userId,username:code},...patch})
const unrelated=row({id:'aff_other',user:{id:'user_other',username:'other-name'}})
const result=(data=[],page_info={has_next_page:false})=>({data,page_info})
function fixture(opts={}){
 const calls=[],api=load('src/lib/whop-affiliate-create-pilot-server.ts',{'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:opts.identityDenied?'sin_permiso':'verificado',cuenta:{id:opts.otherMerchant?'biz_other':seller}}),leerAcotado:r=>r.json()}})
 const transport=async(raw,request)=>{
  const url=new URL(raw);calls.push({url,method:request.method,body:request.body});assert.equal(url.origin,'https://api.whop.com');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');assert.equal(request.headers.Authorization,'Bearer synthetic_key');assert.equal(request.headers['Api-Version-Date'],'2026-12-01')
  if(url.pathname==='/api/v1/users/'+userId){assert.equal(request.method,'GET');assert.equal(url.searchParams.get('include_balance'),'false');return Response.json(opts.profile??{id:userId,username:code})}
  if(url.pathname==='/api/v1/affiliates'&&request.method==='GET'){
   assert.equal(url.searchParams.get('account_id'),seller);assert.equal(url.searchParams.get('first'),'50')
   const scope=url.searchParams.get('status')??(url.searchParams.has('query')?'query':'all'),after=url.searchParams.get('after')
   if(scope==='query')assert.equal(url.searchParams.get('query'),code)
   if(opts.readFailure===scope)return Response.json({message:'opaque secret error'},{status:503})
   const pages=opts.pages?.[scope],data=opts.rows?.[scope]??[]
   return Response.json(pages?(after?pages[1]:pages[0]):result(data))
  }
  if(url.pathname==='/api/v1/affiliates'&&request.method==='POST'){
   assert.deepEqual(JSON.parse(request.body),{account_id:seller,user_identifier:userId});assert.equal(request.headers['Content-Type'],'application/json')
   if(opts.transportAmbiguous)throw Error('opaque provider secret')
   if(opts.writeHTTP)return Response.json({message:'opaque provider secret'},{status:opts.writeHTTP})
   return Response.json(opts.created??row())
  }
  if(url.pathname==='/api/v1/affiliates/aff_fixture'&&request.method==='GET')return Response.json(opts.confirmed??row())
  throw Error('unexpected mock endpoint: '+url.pathname)
 }
 return {calls,run:(i=input,e=env)=>api.crearAfiliacionWhopPiloto(i,e,transport),writes:()=>calls.filter(c=>c.method==='POST')}
}
test('the exact test permit, environment, merchant and OAuth subject/profile are required before any write',async()=>{
 for(const i of [{...input,ownerId:'foreign'},{...input,code:'different'},{...input,userId:'somebody@example.invalid'},{...input,userId:'../accounts/me'}]){
  const f=fixture();assert.equal(await f.run(i),'blocked');assert.equal(f.calls.length,0)
 }
 for(const patch of [{SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED:'false'},{SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'false'},{VERCEL_ENV:'preview'},{WHOP_ENVIRONMENT:'sandbox'},{WHOP_API_KEY:'\nsecret'}]){
  const f=fixture();assert.equal(await f.run(input,{...env,...patch}),'blocked');assert.equal(f.calls.length,0)
 }
 for(const opts of [{identityDenied:true},{otherMerchant:true},{profile:{id:'user_other',username:code}},{profile:{id:userId,username:'different'}}]){
  const f=fixture(opts);assert.equal(await f.run(),'identity_unconfirmed');assert.equal(f.writes().length,0)
 }
})
test('create only the explicitly approved record, after complete all-status reads, then exact provider readback',async()=>{
 const f=fixture({rows:{all:[unrelated],active:[unrelated]}})
 assert.equal(await f.run(),'created')
 const writes=f.writes();assert.equal(writes.length,1);assert.deepEqual(JSON.parse(writes[0].body),{account_id:seller,user_identifier:userId})
 const writeIndex=f.calls.indexOf(writes[0]),pre=f.calls.slice(0,writeIndex),tail=f.calls.slice(writeIndex+1)
 assert.ok(pre.some(c=>c.url.pathname==='/api/v1/affiliates'&&!c.url.searchParams.has('query')&&!c.url.searchParams.has('status')))
 assert.ok(pre.some(c=>c.url.searchParams.get('query')===code&&!c.url.searchParams.has('status')))
 for(const status of ['archived','active'])assert.ok(pre.some(c=>c.url.searchParams.get('status')===status&&!c.url.searchParams.has('query')))
 assert.equal(tail.length,1);assert.equal(tail[0].url.pathname,'/api/v1/affiliates/aff_fixture');assert.equal(tail[0].method,'GET')
})
test('already-active exact account is read-only even when omitted in the username index',async()=>{
 const f=fixture({rows:{all:[row()],active:[row()]}})
 assert.equal(await f.run(),'already_active');assert.equal(f.writes().length,0)
})
test('archived, deleted, duplicate, mismatched identity and contradictory evidence prevent creation/reactivation',async()=>{
 for(const rows of [
  {archived:[row({status:'archived'})]},
  {query:[row({status:'archived'})]},
  {all:[row({status:'deleted'})]},
  {all:[row({status:null})]},
  {all:[row({user:{id:'user_wrong',username:code}})]},
  {all:[row({user:{id:userId,username:'other'}})]},
  {all:[row(),row({id:'aff_duplicate'})]},
  {all:[row()],archived:[row({status:'archived'})]},
 ]){const f=fixture({rows});assert.equal(await f.run(),'blocked',JSON.stringify(rows));assert.equal(f.writes().length,0)}
})
test('incomplete, malformed, duplicate records/cursors and read errors always fail closed',async()=>{
 for(const opts of [{readFailure:'archived'},{rows:{all:[row(),row()]}},{rows:{all:[row({company:{id:'biz_foreign'}})]}},{rows:{archived:[row()]}},{pages:{all:[result([unrelated],{has_next_page:true,end_cursor:'same'}),result([unrelated],{has_next_page:true,end_cursor:'same'})]}}]){
  const f=fixture(opts);assert.equal(await f.run(),'read_unavailable');assert.equal(f.writes().length,0)
 }
})
test('a failed, ambiguous or malformed write never retries or represents success; provider payload stays private',async()=>{
 for(const [opts,expected] of [[{writeHTTP:403},'write_denied'],[{writeHTTP:429},'write_unconfirmed'],[{writeHTTP:503},'write_unconfirmed'],[{transportAmbiguous:true},'write_unconfirmed'],[{created:row({status:'archived'})},'write_unconfirmed'],[{created:row({user:{id:'user_other',username:code}})},'write_unconfirmed'],[{confirmed:row({id:'aff_other'})},'write_unconfirmed'],[{confirmed:row({status:'archived'})},'write_unconfirmed']]){
  const f=fixture(opts);assert.equal(await f.run(),expected);assert.equal(f.writes().length,1)
 }
})
