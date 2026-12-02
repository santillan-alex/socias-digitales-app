/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const source=fs.readFileSync(path.join(__dirname,'../src/lib/whop-public-catalog.ts'),'utf8'),m={exports:{}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name==='./whop-connection'?{WHOP_EXPECTED_BUSINESS:'biz_test'}:name==='./whop-photo'?{whopFotoPublica:()=>null}:require(name),m,m.exports)
const {tituloCatalogoPublico,mirrorSnapshot,mirrorSelection,filtrarEspejoWhop}=m.exports
const cases=[
 ['prod_w8GwDT0TNTnbF','plan_BEkoZqyaB3bvJ','Crossbody Tommy Hilfiger Joy Balck','Crossbody Tommy Hilfiger Joy Black'],
 ['prod_4FlUYs4Ruvlyi','plan_sV3CfLckeC32i','Crossbody Tommy Hilgifer Cream B&P','Crossbody Tommy Hilfiger Cream B&P'],
 ['prod_0Ixw5bRhpX4KB','plan_iTYNNoKKrfTCo','Crossbody Tommy Hilgifer Thelma Black','Crossbody Tommy Hilfiger Thelma Black'],
 ['prod_dAUyfAZrTtZhd','plan_ROTkGHb3PjJv7','CB 7PC ULTIMATE MAKEUP COLECCTION','CB 7PC ULTIMATE MAKEUP COLLECTION'],
]
test('only exact verified product/plan/title receives display correction',()=>{
 for(const [id,plan,oldTitle,fixed] of cases){
  assert.equal(tituloCatalogoPublico(id,plan,oldTitle),fixed)
  assert.equal(tituloCatalogoPublico('prod_other',plan,oldTitle),oldTitle)
  assert.equal(tituloCatalogoPublico(id,'plan_other',oldTitle),oldTitle)
  assert.equal(tituloCatalogoPublico(id,plan,oldTitle+' Special'),oldTitle+' Special')
  assert.equal(tituloCatalogoPublico(id,plan,fixed),fixed)
 }
})
test('public catalogue and search improve title without mutating source, price, slug or ID',()=>{
 const now=Date.parse('2026-12-02T12:00:00Z'),items=cases.map(([productId,variantId,title],i)=>({productId,variantId,title,priceARS:'164000.00',productoUrl:'https://whop.com/mujerblack/typo-original-'+i}))
 const raw={key:'mujerblack',revision:2,observed_at:new Date(now).toISOString(),items},before=JSON.stringify(raw),snapshot=mirrorSnapshot(raw,now)
 assert.ok(snapshot)
 assert.deepEqual(snapshot.publico.productos.map(p=>p.nombre),cases.map(x=>x[3]))
 snapshot.publico.productos.forEach((p,i)=>{assert.equal(p.id,items[i].productId);assert.equal(p.precioARS,items[i].priceARS);assert.equal(p.productoUrl,items[i].productoUrl)})
 assert.equal(JSON.stringify(raw),before)
 assert.equal(filtrarEspejoWhop(snapshot.publico.productos,'joy black','todas').length,1)
 const stored=mirrorSelection({estado:'lista',cuenta:'biz_test',productos:items.map(x=>({productoId:x.productId,varianteId:x.variantId,titulo:x.title,precioARS:x.priceARS,productoUrl:x.productoUrl}))},items.map(x=>x.productId))
 assert.deepEqual(stored.map(x=>x.title),cases.map(x=>x[2]))
})
