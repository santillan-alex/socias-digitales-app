const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(f,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),id=account.WHOP_EXPECTED_BUSINESS,domain=load('src/lib/whop-orders.ts',{'./whop-connection':account})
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
 const server=load('src/lib/whop-orders-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>{authCalls++;return {estado:'verificado',cuenta:{id}}},leerAcotado:async()=>pages.shift()},'./whop-orders':domain})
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
 const server=load('src/lib/whop-orders-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id}}),leerAcotado:async()=>raw},'./whop-orders':domain})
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
