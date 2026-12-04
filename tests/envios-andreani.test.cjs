/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports,...Object.values(globals));return m.exports}
const rules=load('src/lib/envios-catalogo.ts'),fixture=load('src/lib/envios-catalogo-fixture.ts',{'./envios-catalogo':rules})
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),entrada={catalogo:'maria',productoId:id(3),destinoPostal:'2000',cantidad:1}
test('bounded postal/CPA and packaging fixture; no buyer PII, arbitrary price, owner or carrier data accepted',()=>{
 assert.deepEqual(rules.PAQUETE_MOCHILA_FIXTURE,{largoCm:40,anchoCm:30,altoCm:15,pesoGramos:1000});assert.equal(rules.ORIGEN_ENVIO_PILOTO,'1885')
 assert.equal(rules.codigoPostalEntrada('b1885abc'),'B1885ABC');assert.equal(rules.codigoPostalEntrada('1885'),'1885')
 for(const p of ['123','12345','San Martín 20','correo@ejemplo.invalid','https://x.invalid'])assert.equal(rules.codigoPostalEntrada(p),null)
 assert.deepEqual(rules.entradaCotizacionEnvio(entrada),entrada)
 for(const ext of [{ownerId:id(1)},{precio:1},{token:'secret'},{direccion:'ficticia'},{email:'synthetic@example.invalid'},{cantidad:2}])assert.equal(rules.entradaCotizacionEnvio({...entrada,...ext}),null)
 assert.equal(rules.paqueteEnvioValido({...rules.PAQUETE_MOCHILA_FIXTURE,pesoGramos:0}),false)
})
test('quote option DTO only verified exact ARS cents/sucursal; malformed/fake live options rejected',()=>{
 const [home,branch]=fixture.FIXTURE_ENVIO.opciones
 assert.ok(rules.opcionEnvioValida(home));assert.ok(rules.opcionEnvioValida(branch))
 for(const o of [{...home,importeCentavos:1.5},{...home,importeCentavos:-1},{...home,moneda:'USD'},{...home,sucursalId:'x'},{...branch,sucursalId:undefined},{...home,ownerId:id(1)}])assert.equal(rules.opcionEnvioValida(o),false)
 const quote={estado:'cotizada',id:id(1),venceAt:new Date(Date.now()+60000).toISOString(),opciones:[home,branch]}
 assert.ok(rules.esCotizacionCliente(quote));assert.equal(rules.esCotizacionCliente({...quote,opciones:[home,home]}),false);assert.equal(rules.esCotizacionCliente({...quote,privateToken:'bad'}),false)
})
const adminStub={andreaniCotizadorDisponible:()=>false,resolverContextoEnvioVerificado:async()=>null,cotizarAndreaniVerificado:async()=>null}
function server(opts={}){
 const calls=[],ctx={ownerId:id(1),productoId:entrada.productoId,productoVersion:1,alias:'maria',sellerId:'biz_wCQ2aqZn3wJXuV',whopProductId:'prod_fixture',whopVariantId:'plan_fixture',affiliateIdentityId:'user_fixture',origenPostal:'1885',paquete:rules.PAQUETE_MOCHILA_FIXTURE,valorDeclaradoCentavos:10000,moneda:'ARS',...opts.ctx}
 const api=load('src/lib/envios-catalogo-server.ts',{'server-only':{},'./envios-catalogo':rules,'./andreani-cotizador-server':{andreaniCotizadorDisponible:()=>opts.adapter===true,
 resolverContextoEnvioVerificado:async()=>{calls.push('context');return ctx},cotizarAndreaniVerificado:async()=>{calls.push('quote');return {origenPostal:'1885',destinoPostal:'2000',venceAt:new Date(Date.now()+60000).toISOString(),opciones:fixture.FIXTURE_ENVIO.opciones,evidenciaProveedor:'fixture'}}}},{process:{env:{SOCIAS_ENVIOS_HABILITADO:opts.enabled===false?'false':'true',VERCEL_ENV:opts.env??'production'}}})
 return {...api,calls}
}
test('gate and adapter hard closed; no config/quote or provider request when unavailable, no price even mocked quote before persistence',async()=>{
 const actual=load('src/lib/andreani-cotizador-server.ts',{'server-only':{}});assert.equal(actual.andreaniCotizadorDisponible(),false);assert.equal(await actual.cotizarAndreaniVerificado({},'2000'),null)
 for(const opts of [{adapter:false},{adapter:true,env:'preview'},{adapter:true,enabled:false}]){
  const s=server(opts),r=await s.cotizarEnvioCliente(entrada);assert.equal(r.status,503);assert.equal(r.cotizacion.estado,'manual');assert.ok(!Object.hasOwn(r.cotizacion,'opciones'));assert.equal(s.calls.length,0)
 }
 const future=server({adapter:true}),r=await future.cotizarEnvioCliente(entrada);assert.deepEqual(future.calls,['context','quote']);assert.equal(r.status,503);assert.equal(r.cotizacion.estado,'manual')
 const seller=server({adapter:true,ctx:{sellerId:'biz_other'}});assert.equal((await seller.cotizarEnvioCliente(entrada)).status,503);assert.deepEqual(seller.calls,['context'])
})
test('customer quote route validates same origin and exact input, returns no live cost',async()=>{
 class TooLarge extends Error{}
 const route=load('src/app/api/envios/cotizar/route.ts',{'@/lib/envios-catalogo-server':{...server(),HEADERS_ENVIO:{'Cache-Control':'private, no-store'}},'@/lib/class-cover-server':{ImagenDemasiadoGrande:TooLarge,leerImagenAcotada:async r=>{const b=new Uint8Array(await r.arrayBuffer());if(b.length>1024)throw new TooLarge();return b}}})
 const request=(body,origin='https://app.sociasdigitales.com')=>new Request('https://app.sociasdigitales.com/api/envios/cotizar',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal((await route.POST(request(entrada,'https://evil.invalid'))).status,403)
 assert.equal((await route.POST(request({...entrada,raw:'x'.repeat(2000)}))).status,413)
 assert.equal((await route.POST(request({...entrada,precio:500}))).status,400)
 const r=await route.POST(request(entrada));assert.equal(r.status,503);assert.equal(r.headers.get('Cache-Control'),'private, no-store');const body=await r.json();assert.equal(body.estado,'manual');assert.ok(!Object.hasOwn(body,'opciones'))
})
function event(o,tipo,extra={}){return {id:'fixture-'+(o.revision+1),esperada:o.revision,tipo,...extra}}
test('fixture customer choice -> immutable pending order; only exact verified payment transitions, duplicate idempotent and mismatched fails',()=>{
 const o=fixture.ordenFixtureEnvio(fixture.FIXTURE_ENVIO.opciones[0]),proof=fixture.pagoFixture(o)
 assert.equal(o.estado,'pendiente_pago');assert.equal(o.importeTotalCentavos,22500)
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'preparar')),null)
 for(const v of [{sellerId:'biz_wrong'},{variantId:'plan_wrong'},{snapshotDigest:'b'.repeat(64)},{importeTotalCentavos:1},{importeEnvioCentavos:0},{checkoutReferencia:'checkout_other'},{receipt:'buyer-private'}])assert.equal(rules.aplicarEventoEnvio(o,event(o,'pago_verificado',{prueba:{...proof,...v}})),null)
 const e=event(o,'pago_verificado',{prueba:proof}),paid=rules.aplicarEventoEnvio(o,e)
 assert.equal(paid.estado,'pago_verificado');assert.equal(paid.paymentId,'payment_fixture');assert.equal(paid.atribucion,'pendiente')
 assert.equal(rules.aplicarEventoEnvio(paid,e),paid);assert.equal(rules.aplicarEventoEnvio(paid,{...e,prueba:{...proof,paymentId:'payment_other'}}),null)
 assert.equal(rules.aplicarEventoEnvio(paid,{...event(paid,'preparar'),esperada:0}),null)
})
test('Flor manual fulfillment after paid: prep, tracking, dispatch and exact delivery; no auto attribution or refund by admin',()=>{
 let o=fixture.ordenFixtureEnvio(fixture.FIXTURE_ENVIO.opciones[1]);o=rules.aplicarEventoEnvio(o,event(o,'pago_verificado',{prueba:fixture.pagoFixture(o)}))
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'cancelar_pendiente')),null)
 o=rules.aplicarEventoEnvio(o,event(o,'preparar'));assert.equal(o.estado,'preparacion')
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'despachar',{tracking:'https://evil.invalid'})),null)
 o=rules.aplicarEventoEnvio(o,event(o,'despachar',{tracking:'FIXTURE123'}));assert.equal(o.estado,'despachado')
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'entregar',{tracking:'OTHER123'})),null)
 o=rules.aplicarEventoEnvio(o,event(o,'entregar',{tracking:'FIXTURE123'}));assert.equal(o.estado,'entregado');assert.equal(o.atribucion,'pendiente')
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'reembolso_verificado',{prueba:fixture.reembolsoFixture(o)})),null)
})
test('commission is separate exact verified evidence, no ranking; cancellation pending or full authoritative refund before dispatch',()=>{
 let o=fixture.ordenFixtureEnvio(fixture.FIXTURE_ENVIO.opciones[0]);assert.equal(rules.aplicarEventoEnvio(o,event(o,'cancelar_pendiente')).estado,'cancelado');assert.equal(rules.aplicarEventoEnvio(o,event(o,'atribucion_verificada',{prueba:fixture.atribucionFixture(o)})),null)
 o=rules.aplicarEventoEnvio(o,event(o,'pago_verificado',{prueba:fixture.pagoFixture(o)}));const attr=fixture.atribucionFixture(o)
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'atribucion_verificada',{prueba:{...attr,affiliateIdentityId:'user_other'}})),null)
 o=rules.aplicarEventoEnvio(o,event(o,'atribucion_verificada',{prueba:attr}));assert.equal(o.atribucion,'comprobada')
 assert.equal(rules.aplicarEventoEnvio(o,event(o,'reembolso_verificado',{prueba:{...fixture.reembolsoFixture(o),importeReembolsadoCentavos:1}})),null)
 o=rules.aplicarEventoEnvio(o,event(o,'reembolso_verificado',{prueba:fixture.reembolsoFixture(o)}));assert.equal(o.estado,'cancelado');assert.equal(o.atribucion,'reversa_pendiente')
})
test('snapshot digest changes for selected delivery, amount, revision, user/affiliate; exact seller and ARS required',()=>{
 const s=server(),o=fixture.ordenFixtureEnvio(fixture.FIXTURE_ENVIO.opciones[0]),base={...o,sellerId:'biz_wCQ2aqZn3wJXuV',alias:'maria',origenPostal:'1885',paquete:rules.PAQUETE_MOCHILA_FIXTURE,venceAt:'2026-12-02T10:00:00Z',buyerScopeDigest:'b'.repeat(64)}
 const h=s.huellaSnapshotEnvio(base);assert.match(h,/^[a-f0-9]{64}$/)
 for(const x of [{productoVersion:2},{affiliateIdentityId:'user_other'},{opcionId:'fixture-branch'},{importeEnvioCentavos:100,importeTotalCentavos:10100},{buyerScopeDigest:'c'.repeat(64)}])assert.notEqual(s.huellaSnapshotEnvio({...base,...x}),h)
 assert.throws(()=>s.huellaSnapshotEnvio({...base,sellerId:'biz_other'}));assert.throws(()=>s.huellaSnapshotEnvio({...base,importeTotalCentavos:1}));assert.throws(()=>s.huellaSnapshotEnvio({...base,moneda:'USD'}))
})
test('admin fixture never renders simulated prices in Production, only authenticated nonproduction explicit fixture',async()=>{
 const page=opts=>load('src/app/admin/envios-piloto/page.tsx',{'next/navigation':{redirect:x=>{throw Error(x)}},'@/lib/admin-auth':{autorizarAdmin:async()=>opts.auth??{user:{id:id(1)}}},'./EnviosFixture':{default:()=>React.createElement('p',null,'SIMULACIÓN FIXTURE')}},{process:{env:{VERCEL_ENV:opts.env,SOCIAS_ENVIOS_FIXTURE_HABILITADO:opts.flag??'true'}}}).default
 assert.doesNotMatch(renderToStaticMarkup(await page({env:'production'})()),/SIMULACIÓN FIXTURE/)
 assert.match(renderToStaticMarkup(await page({env:'preview'})()),/SIMULACIÓN FIXTURE/)
 await assert.rejects(page({env:'preview',auth:{error:{status:403}}})(),/inicio/)
 const html=renderToStaticMarkup(React.createElement(load('src/app/admin/envios-piloto/EnviosFixture.tsx',{'@/lib/envios-catalogo':rules,'@/lib/envios-catalogo-fixture':fixture,'@/components/CotizacionEnvioCliente':{OpcionesEntrega:()=>React.createElement('p',null,'Opciones simuladas')}}).default))
 assert.match(html,/SIMULACIÓN/);assert.match(html,/Los importes son inventados/);assert.doesNotMatch(html,/Pagar ahora|Comprar en Whop/)
})
test('SQL proposal RLS on every private table, revoke service defaults; select only, no payment/shipping mutation, unique correlation',()=>{
 const sql=read('supabase/catalogo-envios-proposed.sql');assert.equal((sql.match(/enable row level security/g)||[]).length,6)
 assert.match(sql,/from public,anon,authenticated,service_role/);assert.doesNotMatch(sql,/grant (insert|update|delete)|security definer|create function/i)
 assert.match(sql,/payment_id text unique/);assert.match(sql,/provider_event_id text unique/);assert.match(sql,/commission_ref text not null unique/);assert.match(sql,/snapshot_digest text not null unique/)
 assert.doesNotMatch(sql,/nombre_comprador|email_comprador|direccion_comprador|dni/)
})
