const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(f,deps={}){const m={exports:{}};const t=ts.transpileModule(read(f),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.equal((t.diagnostics??[]).length,0);new Function('require','module','exports',t.outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const child=load('src/app/admin/pedidos/PedidosWhop.tsx')
test('one confirmed payment ID is one displayed sale; no duplicate order rows',()=>{
 assert.equal(child.idsPedidosUnicos([]),true)
 assert.equal(child.idsPedidosUnicos([{paymentId:'pay_A'},{paymentId:'pay_B'}]),true)
 assert.equal(child.idsPedidosUnicos([{paymentId:'pay_A'},{paymentId:'pay_A'}]),false)
 assert.equal(child.idsPedidosUnicos([{paymentId:null}]),false)
 assert.match(read('src/app/admin/pedidos/PedidosWhop.tsx'),/!idsPedidosUnicos\(d\.pedidos\)/)
})
test('disabled order view acknowledges unavailable persistence and has no false save action',()=>{
 const html=renderToStaticMarkup(React.createElement(child.default,{habilitado:false}))
 assert.match(html,/pendiente de habilitar en Socias/)
 assert.match(html,/No se guardan cotizaciones, cobros ni guías/)
 assert.doesNotMatch(html,/Consultar ventas<\/button>|Guardar cotización|Crear envío/)
})
test('enabled read-only view presents existing consult action but no new checkout or write',()=>{
 const html=renderToStaticMarkup(React.createElement(child.default,{habilitado:true}))
 assert.match(html,/Consultar ventas/);assert.match(html,/Una venta por pago/)
 assert.doesNotMatch(html,/Crear envío|Pagar envío|Guardar cotización/)
})
test('authorized page clearly handles included freight, no fee surprise and links official programs',async()=>{
 const page=load('src/app/admin/pedidos/page.tsx',{'next/navigation':{redirect:()=>{throw new Error('redirect')}},'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status:200})},'@/lib/whop-orders-server':{pedidosWhopHabilitados:()=>false},'./PedidosWhop':child})
 const html=renderToStaticMarkup(await page.default())
 assert.match(html,/Si el envío estaba incluido o era gratis, no cobres otro importe/)
 assert.match(html,/flete no genera comisión/)
 assert.match(html,/No se crean cargos ni envíos/)
 assert.match(html,/andreani\.com/)
 assert.match(html,/whop\.com\/dashboard\/biz_wCQ2aqZn3wJXuV/)
 assert.doesNotMatch(html,/planilla|Excel/)
})
test('existing page still redirects unauthenticated and unauthorized sessions',async()=>{
 for(const [status,next] of [[401,'/login?next=%2Fadmin%2Fpedidos'],[403,'/inicio']]){
  const page=load('src/app/admin/pedidos/page.tsx',{'next/navigation':{redirect:x=>{throw new Error(x)}},'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status})},'@/lib/whop-orders-server':{pedidosWhopHabilitados:()=>true},'./PedidosWhop':child})
  await assert.rejects(()=>page.default(),e=>e.message===next)
 }
})
