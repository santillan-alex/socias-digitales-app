const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const nav=load('src/lib/student-navigation.ts')
test('Mis ventas solo aparece con acceso de Afiliadas y activa una sección',()=>{
 const base={formacion:false,comunidad:false,herramientas:{},afiliadas:false}
 assert.equal(nav.seccionesPrincipalesEstudiante(base).some(x=>x.id==='mis-ventas'),false)
 const links=nav.seccionesPrincipalesEstudiante({...base,afiliadas:true})
 assert.deepEqual(links.filter(x=>nav.activoSeccionEstudiante('/afiliadas/ventas',x)).map(x=>x.id),['mis-ventas'])
 assert.deepEqual(links.filter(x=>nav.activoSeccionEstudiante('/afiliadas/catalogo-personal',x)).map(x=>x.id),['afiliadas'])
})
function page(auth){return load('src/app/afiliadas/ventas/page.tsx',{'next/link':{default:props=>React.createElement('a',props)},'next/navigation':{redirect:href=>{throw Error('redirect:'+href)}},'@/lib/affiliate-hub-server':{autorizarAfiliadas:async()=>auth},'@/components/pedidos/MisPedidos':{default:()=>React.createElement('section',null,'Mis pedidos verificados')}, '@/components/MiCatalogoPersonalLink':{default:()=>React.createElement('section',null,'Catálogo autorizado')}}).default}
test('pantalla privada mantiene inicio de sesión, admin y estados no habilitados',async()=>{
 await assert.rejects(page({error:{status:401,mensaje:'Iniciá sesión'}})(),/redirect:\/login\?next=%2Fafiliadas%2Fventas/)
 await assert.rejects(page({admin:true})(),/redirect:\/admin\/pedidos/)
 for(const status of [403,503]){const html=renderToStaticMarkup(await page({error:{status,mensaje:'No habilitada'}})());assert.match(html,/No habilitada/);assert.doesNotMatch(html,/whop.com|Catálogo autorizado/)}
 const html=renderToStaticMarkup(await page({admin:false})())
 assert.match(html,/https:\/\/whop.com\/affiliates\/buyers\/biz_wCQ2aqZn3wJXuV\//)
 assert.match(html,/https:\/\/whop.com\/affiliates\/dashboard\//)
 assert.match(html,/no se sincroniza/);assert.match(html,/rel="noopener noreferrer"/);assert.match(html,/Catálogo autorizado/)
})
test('ventas de Flor mantienen lector antes de guía y no inventan envío',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
 const admin=read('src/app/admin/pedidos/page.tsx'), client=read('src/app/admin/pedidos/PedidosWhop.tsx')
 assert.ok(admin.indexOf('<PedidosWhop habilitado=')<admin.indexOf('<details'))
 assert.match(client,/Estado sin comprobar/)
 assert.match(client,/reembolsado:"Reembolsado"/)
 assert.match(client,/paymentStatus/)
 assert.match(client,/method:'POST',cache:'no-store'/)
})

test('el seguimiento propio aparece solo en cuenta de afiliada autorizada y flags listos',async()=>{
 const a=process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED,b=process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY
 try{
  process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED='true';process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY='true'
  assert.match(renderToStaticMarkup(await page({admin:false})()),/Mis pedidos verificados/)
  assert.doesNotMatch(renderToStaticMarkup(await page({error:{status:403,mensaje:'No disponible'}})()),/Mis pedidos verificados/)
  process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY='false';assert.doesNotMatch(renderToStaticMarkup(await page({admin:false})()),/Mis pedidos verificados/)
 }finally{if(a===undefined)delete process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED;else process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED=a;if(b===undefined)delete process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY;else process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY=b}
})
