const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(file,deps={}){const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),id=account.WHOP_EXPECTED_BUSINESS
const domain=load('src/lib/whop-catalog-probe.ts',{'./whop-connection':account}),key='fixture-catalog-secret'
const product={id:'prod_publicfixture',route:'mochila-minnie-disney',title:'mochila minnie disney',visibility:'visible',account:{id},default_variant:{id:'plan_fixture',visibility:'visible',billing_type:'one_time',initial_price:{amount:'20000.00',currency:'ars'}},metadata:{secret:key}}
const data=(products=[product],next=false)=>({data:products,page_info:{has_next_page:next}})
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}})
const conn=load('src/lib/whop-connection-server.ts',{'server-only':{},'./admin-auth':{},'./whop-connection':account})
const server=load('src/lib/whop-catalog-probe-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':conn,'./whop-catalog-probe':domain})
test('exact visible MujerBlack mochila only, buyable one-time visible default variant and decimal price; secret never projected',()=>{
 const x=domain.proyectarProductoPiloto(data(),key);assert.deepEqual(x,{estado:'verificado',producto:{id:'prod_publicfixture',varianteId:'plan_fixture',precio:{importe:'20000.00',moneda:'ARS'}}})
 assert.doesNotMatch(JSON.stringify(x),/fixture-catalog-secret|metadata/);assert.equal(id,'biz_wCQ2aqZn3wJXuV')
})
test('never accepts another seller, nonpublic route, similar title, ambiguity or another page',()=>{
 assert.equal(domain.proyectarProductoPiloto(data([{...product,account:{id:'biz_dALdWSBWEzTlds'}}])).estado,'cuenta_no_verificada')
 for(const p of [{...product,title:'otra mochila'},{...product,route:'otro'},{...product,visibility:'hidden'}])assert.equal(domain.proyectarProductoPiloto(data([p])).estado,'sin_resultado')
 assert.equal(domain.proyectarProductoPiloto(data([product,product])).estado,'resultado_ambiguo');assert.equal(domain.proyectarProductoPiloto(data([product],true)).estado,'resultado_ambiguo')
})
test('hidden/no default or recurring variant and malformed price never claim verified price',()=>{
 for(const v of [null,{...product.default_variant,visibility:'hidden'},{...product.default_variant,billing_type:'renewal'},{...product.default_variant,initial_price:{amount:'-1',currency:'ars'}},{...product.default_variant,initial_price:{amount:'NaN',currency:'ars'}}]){
  const r=domain.proyectarProductoPiloto(data([{...product,default_variant:v}]));assert.equal(r.estado,'sin_variante_publica');assert.equal(r.producto.precio,null);assert.equal(r.producto.varianteId,null)
 }
 assert.equal(domain.proyectarProductoPiloto({data:[product]}).estado,'error')
})
test('fixed read-only provider GETs in production; identity first, narrow URL, no privilege or arbitrary query',async()=>{
 const calls=[],out=await server.comprobarProductoPilotoWhop({VERCEL_ENV:'production',WHOP_API_KEY:key},async(url,options)=>{calls.push([url,options]);return calls.length===1?json({id,title:'MujerBlack',route:'mujerblack',status:'active'}):json(data())})
 assert.equal(out.estado,'verificado');assert.ok(domain.esResultadoWhopProducto(out));assert.equal(calls.length,2);assert.equal(calls[0][0],'https://api.whop.com/api/v1/accounts/me')
 const u=new URL(calls[1][0]);assert.equal(u.origin,'https://api.whop.com');assert.equal(u.pathname,'/api/v1/products');assert.deepEqual(Object.fromEntries(u.searchParams),{account_id:id,query:'mochila minnie disney',visibilities:'visible',first:'10'})
 assert.equal(calls[1][1].method,'GET');assert.equal(calls[1][1].redirect,'error');assert.equal(calls[1][1].headers['Api-Version-Date'],'2026-11-30')
 assert.doesNotMatch(JSON.stringify(out),/fixture-catalog-secret|metadata/)
})
test('identity mismatch or permissions denial stops before product lookup and preview never calls provider',async()=>{
 for(const [identity,status] of [[{id:'biz_dALdWSBWEzTlds',status:'active'},200],[{error:key},403],[{id,status:'inactive'},200]]){
  let n=0;const out=await server.comprobarProductoPilotoWhop({VERCEL_ENV:'production',WHOP_API_KEY:key},async()=>{n++;return json(identity,status)});assert.equal(n,1);assert.notEqual(out.estado,'verificado');assert.equal(out.producto,null)
 }
 let n=0;assert.equal((await server.comprobarProductoPilotoWhop({VERCEL_ENV:'preview',WHOP_API_KEY:key},async()=>{n++;return json(data())})).estado,'cuenta_no_verificada');assert.equal(n,0)
})
test('product provider denial no retries or returned provider body',async()=>{
 let n=0;const out=await server.comprobarProductoPilotoWhop({VERCEL_ENV:'production',WHOP_API_KEY:key},async()=>++n===1?json({id,status:'active'}):json({error:key},403))
 assert.equal(n,2);assert.equal(out.estado,'sin_permiso');assert.equal(out.producto,null);assert.ok(!JSON.stringify(out).includes(key))
})
test('bodyless same-origin admin POST only before any provider action',async()=>{
 let calls=0;let auth=403
 const endpoint=load('src/app/api/admin/afiliadas/productos/whop/pilot/route.ts',{'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status:auth}),whopJson:conn.whopJson},'@/lib/whop-catalog-probe-server':{comprobarProductoPilotoWhop:async()=>{calls++;return {estado:'fixture'}}},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}})
 const url='https://example.invalid/api/admin/afiliadas/productos/whop/pilot',rq=(origin='https://example.invalid',body=undefined,query='')=>new Request(url+query,{method:'POST',headers:{origin},body})
 assert.equal(endpoint.GET,undefined);assert.equal((await endpoint.POST(rq())).status,403);assert.equal(calls,0);auth=200
 assert.equal((await endpoint.POST(rq('https://else.invalid'))).status,403);assert.equal((await endpoint.POST(rq(undefined,'body'))).status,403);assert.equal((await endpoint.POST(rq(undefined,undefined,'?account=other'))).status,403);assert.equal(calls,0);assert.equal((await endpoint.POST(rq())).status,200);assert.equal(calls,1)
})
