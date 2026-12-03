/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){
 const m={exports:{}}
 new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env})
 return m.exports
}
const owner='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',sale='00000000-0000-4000-8000-000000000004',stamp='2026-12-02T20:00:00.000Z',pay='pay_Example'
const physical=[{productId:'prod_X',variantId:'plan_X'}],order={paymentId:pay,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',blocks:[],lines:[{productId:'prod_X',variantId:'plan_X'}],destination:{name:'Buyer secret'},phone:'Buyer phone'}
const row={payment_id:pay,estado:'recibido',revision:0,actualizado_at:null,fecha:null,bloqueado:false,afiliada_nombre:'Afiliada de prueba',afiliada_whatsapp:'+54 9 341 1234567',producto_titulo:'Cartera',enlace_pago_envio:null}
const saved={status:'saved',id:pay,estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null}
const ownRow={id:sale,fecha:'2026-12-02',estado:'preparando',revision:1,actualizado_at:stamp,producto_titulo:'Cartera',enlace_pago_envio:null}
const flags={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED:'true',SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY:'true',SOCIAS_WHOP_PRODUCTOS_FISICOS:'fixture'}
const rules=load('src/lib/whop-pedidos-seguimiento.ts'),uuid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
function fixture(opts={}){
 const calls=[],providers=[],role=opts.role??'admin';let authReads=0
 const u={id:owner,email:'test@example.invalid',email_confirmed_at:opts.unconfirmed?null:stamp,is_anonymous:opts.anon===true}
 const db={auth:{getUser:async()=>{authReads++;return {data:{user:opts.missing?null:{...u,...(opts.switchAfterRead&&authReads>1?{id:other}:{})}},error:null}},getClaims:async()=>({data:{claims:{sub:opts.wrongSubject?other:owner,session_id:opts.noSession?null:session}},error:null})},from(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{id:owner,rol:role,estado:opts.inactive?'pausada':'activa'},error:null})};return q}}
 const sql={rpc:async(name,args)=>{calls.push([name,args]);if(opts.rpcError)return {error:{code:'42501'},data:null}
  if(name==='leer_reto_pedidos_seguimiento_admin')return {data:opts.rows??[...(args.p_orders===null?[{...row,fecha:stamp,revision:1,estado:'en_camino',actualizado_at:stamp}]:[row])]}
  if(name==='guardar_reto_pedido_seguimiento')return {data:opts.outcome??saved}
  if(name==='informar_reto_pago_envio')return {data:opts.outcome??{status:'saved',id:sale,estado:'envio_pago_informado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null}}
  if(name==='leer_reto_mis_pedidos')return {data:opts.rows??[ownRow]}
  throw Error('unexpected rpc')
 }}
 const m=load('src/lib/whop-pedidos-seguimiento-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{isAdminSupabaseConfigured:()=>true,createAdminClient:()=>sql},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>({estado:opts.unlinked?'pendiente':'verificada'})},'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./test-accounts':{esCuentaPrueba:()=>opts.qa===true},'./reto-catalogo':{idReto:uuid},'./whop-orders-server':{pedidosWhopHabilitados:env=>env.VERCEL_ENV==='production'&&env.SOCIAS_WHOP_PEDIDOS_ENABLED==='true',leerMapaFisicoActual:async()=>opts.noMap?null:physical,leerPedidoWhopPorId:async id=>{providers.push(id);return opts.payment??{estado:'lista',pedido:order}}},'./whop-pedidos-seguimiento':rules},opts.env??flags)
 return {m,calls,providers}
}
test('tracking input is exact and disallows owner, contact, amounts and payment mutation',()=>{
 assert.deepEqual(rules.seguimientoPedidoInput({id:pay,revision:0,estado:'preparando'}),{id:pay,revision:0,estado:'preparando'})
 for(const x of [{id:pay,revision:0,estado:'reembolsado'},{id:pay,revision:-1,estado:'preparando'},{id:'pay_X?owner=other',revision:0,estado:'preparando'},{id:pay,revision:0,estado:'preparando',ownerId:other},{id:pay,revision:0,estado:'preparando',whatsapp:'secret'}])assert.equal(rules.seguimientoPedidoInput(x),null)
})
test('real admin identity and live session required before any provider read or status write; flags default off',async()=>{
 for(const opts of [{role:'alumna'},{unconfirmed:true},{anon:true},{inactive:true},{missing:true},{noSession:true},{wrongSubject:true},{env:{}}]){
  const f=fixture(opts);assert.notEqual((await f.m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'preparando'})).status,200);assert.deepEqual(f.calls,[]);assert.deepEqual(f.providers,[])
 }
})
test('admin current orders preserve direct payments and disclose only exact admin canonical contacts; unsafe payment read only',async()=>{
 const f=fixture(),r=await f.m.agregarSeguimientoPedidosAdmin([order]);assert.equal(r.estado,'lista')
 assert.deepEqual(r.pedidos[0].seguimiento,{id:pay,estado:'recibido',revision:0,actualizadoAt:null,enlacePagoEnvio:null,editable:true,afiliada:{nombre:'Afiliada de prueba',whatsapp:'+54 9 341 1234567'}})
 assert.deepEqual(f.calls,[['leer_reto_pedidos_seguimiento_admin',{p_actor:owner,p_session:session,p_orders:[{payment_id:pay,pairs:['prod_X:plan_X']}]}]])
 const noAffiliate=await fixture({rows:[{...row,afiliada_nombre:null,afiliada_whatsapp:null}]}).m.agregarSeguimientoPedidosAdmin([order]);assert.equal(noAffiliate.pedidos[0].seguimiento.afiliada,null);assert.equal(noAffiliate.pedidos[0].seguimiento.editable,true)
 const refund=await fixture().m.agregarSeguimientoPedidosAdmin([{...order,paymentStatus:'reembolsado'}]);assert.equal(refund.pedidos[0].seguimiento.editable,false);assert.equal(refund.pedidos[0].seguimiento.afiliada,null)
 const bad=await fixture({rows:[]}).m.agregarSeguimientoPedidosAdmin([order]);assert.equal(bad.estado,'error');assert.equal(bad.pedidos[0].seguimiento,undefined)
})
test('admin save rechecks exact provider payment, prevents unknown/refunded/missing shipping and verifies readback CAS',async()=>{
 const f=fixture(),r=await f.m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'preparando'});assert.equal(r.status,200);assert.deepEqual(r.seguimiento,{id:pay,estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null})
 assert.deepEqual(f.providers,[pay]);assert.deepEqual(f.calls,[['guardar_reto_pedido_seguimiento',{p_actor:owner,p_session:session,p_payment:pay,p_expected:0,p_estado:'preparando',p_paid_at:stamp,p_pairs:['prod_X:plan_X'],p_link_supplied:false,p_enlace:null}]])
 for(const p of [{estado:'no_comprobado'},{estado:'lista',pedido:{...order,paymentId:'pay_Foreign'}},{estado:'lista',pedido:{...order,paymentStatus:'reembolso_parcial'}},{estado:'lista',pedido:{...order,blocks:['items_review']}},{estado:'lista',pedido:{...order,blocks:['destination_missing']}},{estado:'lista',pedido:{...order,blocks:['contact_missing']}}]){
  const fixtureBad=fixture({payment:p});assert.notEqual((await fixtureBad.m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'en_camino'})).status,200);assert.deepEqual(fixtureBad.calls,[])
 }
 for(const status of ['stale','review','denied','invalid'])assert.notEqual((await fixture({outcome:{status}}).m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'preparando'})).status,200)
 assert.equal((await fixture({outcome:{...saved,revision:2}}).m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'preparando'})).status,503)
})
test('saved admin history has no buyer contact or address; own reads only safe six fields and recheck actor',async()=>{
 const h=fixture(),r=await h.m.leerHistorialSeguimientoAdmin();assert.equal(r.status,200);assert.equal(r.pedidos[0].estado,'en_camino');assert.deepEqual(h.providers,[])
 assert.doesNotMatch(JSON.stringify(r),/Buyer secret|Buyer phone|shipping|destination/)
 const f=fixture({role:'alumna',rows:[{...ownRow,payment_id:pay,afiliada_whatsapp:'secret',buyer_phone:'secret',owner_id:other}]})
 const own=await f.m.leerMisPedidosSeguimiento();assert.equal(own.status,200);assert.deepEqual(own.pedidos,[{id:sale,fecha:'2026-12-02',estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,producto:{titulo:'Cartera'}}])
 assert.deepEqual(f.calls,[['leer_reto_mis_pedidos',{p_actor:owner,p_session:session,p_pairs:['prod_X:plan_X']}]])
 for(const opts of [{role:'admin'},{role:'alumna',unlinked:true},{role:'alumna',qa:true},{role:'alumna',noMap:true},{role:'alumna',switchAfterRead:true}]){
  const x=fixture(opts);assert.notEqual((await x.m.leerMisPedidosSeguimiento()).status,200)
 }
})
test('shipping payment link is allowlisted, optional and returned only for the recorded pending order',async()=>{
 const link='https://www.andreani.com/pago/FixtureA'
 assert.equal(rules.enlacePagoEnvioValido(link),true)
 for(const bad of ['https://andreani.com.evil.invalid/pago/fixture','http://andreani.com/pago/fixture','https://user@andreani.com/pago/fixture','https://andreani.com:443/pago/fixture','https://andreani.com/pago/fixture?token=x','https://andreani.com/pago/fixture#x','https://andreani.com/pago/../fixture','https://andreani.com/']){
  assert.equal(rules.enlacePagoEnvioValido(bad),false);assert.equal(rules.seguimientoPedidoInput({id:pay,revision:0,estado:'envio_pago_pendiente',enlacePagoEnvio:bad}),null)
 }
 const input={id:pay,revision:4,estado:'envio_pago_pendiente',enlacePagoEnvio:link}
 const f=fixture({outcome:{status:'saved',...input,revision:5,actualizadoAt:stamp}})
 assert.equal((await f.m.guardarSeguimientoPedidoAdmin(input)).status,200);assert.equal(f.calls[0][1].p_enlace,link);assert.equal(f.calls[0][1].p_link_supplied,true)
 assert.equal(rules.seguimientoPedidoInput({...input,estado:'preparando'}),null)
 const owner=await fixture({role:'alumna',rows:[{...ownRow,estado:'envio_pago_pendiente',enlace_pago_envio:link}]}).m.leerMisPedidosSeguimiento()
 assert.equal(owner.pedidos[0].enlacePagoEnvio,link)
 assert.equal((await fixture({role:'alumna',rows:[{...ownRow,enlace_pago_envio:link}]}).m.leerMisPedidosSeguimiento()).status,503)
 const held=await fixture({rows:[{...row,estado:'envio_pago_pendiente',revision:2,fecha:stamp,actualizado_at:stamp,bloqueado:true,enlace_pago_envio:link}]}).m.leerHistorialSeguimientoAdmin()
 assert.equal(held.pedidos[0].enlacePagoEnvio,null);assert.equal(held.pedidos[0].editable,false)
})
test('only the own verified affiliate can report the pending shipping payment, with no arbitrary owner/state or financial operation',async()=>{
 const f=fixture({role:'alumna'}),r=await f.m.informarPagoEnvioAfiliada({id:sale,revision:1})
 assert.equal(r.status,200);assert.deepEqual(r.seguimiento,{id:sale,estado:'envio_pago_informado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null})
 assert.deepEqual(f.calls,[['informar_reto_pago_envio',{p_actor:owner,p_session:session,p_sale_id:sale,p_expected:1}]]);assert.deepEqual(f.providers,[])
 for(const opts of [{role:'admin'},{role:'alumna',unlinked:true},{role:'alumna',qa:true},{role:'alumna',noSession:true}]){
  const x=fixture(opts);assert.notEqual((await x.m.informarPagoEnvioAfiliada({id:sale,revision:1})).status,200);assert.deepEqual(x.calls,[])
 }
 for(const input of [{id:pay,revision:1},{id:sale,revision:0},{id:sale,revision:1,estado:'entregado'},{id:sale,revision:1,ownerId:other}]){
  const x=fixture({role:'alumna'});assert.equal((await x.m.informarPagoEnvioAfiliada(input)).status,400);assert.deepEqual(x.calls,[])
 }
 for(const status of ['stale','review','denied','invalid'])assert.notEqual((await fixture({role:'alumna',outcome:{status}}).m.informarPagoEnvioAfiliada({id:sale,revision:1})).status,200)
})
test('QA fulfillment read is intentionally unavailable, never returns real orders or permits reports; other gates unchanged',async()=>{
 const qa=fixture({role:'alumna',qa:true})
 const core={'@/lib/whop-connection-server':{whopJson:(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'private, no-store'}})},'@/lib/whop-pedidos-seguimiento-server':qa.m,'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}}
 const endpoint=load('src/app/api/afiliadas/pedidos/route.ts',core),url='https://fixture.invalid/api/afiliadas/pedidos'
 const result=await endpoint.GET(new Request(url))
 assert.equal(result.status,404)
 assert.deepEqual(await result.json(),{error:'Seguimiento no habilitado.'})
 assert.equal(result.headers.get('cache-control'),'private, no-store')
 const report=await endpoint.POST(new Request(url,{method:'POST',headers:{origin:'https://fixture.invalid'},body:JSON.stringify({id:sale,revision:1})}))
 assert.equal(report.status,403);assert.deepEqual(await report.json(),{error:'Acceso no disponible.'})
 assert.deepEqual(qa.calls,[]);assert.deepEqual(qa.providers,[])
 for(const [opts,status] of [
  [{role:'alumna',qa:true,inactive:true},403],
  [{role:'alumna',qa:true,unconfirmed:true},401],
  [{role:'alumna',qa:true,missing:true},401],
  [{role:'alumna',qa:true,anon:true},401],
  [{role:'alumna',unlinked:true},403],
  [{role:'alumna',noSession:true},401],
  [{role:'alumna',wrongSubject:true},401],
  [{role:'admin'},403],
  [{role:'alumna',env:{}},404],
 ]){
  const x=fixture(opts);assert.equal((await x.m.leerMisPedidosSeguimiento()).status,status);assert.deepEqual(x.calls,[]);assert.deepEqual(x.providers,[])
 }
 const real=fixture({role:'alumna',rows:[]});assert.deepEqual(await real.m.leerMisPedidosSeguimiento(),{status:200,estado:'lista',pedidos:[]});assert.equal(real.calls.length,1)
})
test('routes keep private no-store responses and reject non-origin mutations, extra path arguments or oversized JSON',async()=>{
 let writes=0,reads=0,reports=0
 const core={'@/lib/whop-connection-server':{whopJson:(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'private, no-store'}})},'@/lib/whop-pedidos-seguimiento-server':{guardarSeguimientoPedidoAdmin:async()=>{writes++;return {status:200,seguimiento:{}}},leerHistorialSeguimientoAdmin:async()=>{reads++;return {status:200,estado:'lista',pedidos:[]}},leerMisPedidosSeguimiento:async()=>({status:200,estado:'lista',pedidos:[]}),informarPagoEnvioAfiliada:async()=>{reports++;return {status:200,seguimiento:{}}}},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async(r,limit)=>{const b=new Uint8Array(await r.arrayBuffer());if(b.byteLength>limit)throw Error();return b}}}
 const route=load('src/app/api/admin/pedidos/seguimiento/route.ts',core),student=load('src/app/api/afiliadas/pedidos/route.ts',core)
 const request=(origin='https://fixture.invalid',body='{}',query='')=>new Request('https://fixture.invalid/api/admin/pedidos/seguimiento'+query,{method:'POST',headers:{origin},body})
 assert.equal((await route.POST(request('https://other.invalid'))).status,403);assert.equal((await route.POST(request('https://fixture.invalid','x'.repeat(1025)))).status,400)
 assert.equal((await route.POST(request('https://fixture.invalid','{}','?owner=other'))).status,403);assert.equal(writes,0)
 assert.equal((await route.POST(request())).status,200);assert.equal(writes,1)
 assert.equal((await route.GET(new Request('https://fixture.invalid/api/admin/pedidos/seguimiento?owner=other'))).status,400);assert.equal(reads,0)
 assert.equal((await route.GET(new Request('https://fixture.invalid/api/admin/pedidos/seguimiento'))).headers.get('cache-control'),'private, no-store')
 assert.equal((await student.GET(new Request('https://fixture.invalid/api/afiliadas/pedidos?owner=other'))).status,400)
 assert.equal((await student.POST(new Request('https://fixture.invalid/api/afiliadas/pedidos',{method:'POST',headers:{origin:'https://evil.invalid'},body:'{}'}))).status,403);assert.equal(reports,0)
 assert.equal((await student.POST(new Request('https://fixture.invalid/api/afiliadas/pedidos',{method:'POST',headers:{origin:'https://fixture.invalid'},body:JSON.stringify({id:sale,revision:1})}))).status,200);assert.equal(reports,1)
})
