const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(file,deps={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','module','exports',code)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),m,m.exports);return m.exports
}
const domain=load('src/lib/whop-connection.ts'),expected=domain.WHOP_EXPECTED_BUSINESS
const key='fixture-secret-never-real-123456'
const env={VERCEL_ENV:'production',WHOP_API_KEY:key}
const account={id:expected,title:'MujerBlack',route:'mujerblack',status:'active'}
const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}})
const server=load('src/lib/whop-connection-server.ts',{'server-only':{},'./admin-auth':{autorizarAdmin:async()=>({error:{status:401}})},'./whop-connection':domain})
test('exact documented production GET accounts/me, pinned version, secret header only; never forward fields or body',async()=>{
 const calls=[],out=await server.comprobarConexionWhop(env,async(url,opts)=>{calls.push([url,opts]);return json({...account,metadata:{secret:key},token:key,balance:123})})
 assert.equal(calls.length,1);assert.equal(calls[0][0],'https://api.whop.com/api/v1/accounts/me')
 const init=calls[0][1];assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store')
 assert.deepEqual(init.headers,{Authorization:'Bearer '+key,'Api-Version-Date':'2026-11-04-1',Accept:'application/json'})
 assert.ok(init.signal instanceof AbortSignal)
 assert.equal(out.estado,'verificado');assert.deepEqual(out.cuenta,{id:expected,titulo:'MujerBlack',ruta:'mujerblack',estado:'active'})
 assert.ok(domain.esResultadoWhopConexion(out));assert.doesNotMatch(JSON.stringify(out),/fixture-secret|token|balance|metadata/)
})
test('identity mismatch and inactive status are not successful catalog verification',async()=>{
 const mismatch=await server.comprobarConexionWhop(env,async()=>json({...account,id:'biz_OTRA123',title:'Otra cuenta'}))
 assert.equal(mismatch.estado,'cuenta_distinta');assert.equal(mismatch.cuenta.id,'biz_OTRA123');assert.ok(domain.esResultadoWhopConexion(mismatch))
 const inactive=await server.comprobarConexionWhop(env,async()=>json({...account,status:'suspended'}))
 assert.equal(inactive.estado,'cuenta_no_activa');assert.ok(domain.esResultadoWhopConexion(inactive))
 assert.equal(domain.esResultadoWhopConexion({...mismatch,estado:'verificado'}),false)
})
test('never call provider in unknown/preview/local/sandbox environment or without valid server key',async()=>{
 let calls=0;const f=async()=>{calls++;return json(account)}
 for(const config of [{...env,VERCEL_ENV:'preview'},{...env,VERCEL_ENV:undefined},{...env,WHOP_ENVIRONMENT:'sandbox'}])assert.equal((await server.comprobarConexionWhop(config,f)).estado,'entorno_no_verificado')
 for(const value of [undefined,'','bad key','x\n','x'.repeat(4097)])assert.equal((await server.comprobarConexionWhop({...env,WHOP_API_KEY:value},f)).estado,'sin_configurar')
 assert.equal(calls,0)
})
test('provider errors, redirects and network failure yield bounded fixed status without body or retry',async()=>{
 for(const [status,estado] of [[401,'no_autorizado'],[403,'sin_permiso'],[429,'limite'],[500,'error'],[404,'error']]){
  let calls=0;const r=await server.comprobarConexionWhop(env,async()=>{calls++;return json({error:key},status)})
  assert.equal(r.estado,estado);assert.equal(r.cuenta,null);assert.equal(calls,1);assert.ok(domain.esResultadoWhopConexion(r));assert.ok(!JSON.stringify(r).includes(key))
 }
 assert.equal((await server.comprobarConexionWhop(env,async()=>{throw Error(key)})).estado,'error')
})
test('malformed, oversized or invalid identity never verifies; optional fields never echo credential',async()=>{
 for(const response of [json({id:'user_fixture',title:'Un usuario',status:'active'}),json({...account,status:undefined}),new Response('<html>fixture</html>',{status:200}),json(account,200,{'content-length':String(128*1024+1)}),json({...account,meta:'a'.repeat(128*1024)}),new Response('{invalid',{headers:{'content-type':'application/json'}})]) {
  const r=await server.comprobarConexionWhop(env,async()=>response);assert.equal(r.estado,'error');assert.equal(r.cuenta,null);assert.ok(!JSON.stringify(r).includes(key))
 }
 const echo=await server.comprobarConexionWhop(env,async()=>json({...account,title:'Oops '+key,route:'socias/'+key}))
 assert.equal(echo.estado,'verificado');assert.equal(echo.cuenta.titulo,null);assert.equal(echo.cuenta.ruta,null);assert.ok(!JSON.stringify(echo).includes(key))
 assert.equal(domain.esResultadoWhopConexion({...echo,token:key}),false)
})
test('server active admin authority before any provider request; no anonymous or failed profile grant',async()=>{
 for(const [fixture,estado,status] of [
  [{error:{status:401}},null,401],[{error:{status:403}},null,403],[{user:{id:'fixture',is_anonymous:true}},'activa',401],
  [{user:{id:'fixture'}},'pausada',403],[{user:{id:'fixture'}},'activa',200],
 ]){
  const s=load('src/lib/whop-connection-server.ts',{'server-only':{},'./whop-connection':domain,'./admin-auth':{autorizarAdmin:async()=>({...fixture,supabase:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{estado}})})})})}})}})
  assert.equal((await s.autorizarChequeoWhop()).status,status)
 }
})
function endpoint(status=200){
 let providerCalls=0,authCalls=0
 const api=load('src/app/api/admin/afiliadas/productos/whop/status/route.ts',{
 '@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>{authCalls++;return{status}},comprobarConexionWhop:async()=>{providerCalls++;return {estado:'test'}},whopJson:server.whopJson},
 '@/lib/metrics':{origenMetricasPermitido:(origin,url)=>origin===new URL(url).origin},'@/lib/class-cover-server':{leerImagenAcotada:async req=>new Uint8Array(await req.arrayBuffer())}
 })
 return{...api,calls:()=>({authCalls,providerCalls})}
}
const url='https://app.example.invalid/api/admin/afiliadas/productos/whop/status'
const request=(origin='https://app.example.invalid',body=undefined,query='')=>new Request(url+query,{method:'POST',headers:{origin},body})
test('explicit same-origin bodyless POST only; page prefetch/unauthorized/query/foreign origin do not call Whop',async()=>{
 const ok=endpoint();assert.equal(ok.GET,undefined)
 assert.equal((await ok.POST(request('https://other.invalid'))).status,403)
 assert.equal((await ok.POST(request(undefined,'some-body'))).status,403)
 assert.equal((await ok.POST(request(undefined,undefined,'?q=1'))).status,403)
 assert.deepEqual(ok.calls(),{authCalls:0,providerCalls:0})
 for(const status of [401,403,503]){const x=endpoint(status),r=await x.POST(request());assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(x.calls(),{authCalls:1,providerCalls:0})}
 const r=await ok.POST(request());assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(ok.calls(),{authCalls:1,providerCalls:1})
 const emptyStream=await ok.POST(new Request(url,{method:'POST',headers:{origin:'https://app.example.invalid','content-length':'0'},body:new Uint8Array()}));assert.equal(emptyStream.status,200);assert.deepEqual(ok.calls(),{authCalls:2,providerCalls:2})
})
test('initial admin UI has no key input or automatic provider call',()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const catalog=load('src/lib/whop-catalog-probe.ts',{'./whop-connection':domain})
 const affiliate=load('src/lib/whop-affiliate-pilot.ts',{'./whop-connection':domain,'./whop-catalog-probe':catalog})
 const Component=load('src/app/admin/afiliadas/productos/whop/WhopConexion.tsx',{'@/lib/whop-connection':domain,'@/lib/whop-catalog-probe':catalog,'@/lib/whop-affiliate-pilot':affiliate}).default
 const html=render(React.createElement(Component))
 assert.match(html,/Verificar conexión con Whop/);assert.match(html,new RegExp(expected));assert.doesNotMatch(html,/input|fixture-secret|WHOP_API_KEY|Comprobar afiliación/)
})
