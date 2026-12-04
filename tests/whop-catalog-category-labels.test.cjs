/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server'),path=require('node:path')
function load(file,deps={}){const m={exports:{}},source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':load('src/lib/whop-connection.ts'),'./whop-photo':load('src/lib/whop-photo.ts')})
const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':{WHOP_MIRROR_CATEGORY_LABELS:mirror.WHOP_MIRROR_CATEGORY_LABELS,formatearARS:n=>'$ '+n, fotoCatalogoPublica:()=>null,enlaceProductoWhop:x=>x==='https://whop.com/mujerblack/cartera-muestra'}}).default
const items=['carteras','maquillaje','otras','perfumes','ropa-interior'].map((categoria,i)=>({id:'prod_fixture'+i,nombre:'Ficha de muestra '+i,precioARS:'1234',categoria,foto:'pendiente',...(i===0?{productoUrl:'https://whop.com/mujerblack/cartera-muestra'}:{})}))
test('catalog cards label existing category and use the shared Otros productos fallback instead of repeated store mark',()=>{
 const html=render(React.createElement(cards,{productos:items}))
 for(const label of ['Carteras','Maquillaje','Otros productos','Perfumes','Ropa interior'])assert.match(html,new RegExp('>'+label+'</p>'))
 assert.doesNotMatch(html,/>MujerBlack<|href=|Comprar en Whop/);assert.match(html,/<h2[^>]+class="[^"]*uppercase[^"]*">Ficha de muestra 0<\/h2>/);assert.equal((html.match(/Foto pendiente/g)||[]).length,5)
})
test('catalog card category change preserves server-authorized one-product general checkout gate',()=>{
 const html=render(React.createElement(cards,{productos:items,comprasGenerales:true,checkoutProductIds:[items[0].id]}))
 assert.doesNotMatch(html,/href="https:\/\/whop/);assert.equal((html.match(/>Comprar en Whop</g)||[]).length,1)
 assert.equal((html.match(/>Compra no disponible</g)||[]).length,4);assert.match(html,/>Carteras</)
})
test('manual public cards and personal cards uppercase visually without altering names or administrator form',()=>{
 const scr=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8')
 const manual=scr('src/components/reto-catalogo/RetoCatalogoCompartido.tsx')
 const personal=scr('src/app/catalogo/[alias]/page.tsx')
 assert.match(manual,/admin\?'mt-2 break-words text-lg font-semibold leading-tight sm:text-xl':'mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg'\}\>\{producto.nombre\}/)
 assert.match(manual,/id="reto-detalle-nombre" className="break-words text-2xl font-semibold uppercase">\{producto.nombre\}/)
 assert.match(personal,/<h3 className="[^"]*uppercase[^"]*">\{p.nombre\}/)
 assert.doesNotMatch(manual+personal,/\.toUpperCase\(/)
})
