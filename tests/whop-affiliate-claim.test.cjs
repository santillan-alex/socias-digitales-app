/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const load=(file,deps={},globals={})=>{const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports,...Object.values(globals));return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',owner='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002'
const rules=load('src/lib/whop-affiliate-claim.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller}})
const url='https://whop.com/mujerblack/cartera-fixture?a=fixture',input={kind:'submit',url,consentVersion:1,expected:null}
test('known copied-link shape only, as evidence; rejects unexpected query, other seller and domain',()=>{
 assert.deepEqual(rules.parseClaimLink(url),{code:'fixture',productSlug:'cartera-fixture'})
 for(const x of ['https://whop.com.evil.invalid/mujerblack/cartera?a=fixture','https://whop.com/another/cartera?a=fixture','https://whop.com/mujerblack/cartera?a=fixture&a=other','https://whop.com/mujerblack/cartera?a=fixture#fragment','https://whop.com/mujerblack/cartera?a=fi%78ture','https://whop.com/mujerblack/cartera?a=fixture&next=https://evil.invalid','https://whop.com/mujerblack/cartera?a=fixture%0A','https://evil.invalid'])assert.equal(rules.parseClaimLink(x),null)
 assert.equal(rules.parseClaimInput({...input,owner_id:admin}),null)
 assert.equal(rules.parseClaimInput({...input,consentVersion:2}),null)
 assert.equal(rules.parseClaimReview({decision:'verified',expected:1}),null)
 assert.equal(rules.claimCanPublishCheckout(null),false)
})
function setup(opts={}){
 let row=opts.row??null,calls=[]
 const user=opts.user??{id:owner,email:'fixture@example.invalid',email_confirmed_at:'x'}
 const profiles={id:user.id,rol:opts.admin?'admin':'alumna',estado:opts.paused?'pausada':'activa',tipo_usuario:opts.eligible===false?'gratuito':'socia'}
 function query(table,service){
  let filters={},change=null,created=false
  const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},limit(){return q},insert(x){created=true;change=x;return q},update(x){change=x;return q},
   async maybeSingle(){if(table==='perfiles')return {data:profiles,error:null};if(table==='bienvenida_perfiles')return {data:opts.noSurvey?null:{usuaria_id:user.id,completado_at:'2026-12-01T10:00:00Z'},error:null};if(table==='accesos_afiliadas'||table==='reto_diciembre_membresias')return {data:null,error:null};if(table==='whop_affiliate_claims'){calls.push(['read',filters]);return {data:row&&row.owner_id===filters.owner_id?row:null,error:null}}throw Error(table)},
   then(resolve){if(change){calls.push(['write',change,filters]);if(!opts.conflict&&(created&&!row||row&&filters.owner_id===row.owner_id&&filters.revision===row.revision&&(!filters.state||filters.state===row.state)))row={...row,...change};return resolve({error:null})}return resolve({data:row&&row.state==='pendiente'?[row]:[],error:null})}}
  return q
 }
 const db={auth:{getUser:async()=>({data:{user},error:null})},from:t=>query(t,false)},service={from:t=>query(t,true)}
 const api=load('src/lib/whop-affiliate-claim-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>service},'./catalogo-personal':{elegibleCatalogoPersonal:p=>p.estado==='activa'&&p.tipo_usuario==='socia'},'./test-accounts':{esCuentaPrueba:()=>false},'./reto-catalogo':{idReto:x=>[owner,admin].includes(x)},'./whop-affiliate-claim':rules,'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller}},{process:{env:{SOCIAS_WHOP_CLAIMS_SCHEMA_READY:opts.schema===false?'false':'true',SOCIAS_WHOP_CLAIMS_ENABLED:opts.enabled===false?'false':'true'}}})
 return {api,calls,get row(){return row}}
}
test('student self-submission only after consent and eligibility; no provider call or verified state',async()=>{
 const s=setup();assert.equal((await s.api.saveMyAffiliateClaim(input)).status,200);assert.equal(s.row.owner_id,owner);assert.equal(s.row.state,'pendiente')
 for(const options of [{schema:false},{enabled:false},{eligible:false},{paused:true},{noSurvey:true},{admin:true},{user:{id:owner,is_anonymous:true}}]){
  const r=setup(options);assert.notEqual((await r.api.saveMyAffiliateClaim(input)).status,200);assert.equal(r.calls.filter(x=>x[0]==='write').length,0)
 }
 assert.equal(rules.claimCanPublishCheckout((await s.api.readMyAffiliateClaim()).claim),false)
 assert.equal((await s.api.saveMyAffiliateClaim(input)).status,409)
 const withdrawn=await s.api.saveMyAffiliateClaim({kind:'withdraw',expected:1});assert.deepEqual(withdrawn.claim,{code:null,productSlug:null,revision:2,state:'retirada'});assert.equal(s.row.claimed_code,null);assert.equal(s.row.claimed_product_slug,null)
 assert.equal(rules.claimDto({...s.row,claimed_code:'unexpected'},owner),null)
 assert.equal((await s.api.saveMyAffiliateClaim({...input,expected:2})).claim.state,'pendiente')
})
test('admin review bounded to exact pending revision; no client-claimed verified state',async()=>{
 const s=setup();await s.api.saveMyAffiliateClaim(input)
 const r=setup({row:s.row,admin:true,user:{id:admin,email:'fixture-admin@example.invalid',email_confirmed_at:'x'}})
 assert.equal((await r.api.readAffiliateClaimsAdmin()).claims.length,1)
 assert.equal((await r.api.reviewAffiliateClaim(owner,{expected:2,decision:'revisada'})).status,409)
 assert.equal((await r.api.reviewAffiliateClaim(owner,{expected:1,decision:'revisada'})).status,200)
 assert.equal(rules.claimCanPublishCheckout((await r.api.reviewAffiliateClaim(owner,{expected:2,decision:'revisada'})).claim??null),false)
 assert.equal((await s.api.reviewAffiliateClaim(owner,{expected:1,decision:'revisada'})).status,403)
})
test('draft RLS and API guard code; no credentials, provider activation or checkout writes',()=>{
 const sql=read('supabase/whop-affiliate-claims-proposed.sql'),provider=read('src/lib/catalogo-personal-provider-server.ts')
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on table .* from public,anon,authenticated,service_role/);assert.match(sql,/grant select,insert,update .* to service_role/);assert.doesNotMatch(sql,/security definer/i)
 assert.match(provider,/proveedorCatalogoPersonalDisponible\(\):boolean\{return false\}/)
 for(const p of ['src/app/api/whop-affiliate-claim/route.ts','src/app/api/admin/whop-affiliate-claims/[id]/route.ts']){const route=read(p);assert.match(route,/request.headers.get\('origin'\)!==url.origin/);assert.match(route,/leerImagenAcotada\(request,1024\)/)}
})
