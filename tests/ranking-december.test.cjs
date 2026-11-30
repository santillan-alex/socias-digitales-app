const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},extra={}){
 const m={exports:{}},code=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','module','exports',...Object.keys(extra),code)(name=>deps[name]??require(name),m,m.exports,...Object.values(extra));return m.exports
}
const rules=load('src/lib/ranking-december.ts',{'./results':load('src/lib/results.ts'),'./ranking-pilot':load('src/lib/ranking-pilot.ts')})
const own='9c092d49-93c9-444e-8ca8-19c068ad3839', proof='fdc8aeca-a694-4f8a-ba1a-5bddbb883b8c', other='fbbad254-0ca6-463a-96a8-0ca5703f8e63'
const fixture={id:proof,alumna_id:own,mes:'Diciembre 2026',estado:'aprobado',monto:125.5,archivo_url:`${own}/${proof}/${'a'.repeat(64)}.jpg`,created_at:'2026-12-01T03:00:00.000Z'}
test('exact Argentina period and gate off by default',()=>{
 assert.equal(rules.rankingSalesEnabled(undefined),false);assert.equal(rules.rankingSalesEnabled('TRUE'),false);assert.equal(rules.rankingSalesEnabled('true'),true)
 assert.equal(rules.rankingSalesOpen(Date.parse('2026-12-01T02:59:59Z')),false)
 assert.equal(rules.rankingSalesOpen(Date.parse('2026-12-01T03:00:00Z')),true)
 assert.equal(rules.rankingSalesOpen(Date.parse('2027-01-01T03:00:00Z')),false)
})
test('only newly approved exact private individual December receipts are eligible; no older aggregation or paths exposed',()=>{
 assert.deepEqual(rules.validCandidate(fixture,own),{id:proof,net_minor:12550,created_at:fixture.created_at})
 for(const diff of [{alumna_id:other},{mes:'Noviembre 2026'},{estado:'pendiente'},{monto:1.234},{monto:0},{monto:NaN},{created_at:'2026-11-30T03:00:00Z'},{created_at:'2027-01-01T03:01:00Z'},{archivo_url:'resultado-'+own+'-123.jpg'},{archivo_url:`${own}/${other}/${'a'.repeat(64)}.jpg`},{archivo_url:`${other}/${proof}/${'a'.repeat(64)}.jpg`}]){
  assert.equal(rules.validCandidate({...fixture,...diff},own),null)
 }
})
test('only Flor defines exact immutable rate and reviews; student submits explicit own receipt request; identity/amount never accepted',()=>{
 assert.deepEqual(rules.readRankingCommand({action:'configure',rate:100,confirmed:true},true),{action:'configure',rate:100})
 for(const x of [0,10001,1.5,'100']) assert.equal(rules.readRankingCommand({action:'configure',rate:x,confirmed:true},true),null)
 assert.equal(rules.readRankingCommand({action:'configure',rate:100,confirmed:true},false),null)
 assert.deepEqual(rules.readRankingCommand({action:'submit',id:proof,confirmed:true},false),{action:'submit',id:proof})
 assert.equal(rules.readRankingCommand({action:'submit',id:proof,confirmed:true},true),null)
 for(const action of ['approved','rejected','reversed']){
  assert.deepEqual(rules.readRankingCommand({action,id:proof,confirmed:true},true),{action,id:proof})
  assert.equal(rules.readRankingCommand({action,id:proof,confirmed:true},false),null)
 }
 assert.equal(rules.readRankingCommand({action:'submit',id:proof,confirmed:true,actor:other},false),null)
 assert.equal(rules.readRankingCommand({action:'approved',id:proof,confirmed:false},true),null)
})
test('ranking uses complete aggregate text integers and ties, does not include zero or invalid totals',()=>{
 const third='ad34afda-fc16-4851-9810-bf53cd244e8e',zero='5de4ffb2-adb5-4895-8443-d52822339dac'
 const rows=[{owner_id:own,points:'9999999999999999999999'},{owner_id:other,points:'9999999999999999999999'},{owner_id:third,points:'99'},{owner_id:zero,points:'0'}]
 assert.deepEqual(rules.rankingOrder(rows).map(r=>r.position),[1,1,3])
 assert.equal(rules.rankingOrder([...rows,rows[0]]),null);assert.equal(rules.rankingOrder([{owner_id:own,points:'-1'}]),null)
})
function api({enabled=true,user={id:own},permission={permitido:true,admin:false,error:false},profile={estado:'activa'},response='pending'}={}){
 const calls=[], db={rpc:async(name,args)=>{calls.push([name,args]);return{data:response,error:null}}}
 const module=load('src/app/api/ranking-diciembre/route.ts',{
 'next/server':{NextResponse:{json:(body,opts)=>({body,status:opts.status,headers:opts.headers})}},
 '@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:profile})})})})})},
 '@/lib/supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>true},
 '@/lib/results-server':{permisoResultados:async()=>permission},'@/lib/test-accounts':{esCuentaPrueba:()=>false},'@/lib/ranking-december':rules
 },{process:{env:{SOCIAS_RANKING_SALES_ENABLED:enabled?'true':''}}});return{...module,calls}
}
const req=(body,origin='https://app.example.invalid')=>new Request('https://app.example.invalid/api/ranking-diciembre',{method:'POST',body:JSON.stringify(body),headers:{origin}})
test('server refuses unavailable, unidentified, unpermitted and unauthorized requests without writes',async()=>{
 for(const [fixture,status] of [[{enabled:false},404],[{user:null},401],[{permission:{permitido:false}},403],[{permission:{error:true}},503]]){
  const a=api(fixture);const r=await a.POST(req({action:'submit',id:proof,confirmed:true}));assert.equal(r.status,status);assert.equal(a.calls.length,0)
 }
 const a=api();assert.equal((await a.POST(req({action:'submit',id:proof,confirmed:true},'https://other.invalid'))).status,403)
 assert.equal((await a.POST(req({action:'approved',id:proof,confirmed:true}))).status,400);assert.equal(a.calls.length,0)
})
test('server dispatches only explicit session identity to single RPC; returns authoritative state and treats conflicts as non-success',async()=>{
 const a=api();const r=await a.POST(req({action:'submit',id:proof,confirmed:true}));assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,state:'pending'});assert.deepEqual(a.calls,[['ranking_december_submit',{p_actor:own,p_result:proof}]])
 const admin=api({permission:{permitido:true,admin:true,error:false},response:'approved'});assert.equal((await admin.POST(req({action:'approved',id:proof,confirmed:true}))).status,200);assert.deepEqual(admin.calls,[['ranking_december_review',{p_actor:own,p_result:proof,p_action:'approved'}]])
 const conflict=api({response:'duplicate'});assert.equal((await conflict.POST(req({action:'submit',id:proof,confirmed:true}))).status,409)
})
test('proposed SQL separates RLS and service-only writes, fixes review ledger uniqueness without altering legacy result schema',()=>{
 const sql=read('supabase/ranking-december-proposed.sql')
 assert.equal((sql.match(/enable row level security/g)||[]).length,3)
 assert.equal((sql.match(/security invoker/g)||[]).length,4)
 assert.match(sql,/receipt_digest text not null unique/);assert.match(sql,/primary key\(sale_id,action\)/);assert.match(sql,/select -delta_hundredths/);assert.match(sql,/for update/g)
 assert.match(sql,/revoke all on public.ranking_december_policy,public.ranking_december_sales,public.ranking_december_ledger from public,anon,authenticated,service_role;/)
 assert.doesNotMatch(sql,/alter table public.resultados|update public.resultados|delete from public.resultados/i)
})

test('revoke inherited default ACL service role before granting precisely bounded table access',()=>{
 const sql=read('supabase/ranking-december-proposed.sql')
 const start=sql.indexOf('revoke all on public.ranking_december_policy,public.ranking_december_sales,public.ranking_december_ledger from public,anon,authenticated,service_role;')
 assert.ok(start>=0)
 const tableGrants=[...sql.matchAll(/^grant (.+?) on public\.(ranking_december_(?:policy|sales|ledger)) to service_role;$/gm)]
 assert.deepEqual(tableGrants.map(m=>[m[1],m[2]]),[['select,insert','ranking_december_policy'],['select,insert,update(state)','ranking_december_sales'],['select,insert','ranking_december_ledger']])
 assert.ok(tableGrants.every(m=>m.index>start))
})
