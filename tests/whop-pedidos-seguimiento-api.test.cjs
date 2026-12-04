/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {createHash}=require('node:crypto'),receipt=Buffer.from('canonical synthetic webp fixture'),receiptHash=createHash('sha256').update(receipt).digest('hex'),proof={bytes:new Uint8Array([1,2,3]),mime:'image/png'}
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){
 const m={exports:{}}
 new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env})
 return m.exports
}
const owner='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',sale='00000000-0000-4000-8000-000000000004',stamp='2026-12-02T20:00:00.000Z',pay='pay_Example'
const physical=[{productId:'prod_X',variantId:'plan_X'}],order={paymentId:pay,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',blocks:[],lines:[{productId:'prod_X',variantId:'plan_X'}],destination:{name:'Buyer secret'},phone:'Buyer phone'}
const row={payment_id:pay,estado:'recibido',revision:0,actualizado_at:null,fecha:null,bloqueado:false,afiliada_nombre:'Afiliada de prueba',afiliada_whatsapp:'+54 9 341 1234567',producto_titulo:'Cartera',enlace_pago_envio:null,comprobante_disponible:false,comprobante_revisado:false}
const saved={status:'saved',id:pay,estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false}
const ownRow={id:sale,fecha:'2026-12-02',estado:'preparando',revision:1,actualizado_at:stamp,producto_titulo:'Cartera',enlace_pago_envio:null,comprobante_disponible:false}
const flags={VERCEL_ENV:'production',SOCIAS_WHOP_PEDIDOS_ENABLED:'true',SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED:'true',SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY:'true',SOCIAS_WHOP_PEDIDOS_DATOS_ENVIO_ENABLED:'false',SOCIAS_WHOP_PRODUCTOS_FISICOS:'fixture'}
const datos=load('src/lib/whop-envio-datos.ts'),rules=load('src/lib/whop-pedidos-seguimiento.ts',{'./whop-envio-datos':datos}),uuid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
function fixture(opts={}){
 const calls=[],providers=[],role=opts.role??'admin';let authReads=0
 const u={id:owner,email:'test@example.invalid',email_confirmed_at:opts.unconfirmed?null:stamp,is_anonymous:opts.anon===true}
 const db={auth:{getUser:async()=>{authReads++;return {data:{user:opts.missing?null:{...u,...(opts.switchAfterRead&&authReads>1?{id:other}:{})}},error:null}},getClaims:async()=>({data:{claims:{sub:opts.wrongSubject?other:owner,session_id:opts.noSession?null:session}},error:null})},from(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{id:owner,rol:role,estado:opts.inactive?'pausada':'activa'},error:null})};return q}}
 const uploads=[],storageReads=[];const sql={storage:{from(bucket){assert.equal(bucket,'reto-envio-comprobantes');return {upload:async(key,bytes,o)=>{uploads.push({key,bytes,o});return {error:opts.uploadError??null}},download:async key=>{storageReads.push(key);return {data:new Blob([opts.badBytes?Buffer.from('different'):receipt],{type:'image/webp'}),error:null}}}}},rpc:async(name,args)=>{calls.push([name,args]);if(opts.rpcError)return {error:{code:'42501'},data:null}
  if(name==='leer_reto_pedidos_seguimiento_admin_v2')return {data:opts.rows??[...(args.p_orders===null?[{...row,fecha:stamp,revision:1,estado:'en_camino',actualizado_at:stamp}]:[row])]}
  if(name==='guardar_reto_pedido_seguimiento_v2')return {data:opts.outcome??saved}
  if(name==='leer_reto_envio_pago_target')return {data:opts.target??{status:'ready',payment_id:pay,pair:'prod_X:plan_X',existing_digest:null}}
  if(name==='informar_reto_pago_envio_comprobante')return {data:opts.outcome??{status:'saved',id:sale,estado:'envio_pago_informado',revision:args.p_expected+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true}}
  if(name==='leer_reto_envio_comprobante_admin')return {data:opts.proofMeta??{status:'ready',key:owner+'/'+sale+'/1/'+receiptHash+'.webp',digest:receiptHash,owner_id:owner,sale_id:sale,revision:1}}
  if(name==='leer_reto_mis_pedidos_v2')return {data:opts.rows??[ownRow]}
  throw Error('unexpected rpc')
 }}
 const m=load('src/lib/whop-pedidos-seguimiento-server.ts',{'server-only':{},'./ranking-usd-server':{normalizarPruebaUsd:async()=>{if(opts.invalidImage)throw Error();return receipt}},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{isAdminSupabaseConfigured:()=>true,createAdminClient:()=>sql},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>({estado:opts.unlinked?'pendiente':'verificada'})},'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./test-accounts':{esCuentaPrueba:()=>opts.qa===true},'./reto-catalogo':{idReto:uuid},'./whop-orders-server':{pedidosWhopHabilitados:env=>env.VERCEL_ENV==='production'&&env.SOCIAS_WHOP_PEDIDOS_ENABLED==='true',leerMapaFisicoActual:async()=>opts.noMap?null:physical,leerPedidoWhopPorId:async id=>{providers.push(id);return opts.payment??{estado:'lista',pedido:order}}},'./whop-pedidos-seguimiento':rules,'./whop-envio-datos':datos,'./whop-envio-proof-server':{MAX_COMPROBANTE_ENVIO:3*1024*1024,digestEnvio:d=>typeof d==='string'&&/^[a-f0-9]{64}$/.test(d)}},opts.env??flags)
 return {m,calls,providers,uploads,storageReads}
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
 assert.deepEqual(r.pedidos[0].seguimiento,{id:pay,estado:'recibido',revision:0,actualizadoAt:null,enlacePagoEnvio:null,editable:true,comprobanteDisponible:false,comprobanteRevisado:false,afiliada:{nombre:'Afiliada de prueba',whatsapp:'+54 9 341 1234567'}})
 assert.deepEqual(f.calls,[['leer_reto_pedidos_seguimiento_admin_v2',{p_actor:owner,p_session:session,p_orders:[{payment_id:pay,pairs:['prod_X:plan_X']}]}]])
 const noAffiliate=await fixture({rows:[{...row,afiliada_nombre:null,afiliada_whatsapp:null}]}).m.agregarSeguimientoPedidosAdmin([order]);assert.equal(noAffiliate.pedidos[0].seguimiento.afiliada,null);assert.equal(noAffiliate.pedidos[0].seguimiento.editable,true)
 const refund=await fixture().m.agregarSeguimientoPedidosAdmin([{...order,paymentStatus:'reembolsado'}]);assert.equal(refund.pedidos[0].seguimiento.editable,false);assert.equal(refund.pedidos[0].seguimiento.afiliada,null)
 const bad=await fixture({rows:[]}).m.agregarSeguimientoPedidosAdmin([order]);assert.equal(bad.estado,'error');assert.equal(bad.pedidos[0].seguimiento,undefined)
})
test('admin save rechecks exact provider payment, prevents unknown/refunded/missing shipping and verifies readback CAS',async()=>{
 const f=fixture(),r=await f.m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'preparando'});assert.equal(r.status,200);assert.deepEqual(r.seguimiento,{id:pay,estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false})
 assert.deepEqual(f.providers,[pay]);assert.deepEqual(f.calls,[['guardar_reto_pedido_seguimiento_v2',{p_actor:owner,p_session:session,p_payment:pay,p_expected:0,p_estado:'preparando',p_paid_at:stamp,p_pairs:['prod_X:plan_X'],p_link_supplied:false,p_enlace:null,p_reviewed:false}]])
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
 const own=await f.m.leerMisPedidosSeguimiento();assert.equal(own.status,200);assert.deepEqual(own.pedidos,[{id:sale,fecha:'2026-12-02',estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,producto:{titulo:'Cartera'}}])
 assert.deepEqual(f.calls,[['leer_reto_mis_pedidos_v2',{p_actor:owner,p_session:session,p_pairs:['prod_X:plan_X']}]])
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
 const f=fixture({outcome:{status:'saved',...input,revision:5,actualizadoAt:stamp,comprobanteDisponible:false,comprobanteRevisado:false}})
 assert.equal((await f.m.guardarSeguimientoPedidoAdmin(input)).status,200);assert.equal(f.calls[0][1].p_enlace,link);assert.equal(f.calls[0][1].p_link_supplied,true)
 assert.equal(rules.seguimientoPedidoInput({...input,estado:'preparando'}),null)
 const owner=await fixture({role:'alumna',rows:[{...ownRow,estado:'envio_pago_pendiente',enlace_pago_envio:link}]}).m.leerMisPedidosSeguimiento()
 assert.equal(owner.pedidos[0].enlacePagoEnvio,link)
 assert.equal((await fixture({role:'alumna',rows:[{...ownRow,enlace_pago_envio:link}]}).m.leerMisPedidosSeguimiento()).status,503)
 const held=await fixture({rows:[{...row,estado:'envio_pago_pendiente',revision:2,fecha:stamp,actualizado_at:stamp,bloqueado:true,enlace_pago_envio:link}]}).m.leerHistorialSeguimientoAdmin()
 assert.equal(held.pedidos[0].enlacePagoEnvio,null);assert.equal(held.pedidos[0].editable,false)
})
test('only exact own approved physical sale can report receipt; rev0 allowed and proof private',async()=>{
 const f=fixture({role:'alumna'}),r=await f.m.informarPagoEnvioAfiliada({id:sale,revision:0},proof)
 assert.equal(r.status,200);assert.deepEqual(r.seguimiento,{id:sale,estado:'envio_pago_informado',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true})
 assert.equal(f.calls[0][0],'leer_reto_envio_pago_target');assert.equal(f.calls[1][0],'informar_reto_pago_envio_comprobante');assert.deepEqual(f.providers,[pay]);assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].key,owner+'/'+sale+'/1/'+receiptHash+'.webp');assert.equal(f.uploads[0].o.upsert,false)
 assert.doesNotMatch(JSON.stringify(r),/pay_|webp|proof_key|Buyer/)
 for(const opts of [{role:'admin'},{role:'alumna',unlinked:true},{role:'alumna',qa:true},{role:'alumna',noSession:true}]){
  const x=fixture(opts);assert.notEqual((await x.m.informarPagoEnvioAfiliada({id:sale,revision:1},proof)).status,200);assert.deepEqual(x.calls,[]);assert.deepEqual(x.uploads,[])
 }
 for(const input of [{id:pay,revision:1},{id:sale,revision:-1},{id:sale,revision:1,estado:'entregado'},{id:sale,revision:1,ownerId:other}]){
  const x=fixture({role:'alumna'});assert.equal((await x.m.informarPagoEnvioAfiliada(input,proof)).status,400);assert.deepEqual(x.calls,[])
 }
 for(const opts of [{target:{status:'denied'}},{target:{status:'stale'}},{payment:{estado:'lista',pedido:{...order,blocks:['items_review']}}},{invalidImage:true},{switchAfterRead:true}]){
  const x=fixture({role:'alumna',...opts});assert.notEqual((await x.m.informarPagoEnvioAfiliada({id:sale,revision:0},proof)).status,200);assert.equal(x.uploads.length,0)
 }
 const retry=fixture({role:'alumna',target:{status:'ready',payment_id:pay,pair:'prod_X:plan_X',existing_digest:receiptHash},uploadError:{statusCode:'409'}})
 assert.equal((await retry.m.informarPagoEnvioAfiliada({id:sale,revision:0},proof)).status,200);assert.equal(retry.storageReads.length,1)
 const changed=fixture({role:'alumna',target:{status:'ready',payment_id:pay,pair:'prod_X:plan_X',existing_digest:'a'.repeat(64)}})
 assert.equal((await changed.m.informarPagoEnvioAfiliada({id:sale,revision:0},proof)).status,409);assert.equal(changed.uploads.length,0)
 for(const status of ['stale','review','denied','invalid'])assert.notEqual((await fixture({role:'alumna',outcome:{status}}).m.informarPagoEnvioAfiliada({id:sale,revision:1},proof)).status,200)
})
test('verified affiliate contact survives incomplete SKU/items review without enabling edit or payment link',async()=>{
 const f=fixture(),r=await f.m.agregarSeguimientoPedidosAdmin([{...order,blocks:['items_review']}])
 assert.equal(r.pedidos[0].seguimiento.editable,false);assert.equal(r.pedidos[0].seguimiento.afiliada.nombre,'Afiliada de prueba');assert.equal(r.pedidos[0].seguimiento.enlacePagoEnvio,null)
})
test('admin proof read rechecks exact authorization, bytes and metadata, no keys exposed',async()=>{
 const f=fixture(),r=await f.m.abrirComprobanteEnvioAdmin(pay);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('content-type'),'image/webp');assert.deepEqual(Buffer.from(await r.arrayBuffer()),receipt);assert.equal(f.storageReads.length,1)
 for(const opts of [{role:'alumna'},{inactive:true},{unconfirmed:true},{wrongSubject:true},{switchAfterRead:true},{badBytes:true},{proofMeta:{status:'not_found'}}])assert.notEqual((await fixture(opts).m.abrirComprobanteEnvioAdmin(pay)).status,200)
 const bad=fixture();assert.equal((await bad.m.abrirComprobanteEnvioAdmin('pay_X/..')).status,404);assert.deepEqual(bad.calls,[])
})
function multipart(id=sale,revision='0',extra){const f=new FormData();f.append('id',id);f.append('revision',revision);f.append('comprobante',new Blob([proof.bytes],{type:proof.mime}),'receipt.png');if(extra)extra(f);return f}
test('QA fulfillment read is intentionally unavailable, never returns real orders or permits reports; other gates unchanged',async()=>{
 const qa=fixture({role:'alumna',qa:true})
 const core={'@/lib/whop-connection-server':{whopJson:(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'private, no-store'}})},'@/lib/whop-pedidos-seguimiento-server':qa.m,'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}}
 const endpoint=load('src/app/api/afiliadas/pedidos/route.ts',core),url='https://fixture.invalid/api/afiliadas/pedidos'
 const result=await endpoint.GET(new Request(url))
 assert.equal(result.status,404)
 assert.deepEqual(await result.json(),{error:'Seguimiento no habilitado.'})
 assert.equal(result.headers.get('cache-control'),'private, no-store')
 const report=await endpoint.POST(new Request(url,{method:'POST',headers:{origin:'https://fixture.invalid'},body:multipart(sale,'1')}))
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
 const core={'@/lib/whop-connection-server':{whopJson:(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'private, no-store'}})},'@/lib/whop-pedidos-seguimiento-server':{datosEnvioHabilitados:()=>false,guardarSeguimientoPedidoAdmin:async()=>{writes++;return {status:200,seguimiento:{}}},leerHistorialSeguimientoAdmin:async()=>{reads++;return {status:200,estado:'lista',pedidos:[]}},leerMisPedidosSeguimiento:async()=>({status:200,estado:'lista',pedidos:[]}),informarPagoEnvioAfiliada:async()=>{reports++;return {status:200,seguimiento:{}}}},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async(r,limit)=>{const b=new Uint8Array(await r.arrayBuffer());if(b.byteLength>limit)throw Error();return b}}}
 const route=load('src/app/api/admin/pedidos/seguimiento/route.ts',core),student=load('src/app/api/afiliadas/pedidos/route.ts',core)
 const request=(origin='https://fixture.invalid',body='{}',query='')=>new Request('https://fixture.invalid/api/admin/pedidos/seguimiento'+query,{method:'POST',headers:{origin,'content-type':'application/json'},body})
 assert.equal((await route.POST(request('https://other.invalid'))).status,403);assert.equal((await route.POST(request('https://fixture.invalid','x'.repeat(1025)))).status,400)
 assert.equal((await route.POST(request('https://fixture.invalid','{}','?owner=other'))).status,403);assert.equal(writes,0)
 assert.equal((await route.POST(request())).status,200);assert.equal(writes,1)
 assert.equal((await route.GET(new Request('https://fixture.invalid/api/admin/pedidos/seguimiento?owner=other'))).status,400);assert.equal(reads,0)
 assert.equal((await route.GET(new Request('https://fixture.invalid/api/admin/pedidos/seguimiento'))).headers.get('cache-control'),'private, no-store')
 assert.equal((await student.GET(new Request('https://fixture.invalid/api/afiliadas/pedidos?owner=other'))).status,400)
 assert.equal((await student.POST(new Request('https://fixture.invalid/api/afiliadas/pedidos',{method:'POST',headers:{origin:'https://evil.invalid'},body:'{}'}))).status,403);assert.equal(reports,0)
 assert.equal((await student.POST(new Request('https://fixture.invalid/api/afiliadas/pedidos',{method:'POST',headers:{origin:'https://fixture.invalid'},body:multipart(sale,'1')}))).status,200);assert.equal(reports,1)
 for(const extra of [f=>f.append('id',sale),f=>f.append('owner',owner),f=>f.append('comprobante','extra')])assert.equal((await student.POST(new Request('https://fixture.invalid/api/afiliadas/pedidos',{method:'POST',headers:{origin:'https://fixture.invalid'},body:multipart(sale,'0',extra)}))).status,400)
 assert.equal(reports,1)
})
