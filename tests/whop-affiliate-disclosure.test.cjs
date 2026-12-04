/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
function load(file,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports.default}
const p={id:'prod_fixture',nombre:'Producto sintético',precioARS:'1000',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/fixture'},url=p.productoUrl+'?a=fixture'
const W=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':{formatearARS:x=>x,enlaceProductoWhop:x=>x===p.productoUrl,fotoCatalogoPublica:()=>null,WHOP_MIRROR_CATEGORY_LABELS:{carteras:'Carteras'}}})
const M=load('src/components/reto-catalogo/ManualNativeMirrorCards.tsx',{'./WhopMirrorCards':{default:W},'@/lib/whop-personal-native-links':{nativeProductLink:x=>x===url}})
const repetitive=/ENVÍO NO INCLUIDO|El envío no está incluido|Confirmá el costo antes de comprar|Envío gratis|sd-catalog-envio-producto/
test('all product cards have no repeated shipping text and preserve individual purchase controls',()=>{
 for(const props of [{productos:[p]},{productos:[p],comprasGenerales:true,checkoutProductIds:[p.id]},{productos:[p],comprasGenerales:true,checkoutProductIds:[]},{productos:[p],checkoutAlias:'maria',checkoutProductIds:[]},{productos:[p],checkoutAlias:'maria',checkoutProductIds:[p.id]}]){
  const html=render(React.createElement(W,props));assert.doesNotMatch(html,repetitive);assert.doesNotMatch(html,/La socia puede recibir una comisión|Compra en Whop a través de MujerBlack|href="https:\/\/whop/)
  if(props.checkoutProductIds?.length&&!props.comprasGenerales)assert.match(html,/<div[^>]*aria-busy="false"><button[^>]*>Comprar<\/button>/)
  if(props.comprasGenerales){if(props.checkoutProductIds?.length)assert.match(html,/>Comprar en Whop<\/button>/);else assert.match(html,/Compra no disponible/)}
 }
})
test('legacy manual reviewed links still never emit a native fallback or repeated shipping label',()=>{
 for(const enlaces of [{[p.id]:url},{}]){
  const html=render(React.createElement(M,{productos:[p],enlaces}));assert.doesNotMatch(html,repetitive);assert.doesNotMatch(html,/href=|Comprar en Whop|La socia puede recibir una comisión/);assert.match(html,/Compra no disponible/)
 }
})
test('both catalogs contain exactly one low-key shipping note above collection; no duplicated manual or modal notice',()=>{
 const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
 for(const path of ['src/app/catalogo/RetoCatalogoPublico.tsx','src/app/catalogo/[alias]/page.tsx']){
  const s=read(path);assert.match(s,/<aside aria-label="Información de envío" className="sd-catalog-envio-aviso"/);assert.equal((s.match(/El envío no está incluido\. Confirmá el costo antes de comprar\./g)||[]).length,1);assert.equal((s.match(/Cada compra es individual, de un producto por vez\./g)||[]).length,1);assert.ok(s.indexOf('sd-catalog-envio-aviso')<s.indexOf('className="sd-catalog-shop"'));assert.doesNotMatch(s,/ENVÍO NO INCLUIDO|Envío gratis|sd-catalog-envio-producto|costo de envío antes de comprar/)
 }
 for(const file of ['src/components/reto-catalogo/RetoCatalogoCompartido.tsx','src/components/reto-catalogo/WhopMirrorCards.tsx'])assert.doesNotMatch(read(file),repetitive)
 const css=read('src/app/catalogo/catalogo-general.css');assert.match(css,/\.sd-catalog-envio-aviso\s*\{[^}]*padding: 10px 13px; border: 1px solid/);assert.match(css,/\.sd-catalog-envio-aviso p\s*\{[^}]*font-size: 13px[^}]*overflow-wrap: anywhere/);assert.match(css,/\.sd-catalog-envio-aviso\s*\{[^}]*padding: 10px 11px/);assert.doesNotMatch(css,/sd-catalog-envio-producto|sd-catalog-envio-detalle/)
})

test('personal catalog explains the limited delivery purpose before the purchase grid',()=>{
 const file=fs.readFileSync(path.join(__dirname,'..','src/app/catalogo/[alias]/page.tsx'),'utf8')
 const notice='Tu vendedora podrá consultar tus datos de contacto y envío solo para coordinar tu pedido, no para promociones.'
 assert.equal(file.split(notice).length-1,1)
 assert.ok(file.indexOf(notice)<file.indexOf('className="sd-catalog-shop"'))
})
