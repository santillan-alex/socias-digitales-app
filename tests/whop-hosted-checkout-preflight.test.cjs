const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_fixture',productId='prod_CJ3s5vm0KsCRr',variantId='plan_psM8j7IyE5QqG',productUrl='https://whop.com/mujerblack/cartera-michael-kors-jet-set-negra',tuple={sellerId:seller,productId,variantId,productUrl,priceARS:'318000'}
const env={VERCEL_ENV:'production',WHOP_API_KEY:'fixture',SOCIAS_WHOP_HOSTED_CHECKOUT_PREFLIGHT_ENABLED:'true',SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL:'https://app.sociasdigitales.com/catalogo/whop/referidos?a=fixture'}
const req=new Request('https://example.invalid/api/admin/whop/hosted-checkout-preflight',{method:'POST',headers:{origin:'https://example.invalid'}})
function setup({admin=true,stale=false,identity=true,buyable=true,mirror=tuple,http=false,badVariant=false,duplicate=false,failure=null}={}){
 let calls=[],auth=0
 const mod=load('src/lib/whop-hosted-checkout-preflight-server.ts',{'server-only':{},'./whop-affiliate-pilot-diagnostic-server':{codigoDiagnosticoPiloto:()=> 'fixture',autorizarDiagnosticoPiloto:async()=>{auth++;return admin&&!(stale&&auth===2)?{status:200,actor:'fixture'}:{status:403}}},'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:identity?'verificado':'error',cuenta:{id:seller}}),leerAcotado:r=>r.json()},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./supabase/admin':{createAdminClient:()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:mirror,error:null})})})})})},'./whop-public-catalog':{WHOP_MIRROR_KEY:'mujerblack'},'./whop-single-checkout':{checkoutTuple:x=>x,isCurrentBuyable:(t,p,v)=>{assert.deepEqual(t,tuple);return buyable&&p.id===productId&&v.id===variantId}}})
 const transport=async(u,r)=>{assert.equal(r.method,'GET');assert.equal(r.redirect,'error');assert.equal(r.headers['Api-Version-Date'],'2026-12-01');calls.push(u);if(failure==='timeout')throw new DOMException('mock','TimeoutError');if(failure==='network')throw new TypeError('mock network');const nested={id:badVariant?'plan_other':variantId,stock:1};return new Response(JSON.stringify({id:productId,variants:duplicate?[nested,nested]:[nested]}),{status:http?403:200})}
 return {mod,transport,calls}
}
test('read-only exact product preflight distinguishes current mirror, drift and provider failure',async()=>{
 for(const [opts,expected] of [[{},'preflight_ok'],[{mirror:{...tuple,priceARS:'504000'}},'catalogo_desactualizado'],[{buyable:false},'producto_no_elegible'],[{http:true},'http'],[{badVariant:true},'producto_no_elegible'],[{duplicate:true},'producto_no_elegible'],[{failure:'timeout'},'provider_timeout'],[{failure:'network'},'provider_transport']]){
  const x=setup(opts),r=await x.mod.verificarPreflightHosted(req,env,x.transport);assert.equal(r.body.estado,expected);assert.deepEqual(x.calls.sort(),['https://api.whop.com/api/v1/products/'+productId]);assert.equal(r.body.url,undefined);assert.equal(r.body.affiliateId,undefined);assert.equal(r.body.userId,undefined)
 }
})
test('gate, active admin and exact observed external asset required before reads',async()=>{
 for(const [opts,e] of [[{admin:false},env],[{}, {...env,VERCEL_ENV:'preview'}],[{}, {...env,SOCIAS_WHOP_HOSTED_CHECKOUT_PREFLIGHT_ENABLED:'false'}],[{}, {...env,SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL:'https://example.invalid'}],[{identity:false},env]]){
  const x=setup(opts);assert.notEqual((await x.mod.verificarPreflightHosted(req,e,x.transport)).body.estado,'preflight_ok');assert.equal(x.calls.length,0)
 }
 const x=setup({stale:true});assert.equal((await x.mod.verificarPreflightHosted(req,env,x.transport)).status,403)
 assert.doesNotMatch(read('src/lib/whop-hosted-checkout-preflight-server.ts'),/\.insert\(|\.update\(|\.rpc\(|checkout_configurations|method:'POST'/)
})
test('explicit same-origin bodyless POST only',async()=>{
 let calls=0;const route=load('src/app/api/admin/whop/hosted-checkout-preflight/route.ts',{'@/lib/whop-connection-server':{whopJson:(b,s)=>Response.json(b,{status:s})},'@/lib/whop-hosted-checkout-preflight-server':{verificarPreflightHosted:async()=>{calls++;return {status:200,body:{estado:'preflight_ok'}}}}})
 assert.equal(route.GET,undefined);assert.equal((await route.POST(req)).status,200)
 for(const r of [new Request(req.url+'?product=other',{method:'POST',headers:{origin:'https://example.invalid'}}),new Request(req.url,{method:'POST',headers:{origin:'https://other.invalid'}}),new Request(req.url,{method:'POST',headers:{origin:'https://example.invalid'},body:'x'})])assert.equal((await route.POST(r)).status,403)
 assert.equal(calls,1)
})

test('client explicitly distinguishes denied, provider transport, non-JSON, invalid JSON, timeout and network',async()=>{
 const c=load('src/lib/whop-hosted-checkout-preflight-client.ts',{})
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
 for(const [f,state] of [[async()=>json({estado:'provider_transport',fase:'product'}),'provider_transport'],[async()=>json({estado:'provider_timeout',fase:'product'}),'provider_timeout'],[async()=>json({estado:'denegado'},403),'denegado'],[async()=>new Response('<html>',{status:504,headers:{'Content-Type':'text/html'}}),'client_non_json'],[async()=>new Response('bad',{headers:{'Content-Type':'application/json'}}),'client_parse'],[async()=>{throw new DOMException('mock','TimeoutError')},'client_timeout'],[async()=>{throw new TypeError('mock')},'client_transport']]){
  const result=await c.solicitarPreflightHosted(f);assert.equal(result.estado,state)
 }
 const result=await c.solicitarPreflightHosted(async(u,o)=>{assert.equal(u,'/api/admin/whop/hosted-checkout-preflight');assert.equal(o.method,'POST');assert.ok(o.signal);return json({estado:'preflight_ok',fase:'complete',precioARS:318000,stock:1,raw:'private',userId:'user_fixture'})})
 assert.deepEqual(result,{estado:'preflight_ok',fase:'complete',precioARS:318000,stock:1})
 assert.match(read('src/lib/whop-hosted-checkout-preflight-client.ts'),/AbortSignal\.timeout\(40000\)/)
})
test('actual unchanged buyability rule rejects nested variants missing stock, merchant, rate, price or visibility',()=>{
 const real=load('src/lib/whop-single-checkout.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{mirrorSnapshot:()=>null,mirrorId:()=>false}})
 const p={id:productId,account:{id:seller},visibility:'visible',global_affiliate_status:'enabled',global_affiliate_percentage:30,route:'cartera-michael-kors-jet-set-negra',default_variant:{id:variantId}}
 const v={id:variantId,account:{id:seller},product:{id:productId},visibility:'visible',release_method:'buy_now',billing_type:'one_time',currency:'ars',initial_price:318000,unlimited_stock:false,stock:1}
 assert.equal(real.isCurrentBuyable(tuple,p,v),true)
 for(const invalid of [{...v,stock:0},{...v,account:{id:'biz_other'}},{...v,initial_price:504000},{...v,visibility:'hidden'},{...v,unlimited_stock:true}])assert.equal(real.isCurrentBuyable(tuple,p,invalid),false)
 assert.equal(real.isCurrentBuyable(tuple,{...p,global_affiliate_percentage:0},v),false)
})
