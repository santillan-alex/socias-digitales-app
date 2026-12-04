const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(f,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),id=account.WHOP_EXPECTED_BUSINESS,domain=load('src/lib/whop-orders.ts',{'./whop-connection':account})
const foto=load('src/lib/whop-photo.ts'),catalogo=load('src/lib/whop-public-catalog.ts',{'./whop-connection':account,'./whop-photo':foto})
function adminMock(snapshot=null,testPayments=[],error=false){return {from(table){const q={select(fields){assert.ok(['key,revision,observed_at,items','payment_id'].includes(fields));return q},eq(col,val){assert.ok(table==='whop_catalogo_public_snapshot'&&col==='key'&&val==='mujerblack'||table==='reto_whop_sales_imports'&&col==='is_test'&&val===true);return q},maybeSingle:async()=>({data:snapshot,error:error?{}:null}),limit:async n=>{assert.equal(n,101);return {data:testPayments.map(payment_id=>({payment_id})),error:null}}};return q}}}
const serverDeps=(snapshot=null,testPayments=[],error=false)=>({'./supabase/admin':{createAdminClient:()=>adminMock(snapshot,testPayments,error)},'./whop-public-catalog':catalogo})
const date='2026-12-02T01:30:00Z',known=[{productId:'prod_A',variantId:'plan_A'}],money=(amount='100.00')=>({amount,currency:'ars',decimals:2}),line={id:'li_A',product_id:'prod_A',variant_id:'plan_A',label:'Cartera ficticia',sku:'SKU001',quantity:2,subtotal:money(),discount_amount:null}
const addr={country:'AR',name:'Fixture only',line1:'Synthetic address',line2:null,city:'Ciudad',state:'Provincia',postal_code:'1000'}
const pay={account_id:id,id:'pay_A',status:'paid',substatus:'succeeded',paid_at:date,updated_at:date,line_items:[line],shipping_address:addr,billing_address:{line1:'Do not show'},customer_phone:'+540000000000',customer_email:'secret@example.invalid',auto_refunded:false,refunded_amount:money('0.00'),amount_charged:money('100.00'),dispute_alerted_at:null,dispute_created_at:null,checkout_configuration_id:'ch_A',shipment_id:null,client_secret:'SECRET'}
test('paid known physical purchase projects only shipping address and safe line details, no billing or payment secrets',()=>{
 const dto=domain.proyectarPedidoWhop(pay,known)
 assert.equal(dto.paymentStatus,'pagado');assert.equal(dto.destination.line1,addr.line1);assert.equal(dto.lines[0].quantity,2);assert.equal(dto.lines[0].sku,'SKU001');assert.deepEqual(dto.blocks,[])
 assert.doesNotMatch(JSON.stringify(dto),/Do not show|secret@example|SECRET/)
 assert.equal(domain.proyectarPedidoWhop({...pay,account_id:'biz_other'},known),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,status:'pending'},known),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,line_items:[{...line,product_id:'prod_other'}]},known),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,line_items:[{...line,variant_id:'plan_other'}]},known),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,shipping_address:null},known).destination,null)
 assert.ok(domain.proyectarPedidoWhop({...pay,shipping_address:null},known).blocks.includes('destination_missing'))
 assert.ok(domain.proyectarPedidoWhop({...pay,shipping_address:{...addr,country:'US'}},known).blocks.includes('destination_unsupported'))
 assert.ok(domain.proyectarPedidoWhop({...pay,line_items:[line,{...line,id:'li_other',variant_id:'plan_other'}]},known).blocks.includes('items_review'))
 for(const override of [{substatus:'refunded'},{substatus:'partially_refunded'},{refunded_amount:money('10.00')},{dispute_created_at:date}])assert.notEqual(domain.proyectarPedidoWhop({...pay,...override},known).paymentStatus,'pagado')
})
test('gated fixed account paginated provider request, incomplete response never exposes partial PII',async()=>{
 let authCalls=0,calls=[],pages=[{data:[pay],page_info:{has_next_page:false,total_count:1,total_count_capped:false}}]
 const server=load('src/lib/whop-orders-server.ts',{...serverDeps(),'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>{authCalls++;return {estado:'verificado',cuenta:{id}}},leerAcotado:async()=>pages.shift()},'./whop-orders':domain})
 const transport=async (url,options)=>{calls.push({url,options});return new Response('{}')}
 const env={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',WHOP_API_KEY:'fixture',SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify(known)}
 assert.equal((await server.leerPedidosWhop({...env,VERCEL_ENV:'preview'},transport)).estado,'deshabilitado');assert.equal(authCalls,0)
 assert.equal((await server.leerPedidosWhop({...env,SOCIAS_WHOP_PRODUCTOS_FISICOS:undefined},transport)).estado,'sin_configurar');assert.equal(authCalls,0)
 const result=await server.leerPedidosWhop(env,transport,new Date(date));assert.equal(result.estado,'lista');assert.equal(result.pedidos.length,1)
 const u=new URL(calls[0].url);assert.equal(u.pathname,'/api/v1/payments');assert.equal(u.searchParams.get('account_id'),id);assert.equal(u.searchParams.get('mode'),'account_sales');assert.equal(u.searchParams.get('status'),'paid');assert.equal(u.searchParams.get('first'),'5')
 pages=[{data:[pay],page_info:{has_next_page:true,end_cursor:'next',total_count:2,total_count_capped:false}},{data:[pay],page_info:{has_next_page:false,total_count:2,total_count_capped:false}}]
 const fail=await server.leerPedidosWhop(env,transport,new Date(date));assert.equal(fail.estado,'incompleto');assert.deepEqual(fail.pedidos,[])
})
test('manual fulfillment validates one exact paid physical provider payment by read-only GET',async()=>{
 let raw=pay,calls=[]
 const server=load('src/lib/whop-orders-server.ts',{...serverDeps(),'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id}}),leerAcotado:async()=>raw},'./whop-orders':domain})
 const transport=async(url,options)=>{calls.push([url,options.method]);return new Response('{}')}
 const env={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',WHOP_API_KEY:'fixture',SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify(known)}
 assert.equal((await server.leerPedidoWhopPorId('pay_A',env,transport)).estado,'lista')
 assert.deepEqual(calls,[['https://api.whop.com/api/v1/payments/pay_A','GET']])
 for(const value of [{...pay,id:'pay_Other'},{...pay,account_id:'biz_Other'},{...pay,line_items:[{...line,variant_id:'plan_Other'}]},{...pay,status:'pending'}]){
  raw=value;assert.equal((await server.leerPedidoWhopPorId('pay_A',env,transport)).estado,'no_comprobado')
 }
 raw={...pay,substatus:'refunded'};const refund=await server.leerPedidoWhopPorId('pay_A',env,transport);assert.equal(refund.estado,'lista');assert.equal(refund.pedido.paymentStatus,'reembolsado')
 assert.equal((await server.leerPedidoWhopPorId('pay_A', {...env,SOCIAS_WHOP_PRODUCTOS_FISICOS:undefined},transport)).estado,'sin_configurar')
 assert.equal((await server.leerPedidoWhopPorId('pay_A/../x',env,transport)).estado,'no_comprobado')
 assert.ok(calls.every(([,method])=>method==='GET'))
})
test('admin-only route with strict origin, empty body, no unauthenticated API reads',async()=>{
 let status=403,calls=0
 const route=load('src/app/api/admin/pedidos/whop/route.ts',{'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status}),whopJson:(x,s=200)=>Response.json(x,{status:s})},'@/lib/whop-orders-server':{leerPedidosWhop:async()=>{calls++;return {estado:'lista',pedidos:[]}}},'@/lib/whop-pedidos-seguimiento-server':{agregarSeguimientoPedidosAdmin:async pedidos=>({estado:'deshabilitado',pedidos})},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}})
 const req=(o='https://fixture.invalid',body)=>new Request('https://fixture.invalid/api/admin/pedidos/whop',{method:'POST',headers:{origin:o},...(body?{body}: {})})
 assert.equal((await route.POST(req())).status,403);status=200
 assert.equal((await route.POST(req('https://other.invalid'))).status,403);assert.equal((await route.POST(req('https://fixture.invalid','body'))).status,403);assert.equal(calls,0)
 assert.equal((await route.POST(req())).status,200);assert.equal(calls,1)
})

test('real commercial mirror exact physical pairs join the existing allowlist; invalid snapshot/duplicates/mismatches fail closed',async()=>{
 const reale={productId:'prod_Real',variantId:'plan_Real',title:'Producto físico verificado',priceARS:'28000.00'}
 const snapshot={key:'mujerblack',revision:15,observed_at:new Date().toISOString(),items:[reale]}
 const server=load('src/lib/whop-orders-server.ts',{...serverDeps(snapshot),'server-only':{},'./whop-connection':account,'./whop-connection-server':{},'./whop-orders':domain})
 const env={SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify(known)}
 assert.deepEqual(await server.leerMapaFisicoActual(env),[...server.PARES_FISICOS_HISTORICOS,...known,{productId:reale.productId,variantId:reale.variantId,title:reale.title}])
 assert.deepEqual(await server.leerMapaFisicoActual({}),[...server.PARES_FISICOS_HISTORICOS,{productId:reale.productId,variantId:reale.variantId,title:reale.title}])
 assert.equal(await server.leerMapaFisicoActual({SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify([{productId:'prod_Foreign',variantId:reale.variantId}])}),null)
 assert.equal(await server.leerMapaFisicoActual({SOCIAS_WHOP_PRODUCTOS_FISICOS:'malformed'}),null)
 for(const bad of [{...snapshot,key:'wrong'},{...snapshot,items:[{...reale,variantId:'bad'}]},{...snapshot,items:[reale,reale]},{...snapshot,observed_at:'2000-01-01T00:00:00Z'},{...snapshot,items:[{...reale,productId:'prod_ocZucfjy5TLeg'}]}]){
  const d=await server.leerMapaFisicoActual(env,adminMock(bad));assert.deepEqual(d,[...server.PARES_FISICOS_HISTORICOS,...known])
  assert.equal(await server.leerMapaFisicoActual({},adminMock(bad)),null)
 }
})

test('paid direct real order from mirror appears without affiliate; exact fixture products and verified test payments omitted, mixed and unknown classified safely',async()=>{
 const real={productId:'prod_Real',variantId:'plan_Real',title:'Producto físico publicado',priceARS:'28000.00'}
 const internal={productId:'prod_ocZucfjy5TLeg',variantId:'plan_Test'}
 const snapshot={key:'mujerblack',revision:15,observed_at:new Date().toISOString(),items:[real]}
 const realLine={...line,id:'li_Real',product_id:real.productId,variant_id:real.variantId,label:'Producto comprado',quantity:1}
 const testLine={...line,id:'li_Test',product_id:internal.productId,variant_id:internal.variantId,label:'Nombre comercial que no determina nada'}
 const realPay={...pay,id:'pay_Real',product_id:real.productId,variant_id:real.variantId,line_items:[realLine],customer_phone:null,shipping_address:{country:'AR',postal_code:'1000'},amount_charged:money('28000.00')}
 const testPay={...pay,id:'pay_Test',line_items:[testLine]},testReal={...realPay,id:'pay_VerifiedTest'},mixed={...realPay,id:'pay_Mixed',line_items:[realLine,testLine]},unknown={...pay,id:'pay_Unknown',line_items:[{...line,product_id:'prod_Unverified',variant_id:'plan_Unverified'}]}
 const fixture=[realPay,testPay,testReal,mixed,unknown],env={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',WHOP_API_KEY:'fixture',SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify([internal])}
 // No affiliate info whatsoever supplied from provider.
 let raw={data:fixture,page_info:{has_next_page:false,total_count:5,total_count_capped:false}}
 const server=load('src/lib/whop-orders-server.ts',{...serverDeps(snapshot,['pay_VerifiedTest','pay_Mixed']),'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id}}),leerAcotado:async()=>raw},'./whop-orders':domain})
 const transport=async()=>new Response('{}')
 const list=await server.leerPedidosWhop(env,transport,new Date(date))
 assert.equal(list.estado,'lista');assert.deepEqual(list.pedidos.map(p=>p.paymentId),['pay_Real','pay_Mixed']);assert.equal(list.sinClasificar,1);assert.equal(list.pruebasOmitidas,2)
 assert.equal(list.pedidos[0].paymentStatus,'pagado');assert.ok(list.pedidos[0].blocks.includes('destination_missing'));assert.ok(list.pedidos[0].blocks.includes('contact_missing'));assert.equal(list.pedidos[0].phone,null);assert.ok(list.pedidos[1].blocks.includes('items_review'))
 assert.doesNotMatch(JSON.stringify(list),/pay_Test|pay_VerifiedTest|pay_Unknown|secret@example/)
 raw=realPay;const one=await server.leerPedidoWhopPorId('pay_Real',env,transport);assert.equal(one.estado,'lista');assert.equal(one.pedido.lines[0].productId,real.productId)
 raw=testPay;assert.equal((await server.leerPedidoWhopPorId('pay_Test',env,transport)).estado,'no_comprobado')
 raw=testReal;assert.equal((await server.leerPedidoWhopPorId('pay_VerifiedTest',env,transport)).estado,'no_comprobado')
 raw=mixed;assert.equal((await server.leerPedidoWhopPorId('pay_Mixed',env,transport)).estado,'lista')
})

test('published exact payment header is review-only if provider lacks detailed lines; no invented quantity or unknown buyer disclosure',()=>{
 const real={productId:'prod_Real',variantId:'plan_Real',title:'Título del catálogo'}
 const dto=domain.proyectarPedidoWhop({...pay,product_id:real.productId,variant_id:real.variantId,line_items:[]},[real])
 assert.equal(dto.lines[0].title,real.title);assert.equal(dto.lines[0].quantity,null);assert.equal(dto.lines[0].subtotal,null);assert.ok(dto.blocks.includes('items_review'))
 assert.equal(domain.proyectarPedidoWhop({...pay,product_id:'prod_Foreign',variant_id:real.variantId,line_items:[]},[real]),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,product_id:real.productId,variant_id:real.variantId,line_items:[{...line,product_id:'prod_Foreign',variant_id:real.variantId}]},[real]),null)
 assert.equal(domain.proyectarPedidoWhop({...pay,product_id:real.productId,variant_id:real.variantId,line_items:'corrupt'},[real]),null)
})
test('exact physical line remains reviewable with incomplete auxiliary details, never invents quantities',()=>{
 const model={productId:'prod_A',variantId:'plan_A',title:'Título exacto del catálogo'}
 const incomplete={product_id:'prod_A',variant_id:'plan_A'}
 const dto=domain.proyectarPedidoWhop({...pay,line_items:[incomplete]},[model])
 assert.equal(dto.lines[0].title,model.title);assert.equal(dto.lines[0].quantity,null);assert.equal(dto.lines[0].id,null);assert.ok(dto.blocks.includes('items_review'))
 const mixed=domain.proyectarPedidoWhop({...pay,line_items:[incomplete,{...line,id:'li_Unknown',product_id:'prod_No',variant_id:'plan_No'}]},[model])
 assert.ok(mixed.blocks.includes('items_review'));assert.equal(mixed.lines.length,1)
})
test('missing SKU alone does not block a proven paid physical line with quantity and subtotal',()=>{
 const noSku=domain.proyectarPedidoWhop({...pay,line_items:[{...line,sku:null}]},known)
 assert.equal(noSku.lines[0].sku,null);assert.ok(!noSku.blocks.includes('items_review'))
 const malformedContact=domain.proyectarPedidoWhop({...pay,customer_phone:'not a number'},known);assert.equal(malformedContact.phone,null);assert.ok(malformedContact.blocks.includes('contact_missing'))
 for(const bad of [{...line,quantity:null},{...line,subtotal:null}])assert.ok(domain.proyectarPedidoWhop({...pay,line_items:[bad]},known).blocks.includes('items_review'))
})

test('historical removed physical catalog pairs remain fulfillment-only and exact; unknown variants and mixed/test exclusions stay intact',async()=>{
 const current={productId:'prod_Current',variantId:'plan_Current',title:'Producto actual',priceARS:'100.00'}
 const snapshot={key:'mujerblack',revision:18,observed_at:new Date().toISOString(),items:[current]}
 const old={productId:'prod_IbxPx4aib5Eov',variantId:'plan_VxDMRaCsNXXXn',title:"VICTORIA'S SECRET THONG-LESS LACE MONOGRAM BLACK – TALLE L"}
 const physical={...line,id:'li_Historical',product_id:old.productId,variant_id:old.variantId,label:old.title,quantity:1,subtotal:money('35000.00')}
 const good={...pay,id:'pay_HistoricalFixture',product_id:old.productId,variant_id:old.variantId,line_items:[physical],amount_charged:money('35000.00')}
 const wrongPlan={...good,id:'pay_WrongHistoricalPlan',variant_id:'plan_Unreviewed',line_items:[{...physical,variant_id:'plan_Unreviewed'}]}
 const wrongProduct={...good,id:'pay_WrongHistoricalProduct',product_id:'prod_Unreviewed',line_items:[{...physical,product_id:'prod_Unreviewed'}]}
 const sameTitle={...good,id:'pay_NameOnly',product_id:'prod_Different',variant_id:'plan_Different',line_items:[{...physical,product_id:'prod_Different',variant_id:'plan_Different'}]}
 const asTest={...good,id:'pay_HistoricalTest'}
 const env={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',WHOP_API_KEY:'fixture'}
 let raw={data:[good,wrongPlan,wrongProduct,sameTitle,asTest],page_info:{has_next_page:false,total_count:5,total_count_capped:false}},calls=[]
 const server=load('src/lib/whop-orders-server.ts',{...serverDeps(snapshot,[asTest.id]),'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id}}),leerAcotado:async()=>raw},'./whop-orders':domain})
 const transport=async(url,options)=>{calls.push([url,options.method]);return new Response('{}')}
 const hist=server.PARES_FISICOS_HISTORICOS;assert.equal(hist.length,141);assert.equal(new Set(hist.map(x=>x.variantId)).size,141);assert.equal(new Set(hist.map(x=>x.productId)).size,141);assert.deepEqual(hist.find(x=>x.productId===old.productId),old);assert.ok(hist.every(x=>!domain.esProductoInternoWhop(x.productId)));assert.ok(hist.some(x=>x.productId==='prod_1Yp3O7PDzBqNV'&&x.variantId==='plan_xAWNzeWcgWbfA'));assert.ok(hist.some(x=>x.productId==='prod_y8zqDzTq2JDk7'&&x.variantId==='plan_O6k0iWW8abgBm'))
 const map=await server.leerMapaFisicoActual(env);assert.equal(map.length,142);assert.ok(map.some(x=>x.productId===old.productId&&x.variantId===old.variantId))
 // Only public snapshot can drive storefront; retired identity remains absent there.
 assert.deepEqual(catalogo.mirrorSnapshot(snapshot).ids,[current.productId])
 const got=await server.leerPedidosWhop(env,transport,new Date(date))
 assert.equal(got.estado,'lista');assert.deepEqual(got.pedidos.map(x=>x.paymentId),[good.id]);assert.equal(got.sinClasificar,3);assert.equal(got.pruebasOmitidas,1)
 assert.equal(got.pedidos[0].paymentStatus,'pagado');assert.equal(got.pedidos[0].lines[0].productId,old.productId)
 raw=good;assert.equal((await server.leerPedidoWhopPorId(good.id,env,transport)).estado,'lista')
 raw=wrongPlan;assert.equal((await server.leerPedidoWhopPorId(wrongPlan.id,env,transport)).estado,'no_comprobado')
 raw=asTest;assert.equal((await server.leerPedidoWhopPorId(asTest.id,env,transport)).estado,'no_comprobado')
 assert.ok(calls.every(x=>x[1]==='GET'))
 // An independently republished exact pair may update title metadata; an
 // identity contradiction with a historical or configured variant fails closed.
 const restored={...snapshot,items:[{...old,title:'Título actualizado',priceARS:'35000.00'}]}
 assert.equal((await server.leerMapaFisicoActual({},adminMock(restored))).find(x=>x.variantId===old.variantId).title,'Título actualizado')
 assert.equal(await server.leerMapaFisicoActual({},adminMock({...restored,items:[{...restored.items[0],productId:'prod_NotHistorical'}]})),null)
 assert.equal(await server.leerMapaFisicoActual({SOCIAS_WHOP_PRODUCTOS_FISICOS:JSON.stringify([{productId:'prod_Conflicting',variantId:old.variantId}])}),null)
 // Invalid primary source never becomes an all-historical live catalog.
 assert.equal(await server.leerMapaFisicoActual({},adminMock({...snapshot,observed_at:'2000-01-01T00:00:00Z'})),null)
})
