const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(f,deps={}){const m={exports:{}};const t=ts.transpileModule(read(f),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});assert.equal((t.diagnostics??[]).length,0);new Function('require','module','exports',t.outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),orders=load('src/lib/whop-orders.ts',{'./whop-connection':account}),shipping=load('src/lib/envios-catalogo.ts'),manual=load('src/lib/mujerblack-manual-envios.ts',{'./envios-catalogo':shipping})
const now=Date.parse('2026-12-02T08:00:00.000Z'),at=new Date(now-60_000).toISOString(),id=account.WHOP_EXPECTED_BUSINESS,money=(amount='100.00')=>({amount,currency:'ars',decimals:2})
const fixture={id:'pay_A',account_id:id,status:'paid',substatus:'succeeded',auto_refunded:false,refunded_amount:money('0.00'),presentment_refunded_amount:money('0.00'),refunded_at:null,amount_charged:money(),paid_at:at,updated_at:at,dispute_alerted_at:null,dispute_created_at:null,shipping_address:{country:'AR',name:'Fixture Buyer',line1:'Synthetic only street',city:'Ciudad',state:'Provincia',postal_code:'2000'},billing_address:{line1:'Do not use'},customer_phone:'00000000',shipment_id:null,missing_tracking:true,needs_tracking:false,line_items:[{id:'li_A',product_id:'prod_A',variant_id:'plan_A',label:'Fixture product',sku:'SKU001',quantity:1,subtotal:money(),discount_amount:null}]}
const env={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',SOCIAS_WHOP_EXACT_PAID_ORDER_READ_ENABLED:'true',WHOP_API_KEY:'fixture_only_not_real',SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify([{productId:'prod_A',variantId:'plan_A'}])}
function setup(opts={}){
 const calls=[],auth=async()=>{calls.push('auth');return {status:opts.auth??200}},conn={autorizarChequeoWhop:auth,comprobarConexionWhop:async()=>{calls.push('connection');return opts.conn??{estado:'verificado',cuenta:{id}}},leerAcotado:async r=>r.json()}
 const list=load('src/lib/whop-orders-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':conn,'./whop-orders':orders})
 const exact=load('src/lib/whop-paid-order-exact-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':conn,'./whop-orders-server':list,'./whop-orders':orders,'./mujerblack-manual-envios':manual})
 const transport=async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify(opts.raw??fixture),{status:opts.status??200,headers:{'content-type':'application/json'}})}
 const run=(e=env,p='pay_A')=>exact.leerObservacionExactaWhop(p,e,transport,()=>now,auth)
 return {calls,run}
}
test('disabled gate, preview environment or denied admin never reaches provider or stored order',async()=>{
 for(const e of [{},{...env,VERCEL_ENV:'preview'},{...env,SOCIAS_WHOP_EXACT_PAID_ORDER_READ_ENABLED:'false'}]){
  const s=setup();assert.equal((await s.run(e)).estado,'deshabilitado');assert.deepEqual(s.calls,[])
 }
 const denied=setup({auth:403});assert.equal((await denied.run()).estado,'denegado');assert.deepEqual(denied.calls,['auth'])
})
test('fixed official retrieve endpoint only GET, current dated version, private no-store and no raw recipient or payment secrets',async()=>{
 const s=setup(),r=await s.run()
 assert.equal(r.estado,'verificado');const call=s.calls[2];assert.equal(call.url,'https://api.whop.com/api/v1/payments/pay_A');assert.equal(call.init.method,'GET');assert.equal(call.init.redirect,'manual');assert.equal(call.init.cache,'no-store');assert.equal(call.init.headers['Api-Version-Date'],'2026-12-01')
 assert.equal(r.observacion.paymentId,'pay_A');assert.equal(r.observacion.destinationPostal,'2000');assert.doesNotMatch(JSON.stringify(r),/Fixture Buyer|Synthetic only street|Do not use|customer_phone|fixture_only_not_real/)
})
test('a different returned payment/account, unauthorized or missing result never becomes a verified order',async()=>{
 for(const opts of [{raw:{...fixture,id:'pay_B'}},{raw:{...fixture,account_id:'biz_other'}},{status:404}]){
  assert.equal((await setup(opts).run()).estado,'sin_comprobar')
 }
 assert.equal((await setup({status:403}).run()).estado,'sin_permiso')
 assert.equal((await setup({conn:{estado:'verificado',cuenta:{id:'biz_other'}}}).run()).estado,'sin_permiso')
})
test('refund, dispute, not paid, unknown or existing provider shipment are administrative review',async()=>{
 for(const change of [{substatus:'partially_refunded'},{presentment_refunded_amount:null},{presentment_refunded_amount:money('10.00')},{refunded_at:at},{dispute_created_at:at},{shipment_id:'ship_A'},{missing_tracking:null},{missing_tracking:false},{auto_refunded:true}]){
  assert.equal((await setup({raw:{...fixture,...change}}).run()).estado,'requiere_revision')
 }
 assert.equal((await setup({raw:{...fixture,status:'pending'}}).run()).estado,'requiere_revision')
})
test('repeat exact paid observation has stable digest; provider change invalidates existing manual revision',async()=>{
 const a=await setup().run(),b=await setup().run();assert.equal(a.estado,'verificado');assert.deepEqual(a.observacion,b.observacion)
 const different=await setup({raw:{...fixture,updated_at:new Date(now).toISOString()}}).run();assert.equal(different.estado,'verificado')
 const record=manual.iniciarRegistroManual(a.observacion,now),cmd={actionId:'00000000-0000-4000-8000-000000000002',esperada:0,evidenciaDigest:'a'.repeat(64),tipo:'cotizar',cotizacion:{importeCentavos:1000,destinoPostal:'2000',entrega:'domicilio',pesoGramos:1000,altoCm:10,anchoCm:20,largoCm:30,cotizadaAt:at,venceAt:new Date(now+3600000).toISOString()}}
 assert.equal(manual.planRegistroManual(record,different.observacion,cmd,now).estado,'requiere_revision')
 const next=manual.planRegistroManual(record,b.observacion,cmd,now);assert.equal(next.estado,'propuesta')
 assert.equal(manual.planRegistroManual(next.registro,b.observacion,cmd,now).estado,'repetido')
})
