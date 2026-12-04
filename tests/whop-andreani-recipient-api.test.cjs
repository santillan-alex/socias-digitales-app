const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {createHash}=require('node:crypto')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env});return m.exports}
const actor='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002',sale='00000000-0000-4000-8000-000000000003',other='00000000-0000-4000-8000-000000000004'
const pay='pay_FixtureAndreani',stamp='2026-12-03T11:00:00.000Z',physical=[{productId:'prod_X',variantId:'plan_X'}],uuid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
const datos={nombre:'Cliente',apellido:'Fixture',dni:'01234567',telefono:'+54 9 341 1234567',email:'buyer@example.invalid',provincia:'Santa Fe',localidad:'Rosario',calle:'Calle Fixture',altura:'1200',sinNumero:false,cp:'2000',piso:null,depto:null,indicaciones:null}
const shipping=load('src/lib/whop-envio-datos.ts'),rules=load('src/lib/whop-pedidos-seguimiento.ts',{'./whop-envio-datos':shipping})
function pdfFixture(extra=''){const head='%PDF-1.4\n1 0 obj\n<< /Type /Catalog '+extra+' >>\nendobj\n',xref='xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n'+Buffer.byteLength(head)+'\n%%EOF\n';return Buffer.from(head+xref)}
const pdf=pdfFixture(),hash=createHash('sha256').update(pdf).digest('hex'),proof=load('src/lib/whop-envio-proof-server.ts',{'server-only':{},'./ranking-usd-server':{normalizarPruebaUsd:async()=>Buffer.from('normalized webp fixture')}})
const order={paymentId:pay,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',blocks:['destination_missing'],lines:physical,destination:{name:'Native two-word name',line1:'Native street and number',line2:'Native line 2',state:'Santa Fe',city:'Rosario',postalCode:'2000',country:'AR'},phone:datos.telefono,buyerEmail:datos.email}
const base={estado:'recibido',revision:0,actualizado_at:null,fecha:'2026-12-03',producto_titulo:'Bolso fixture',enlace_pago_envio:null,comprobante_disponible:false,envio_revision:0,envio_origen:null,envio_cubierto:false,envio_modalidad:null}
const ownRow={...base,id:sale},adminRow={...base,payment_id:pay,fecha:null,bloqueado:false,afiliada_nombre:null,afiliada_whatsapp:null,comprobante_revisado:false}
const flags={SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED:'true',SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY:'true'}
function fixture(opts={}){
 const calls=[],provider=[],uploads=[],downloads=[];let authN=0,targetN=0
 const auth={auth:{getUser:async()=>({error:null,data:{user:{id:opts.switchAfter&&++authN>opts.switchAfter?other:actor,email:'acct@example.invalid',email_confirmed_at:stamp,is_anonymous:false}}}),getClaims:async()=>({error:null,data:{claims:{sub:actor,session_id:session}}})},from(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({error:null,data:{id:actor,rol:opts.role??'alumna',estado:'activa'}})};return q}}
 const metadata={status:'ready',key:proof.keyEnvioV3(pay,1,hash,'application/pdf'),digest:hash,mime:'application/pdf'}
 const db={storage:{from(bucket){assert.equal(bucket,'reto-envio-comprobantes');return {upload:async(key,bytes,o)=>{uploads.push({key,bytes,o});return {error:null}},download:async key=>{downloads.push(key);return {error:null,data:new Blob([pdf],{type:'application/pdf'})}}}}},rpc:async(name,args)=>{
  calls.push([name,args])
  if(name==='leer_reto_envio_datos_detalle_v4')return {error:null,data:opts.targets?.[targetN++]??opts.target??{status:'ready',payment_id:pay,datos:null,origen:null,revision:0,cubierto:false,modalidad:null}}
  if(name==='leer_reto_mis_pedidos_v4')return {error:null,data:opts.ownRows??[ownRow]}
  if(name==='leer_reto_pedidos_seguimiento_admin_v4')return {error:null,data:opts.adminRows??[adminRow]}
  if(name==='elegir_reto_envio_modalidad')return {error:null,data:opts.selection??{status:'saved',id:args.p_id,estado:'recibido',revision:args.p_expected+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,envioRevision:0,envioOrigen:null,envioCubierto:false,modalidad:args.p_modalidad}}
  if(name==='guardar_reto_envio_datos_v3')return {error:null,data:opts.outcome??{status:'saved',id:args.p_id,estado:args.p_estado,revision:args.p_expected+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:Boolean(args.p_key),comprobanteRevisado:false,envioRevision:args.p_expected+1,envioOrigen:args.p_origen,envioCubierto:args.p_cubierto===true,modalidad:opts.mode??null}}
  if(name==='leer_reto_envio_comprobante_admin_v3'||name==='leer_reto_envio_comprobante_alumna_v3')return {error:null,data:opts.proofMeta??metadata}
  throw Error('unexpected rpc '+name)
 }}
 const m=load('src/lib/whop-pedidos-seguimiento-server.ts',{'server-only':{},'./ranking-usd-server':{normalizarPruebaUsd:async()=>Buffer.from('fixture')},'./whop-envio-datos':shipping,'./whop-envio-proof-server':proof,'./supabase/server':{createClient:async()=>auth},'./supabase/admin':{isAdminSupabaseConfigured:()=>true,createAdminClient:()=>db},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>({estado:opts.unlinked?'pendiente':'verificada'})},'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./test-accounts':{esCuentaPrueba:()=>opts.qa===true},'./reto-catalogo':{idReto:uuid},'./whop-orders-server':{pedidosWhopHabilitados:()=>true,leerMapaFisicoActual:async()=>physical,leerPedidoWhopPorId:async id=>{provider.push(id);return {estado:'lista',pedido:opts.order??order}}},'./whop-pedidos-seguimiento':rules},flags)
 return {m,calls,provider,uploads,downloads}
}
test('recipient validation strict exact shape, no invented address, preserves leading zero and explicit S/N',()=>{
 assert.deepEqual(shipping.validarDatosEnvio(datos),datos)
 assert.deepEqual(shipping.validarDatosEnvio({...datos,altura:null,sinNumero:true}),{...datos,altura:null,sinNumero:true})
 for(const d of [{...datos,dni:1234567},{...datos,cp:2000},{...datos,altura:null},{...datos,sinNumero:true},{...datos,telefono:'no'},{...datos,email:'a@b'},{...datos,indicaciones:'bad\u0000x'},{...datos,ownerId:other},{...datos,apellido:null}])assert.equal(shipping.validarDatosEnvio(d),null)
})
test('receipt preserves real PDF only, rejects malformed/active/mislabeled, normalizes images',async()=>{
 const r=await proof.normalizarComprobanteEnvio({bytes:pdf,mime:'application/pdf'});assert.equal(r.digest,hash);assert.equal(r.mime,'application/pdf');assert.deepEqual(r.bytes,pdf)
 for(const p of [Buffer.from('%PDF-1.4\nnot a real document'),pdfFixture('/OpenAction 2 0 R'),pdfFixture('/Java#53cript 2 0 R'),Buffer.concat([pdf,Buffer.from('append')]),Buffer.from(pdf.toString().replace(/startxref\n\d+/, 'startxref\n4'))])assert.equal(await proof.normalizarComprobanteEnvio({bytes:p,mime:'application/pdf'}),null)
 assert.equal(await proof.normalizarComprobanteEnvio({bytes:pdf,mime:'text/html'}),null)
 assert.equal((await proof.normalizarComprobanteEnvio({bytes:new Uint8Array([1]),mime:'image/png'})).mime,'image/webp')
})
test('own lists do not expose PII; exact detail prefill only native partial values, no split name/street or DNI',async()=>{
 const f=fixture(),list=await f.m.leerMisPedidosSeguimiento();assert.equal(list.status,200);assert.equal(list.pedidos[0].envio.datos,null);assert.equal(list.pedidos[0].envio.estado,'incompleto');assert.doesNotMatch(JSON.stringify(list),/buyer@|Native|pay_/)
 const det=await f.m.leerDetalleEnvioAfiliada(sale);assert.equal(det.status,200);assert.equal(det.pedido.envio.datos.dni,null);assert.equal(det.pedido.envio.datos.nombre,null);assert.equal(det.pedido.envio.datos.calle,null);assert.equal(det.pedido.envio.datos.altura,null);assert.equal(det.pedido.envio.datos.telefono,datos.telefono);assert.equal(det.pedido.envio.datos.email,datos.email);assert.equal(det.pedido.envio.referenciaWhop.nombre,order.destination.name);assert.doesNotMatch(JSON.stringify(det),/pay_/)
 const bad=fixture({target:{status:'denied'}});assert.notEqual((await bad.m.leerDetalleEnvioAfiliada(other)).status,200);assert.deepEqual(bad.provider,[])
 const stale=fixture({order:{...order,paymentId:'pay_Wrong'}});assert.notEqual((await stale.m.leerDetalleEnvioAfiliada(sale)).status,200)
})
test('student exact multipart receipt data, current verified physical and session, no credit or ownership claims',async()=>{
 const f=fixture(),r=await f.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos},{bytes:pdf,mime:'application/pdf'})
 assert.equal(r.status,200);assert.equal(r.seguimiento.envio.estado,'completo');assert.equal(r.seguimiento.envio.datos,null);assert.equal(r.seguimiento.envio.origen,'mixto');assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].o.upsert,false)
 assert.equal(f.uploads[0].key,proof.keyEnvioV3(pay,1,hash,'application/pdf'));assert.doesNotMatch(JSON.stringify(r),/pay_|buyer@|digest|pdf|01234567/)
 const args=f.calls.find(x=>x[0]==='guardar_reto_envio_datos_v3')[1];assert.equal(args.p_actor,actor);assert.equal(args.p_id,sale);assert.deepEqual(args.p_datos,datos);assert.equal(args.p_reviewed,false);assert.equal(args.p_cubierto,null)
 for(const opts of [{qa:true},{unlinked:true},{role:'admin'},{target:{status:'denied'}},{order:{...order,paymentStatus:'reembolsado'}},{order:{...order,blocks:['items_review']}},{switchAfter:1}]){
  const denied=fixture(opts);assert.notEqual((await denied.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos},{bytes:pdf,mime:'application/pdf'})).status,200);assert.equal(denied.uploads.length,0)
 }
 const no=fixture();assert.equal((await no.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos})).status,400);assert.equal(no.uploads.length,0)
 const covered=fixture({ownRows:[{...ownRow,envio_cubierto:true}]});assert.equal((await covered.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos})).status,200);assert.equal(covered.uploads.length,0)
})
test('admin direct data and explicit coverage authorized, no user-side coverage flag or raw file path',async()=>{
 const f=fixture({role:'admin'}),r=await f.m.guardarSeguimientoPedidoAdmin({id:pay,revision:0,estado:'recibido',datosEnvio:datos,envioCubierto:true})
 assert.equal(r.status,200);assert.equal(r.seguimiento.envio.cubiertoPorFlor,true);assert.equal(r.seguimiento.comprobanteDisponible,false);assert.equal(f.uploads.length,0)
 assert.doesNotMatch(JSON.stringify(r),/buyer@|01234567/)
 const d=fixture(),blocked=await d.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos,envioCubierto:true});assert.equal(blocked.status,400);assert.deepEqual(d.calls,[])
})
test('both receipt relays exact, image/PDF MIME, private attachment and no metadata exposure',async()=>{
 for(const [role,fn,id] of [['alumna','abrirComprobanteEnvioAfiliada',sale],['admin','abrirComprobanteEnvioAdmin',pay]]){
  const f=fixture({role}),r=await f.m[fn](id);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.match(r.headers.get('content-disposition'),/^attachment;/);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await r.arrayBuffer()),pdf);assert.equal(f.downloads.length,1)
  const wrong=fixture({role,proofMeta:{status:'ready',key:proof.keyEnvioV3('pay_Other',1,hash,'application/pdf'),digest:hash,mime:'application/pdf'}});assert.notEqual((await wrong.m[fn](id)).status,200);assert.deepEqual(wrong.downloads,[])
 }
 const denied=fixture({target:{status:'denied'}});assert.equal((await denied.m.abrirComprobanteEnvioAfiliada(other)).status,403);assert.deepEqual(denied.downloads,[])
})
test('v3 private routes accept exactly one detail ID and bounded exact multipart fields',async()=>{
 const f=fixture(),staff=fixture({role:'admin'})
 const core=m=>({'@/lib/whop-connection-server':{whopJson:(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store'}})},'@/lib/whop-pedidos-seguimiento-server':m,'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async(req,max)=>{const bytes=new Uint8Array(await req.arrayBuffer());if(bytes.length>max)throw Error('too large');return bytes}}})
 const own=load('src/app/api/afiliadas/pedidos/route.ts',core(f.m)),admin=load('src/app/api/admin/pedidos/seguimiento/route.ts',core(staff.m))
 const ownUrl='https://fixture.invalid/api/afiliadas/pedidos',adminUrl='https://fixture.invalid/api/admin/pedidos/seguimiento'
 assert.equal((await own.GET(new Request(ownUrl+'?id='+sale))).status,200)
 for(const query of ['?id='+sale+'&id='+other,'?id='+sale+'&owner='+other,'?payment='+pay])assert.equal((await own.GET(new Request(ownUrl+query))).status,400)
 assert.equal((await admin.GET(new Request(adminUrl+'?id='+pay))).status,200)
 const form=(extra=false)=>{const fd=new FormData();fd.append('id',sale);fd.append('revision','0');fd.append('datosEnvio',JSON.stringify(datos));fd.append('comprobante',new Blob([pdf],{type:'application/pdf'}),'sample.pdf');if(extra)fd.append('datosEnvio',JSON.stringify(datos));return fd}
 const req=(body,origin='https://fixture.invalid')=>new Request(ownUrl,{method:'POST',headers:{origin},body})
 assert.equal((await own.POST(req(form(true)))).status,400)
 assert.equal((await own.POST(req(form(),'https://evil.invalid'))).status,403)
 assert.equal((await own.POST(req(form()))).status,200)
 const adminForm=new FormData();adminForm.append('payload',JSON.stringify({id:pay,revision:0,estado:'envio_pago_informado',datosEnvio:datos}));adminForm.append('comprobante',new Blob([pdf],{type:'application/pdf'}),'sample.pdf')
 const result=await admin.POST(new Request(adminUrl,{method:'POST',headers:{origin:'https://fixture.invalid'},body:adminForm}));assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'private, no-store')
})

test('explicit shipping recipient selection verifies own real physical payment, CAS and no proof or charge',async()=>{
 const f=fixture(),x=await f.m.informarPagoEnvioAfiliada({id:sale,revision:0,modalidad:'vendedora'})
 assert.equal(x.status,200);assert.equal(x.seguimiento.envio.modalidad,'vendedora');assert.equal(x.seguimiento.revision,1)
 assert.equal(x.seguimiento.comprobanteDisponible,false);assert.equal(x.seguimiento.enlacePagoEnvio,null);assert.equal(x.seguimiento.envio.datos,null)
 assert.deepEqual(f.uploads,[]);assert.doesNotMatch(JSON.stringify(x),/pay_|buyer@/)
 const call=f.calls.find(c=>c[0]==='elegir_reto_envio_modalidad')[1];assert.equal(call.p_id,sale);assert.equal(call.p_actor,actor);assert.equal(call.p_session,session);assert.deepEqual(call.p_pairs,['prod_X:plan_X'])
 for(const opts of [{qa:true},{role:'admin'},{unlinked:true},{target:{status:'denied'}},{order:{...order,paymentStatus:'reembolsado'}},{order:{...order,blocks:['items_review']}},{switchAfter:1},{selection:{status:'stale'}}]){
  const d=fixture(opts);assert.notEqual((await d.m.informarPagoEnvioAfiliada({id:sale,revision:0,modalidad:'vendedora'})).status,200);assert.equal(d.uploads.length,0)
 }
 for(const raw of [{id:sale,revision:0,modalidad:'wrong'},{id:sale,revision:0,modalidad:'clienta',datosEnvio:datos},{id:sale,revision:-1,modalidad:'clienta'}]){
  const d=fixture();assert.equal((await d.m.informarPagoEnvioAfiliada(raw)).status,400);assert.equal(d.calls.length,0)
 }
 const d=fixture();assert.equal((await d.m.informarPagoEnvioAfiliada({id:sale,revision:0,modalidad:'clienta'},{bytes:pdf,mime:'application/pdf'})).status,400);assert.equal(d.uploads.length,0)
})
test('seller mode never leaks native customer prefill or accepts Andreani receipt',async()=>{
 const f=fixture({target:{status:'ready',payment_id:pay,datos:null,origen:null,revision:0,cubierto:false,modalidad:'vendedora'},ownRows:[{...ownRow,envio_modalidad:'vendedora'}]})
 const x=await f.m.leerDetalleEnvioAfiliada(sale)
 assert.equal(x.status,200);assert.equal(x.pedido.envio.datos,null);assert.equal(x.pedido.envio.referenciaWhop,null);assert.equal(x.pedido.envio.modalidad,'vendedora')
 const r=await f.m.informarPagoEnvioAfiliada({id:sale,revision:0,datosEnvio:datos},{bytes:pdf,mime:'application/pdf'})
 assert.equal(r.status,409);assert.equal(f.uploads.length,0)
})


test('contact read is exact on-demand for a verified paid own physical order and contains only native shipping fields',async()=>{
 const f=fixture(),r=await f.m.leerContactoPedidoAfiliada(sale)
 assert.deepEqual(r,{status:200,estado:'lista',id:sale,contacto:{nombre:order.destination.name,telefono:datos.telefono,email:datos.email,direccion:{linea1:order.destination.line1,linea2:order.destination.line2,localidad:'Rosario',provincia:'Santa Fe',cp:'2000',pais:'AR'}}})
 assert.deepEqual(f.provider,[pay]);assert.equal(f.uploads.length,0);assert.deepEqual(f.calls.map(x=>x[0]),['leer_reto_envio_datos_detalle_v4','leer_reto_envio_datos_detalle_v4','leer_reto_mis_pedidos_v4']);assert.equal(f.calls[0][1].p_actor,actor);assert.equal(f.calls[0][1].p_id,sale);assert.equal(f.calls[0][1].p_rol,'alumna')
 assert.doesNotMatch(JSON.stringify(r),/pay_FixtureAndreani|01234567|billing|card|owner_id|shipment_id/)
 const unknown=await fixture({order:{...order,destination:null,phone:null,buyerEmail:null,billing_address:{name:'never use',line1:'never use'},buyer:{name:'never use'}}}).m.leerContactoPedidoAfiliada(sale)
 assert.deepEqual(unknown.contacto,{nombre:null,telefono:null,email:null,direccion:null})
 const partial=await fixture({order:{...order,destination:{name:null,line1:null,line2:null,city:null,state:null,postalCode:'2000',country:'AR'},phone:'bad',buyerEmail:datos.email}}).m.leerContactoPedidoAfiliada(sale)
 assert.deepEqual(partial.contacto,{nombre:null,telefono:null,email:datos.email,direccion:{linea1:null,linea2:null,localidad:null,provincia:null,cp:'2000',pais:'AR'}})
})
test('contact fails closed for foreign/manual/unattributed, inactive/unlinked/test/role, refunded/reviewed/mixed or delivered, changed own session or exact attribution',async()=>{
 for(const opts of [{target:{status:'denied'}},{target:{status:'review'}},{target:{status:'ready',payment_id:null}},{unlinked:true},{qa:true},{role:'admin'}]){const f=fixture(opts);const result=await f.m.leerContactoPedidoAfiliada(sale);assert.notEqual(result.status,200);assert.equal(result.contacto,undefined);assert.equal(f.provider.length,0)}
 for(const opts of [{order:{...order,paymentStatus:'reembolsado'}},{order:{...order,paymentStatus:'reembolso_parcial'}},{order:{...order,blocks:['items_review']}},{order:{...order,blocks:['payment_review']}},{order:{...order,paymentId:'pay_Other'}},{ownRows:[]},{ownRows:[{...ownRow,id:other}]},{ownRows:[{...ownRow,estado:'entregado'}]},{ownRows:[ownRow,ownRow]},{switchAfter:1},{targets:[{status:'ready',payment_id:pay},{status:'denied'}]},{targets:[{status:'ready',payment_id:pay},{status:'ready',payment_id:'pay_Other'}]}]){
  const f=fixture(opts),result=await f.m.leerContactoPedidoAfiliada(sale);assert.notEqual(result.status,200);assert.equal(result.contacto,undefined);assert.equal(f.uploads.length,0)
 }
 const f=fixture();assert.equal((await f.m.leerContactoPedidoAfiliada('pay_FixtureAndreani')).status,404);assert.equal(f.provider.length,0)
})
test('private contact endpoint requires same-origin exact empty JSON POST, no automatic GET or arbitrary owner/payment selection',async()=>{
 class Large extends Error{};const f=fixture(),route=load('src/app/api/afiliadas/pedidos/[id]/contacto/route.ts',{'@/lib/whop-pedidos-seguimiento-server':f.m,'@/lib/whop-connection-server':{whopJson:(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})},'@/lib/class-cover-server':{leerImagenAcotada:async(r,n)=>{const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>n)throw new Large();return bytes},ImagenDemasiadoGrande:Large}})
 const base='https://fixture.invalid',url=base+'/api/afiliadas/pedidos/'+sale+'/contacto',ctx={params:Promise.resolve({id:sale})},req=(body='{}',origin=base,query='',type='application/json')=>new Request(url+query,{method:'POST',headers:{origin,'content-type':type},body})
 assert.equal(route.GET,undefined);assert.equal((await route.POST(req('{}','https://other.invalid'),ctx)).status,403);assert.equal((await route.POST(req('{}',base,'?owner=otro'),ctx)).status,403);assert.equal((await route.POST(req('{}',base,'','text/plain'),ctx)).status,415);assert.equal((await route.POST(req('{"id":1}'),ctx)).status,400);assert.equal((await route.POST(req('x'.repeat(17)),ctx)).status,413);assert.equal(f.provider.length,0)
 const r=await route.POST(req(),ctx);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('referrer-policy'),'no-referrer');const data=await r.json();assert.equal(data.id,sale);assert.ok(data.contacto.telefono);assert.equal(data.paymentId,undefined)
})
