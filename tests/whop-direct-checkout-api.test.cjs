/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
test('general POST checks same origin, JSON, bounded body and safe DTO without alias or query',async()=>{
 const calls=[];class Large extends Error{};const general=load('src/app/api/catalogo/publico/checkout-general/route.ts',{'@/lib/whop-single-checkout-server':{prepararCheckoutGeneral:async x=>{calls.push(x);return x.productId==='prod_sold'?{status:422,diagnostic:'product_sold_out'}:{status:200,url:'https://whop.com/checkout/plan_fixture'}}},'@/lib/class-cover-server':{ImagenDemasiadoGrande:Large,leerImagenAcotada:async(r,n)=>{assert.equal(n,256);const b=await r.arrayBuffer();if(b.byteLength>n)throw new Large();return b}},'@/lib/whop-connection-server':{whopJson:(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})}})
 const path='https://app.sociasdigitales.com/api/catalogo/publico/checkout-general', req=(body,{origin='https://app.sociasdigitales.com',type='application/json',query=''}={})=>new Request(path+query,{method:'POST',headers:{origin,'content-type':type},body:typeof body==='string'?body:JSON.stringify(body)})
 for(const [body,opts,status] of [[{}, {origin:'https://other.invalid'},403],[{}, {query:'?code=other'},403],[{}, {type:'text/plain'},415],['{invalid',{},400],['x'.repeat(300),{},413]])assert.equal((await general.POST(req(body,opts))).status,status)
 assert.equal(calls.length,0);assert.equal(general.GET,undefined)
 const a=await general.POST(req({productId:'prod_fixture'}));assert.equal(a.status,200);assert.equal(a.headers.get('cache-control'),'private, no-store');assert.deepEqual(await a.json(),{url:'https://whop.com/checkout/plan_fixture'})
 const b=await general.POST(req({productId:'prod_sold'}));assert.equal(b.status,422);let d=await b.json();assert.equal(d.diagnostic,'product_sold_out');assert.equal(d.url,undefined)
 assert.deepEqual(calls,[{productId:'prod_fixture'},{productId:'prod_sold'}])
})
