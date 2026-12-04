/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
function load(file,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports.default}
const p={id:'prod_fixture',nombre:'Producto sintético',precioARS:'1000',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/fixture'},url=p.productoUrl+'?a=fixture'
const W=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':{formatearARS:x=>x,enlaceProductoWhop:x=>x===p.productoUrl,fotoCatalogoPublica:()=>null,WHOP_MIRROR_CATEGORY_LABELS:{carteras:'Carteras'}}})
const M=load('src/components/reto-catalogo/ManualNativeMirrorCards.tsx',{'./WhopMirrorCards':{default:W},'@/lib/whop-personal-native-links':{nativeProductLink:x=>x===url}})
const disclosure=/<div class="sd-catalog-envio-producto"><strong>ENVÍO NO INCLUIDO<\/strong><\/div>/
test('personal and general cards display the compact shipping label before existing purchase controls, including read-only cards',()=>{
 for(const props of [{productos:[p]},{productos:[p],comprasGenerales:true},{productos:[p],checkoutAlias:'maria',checkoutProductIds:[]},{productos:[p],checkoutAlias:'maria',checkoutProductIds:[p.id]}]){
  const html=render(React.createElement(W,props));assert.match(html,disclosure);assert.doesNotMatch(html,/Confirmá el costo antes de comprar|Envío gratis/);assert.equal((html.match(/ENVÍO NO INCLUIDO/g)||[]).length,1);assert.doesNotMatch(html,/La socia puede recibir una comisión|Compra en Whop a través de MujerBlack/)
  if(props.checkoutProductIds?.length){assert.match(html,/<\/div><div[^>]*aria-busy="false"><button[^>]*>Comprar<\/button>/);assert.ok(html.indexOf('ENVÍO NO INCLUIDO')<html.indexOf('>Comprar</button>'))}
  if(props.comprasGenerales){assert.match(html,/href="https:\/\/whop\.com\/mujerblack\/fixture" target="_blank" rel="noopener noreferrer"/);assert.ok(html.indexOf('ENVÍO NO INCLUIDO')<html.indexOf('>Comprar en Whop</a>'))}
 }
})
test('manual reviewed original links remain exact and preceded by shipping warning; missing links stay unavailable',()=>{
 const html=render(React.createElement(M,{productos:[p],enlaces:{[p.id]:url}}))
 assert.match(html,disclosure);assert.doesNotMatch(html,/Confirmá el costo antes de comprar|Envío gratis/);assert.equal((html.match(/ENVÍO NO INCLUIDO/g)||[]).length,1);assert.ok(html.indexOf('ENVÍO NO INCLUIDO')<html.indexOf('>Comprar en Whop</a>'));assert.match(html,/rel="noopener noreferrer sponsored"/);assert.match(html,/target="_blank"/);assert.doesNotMatch(html,/La socia puede recibir una comisión|Compra en Whop a través de MujerBlack/);assert.match(html,/href="https:\/\/whop\.com\/mujerblack\/fixture\?a=fixture"/)
 const missing=render(React.createElement(M,{productos:[p],enlaces:{}}));assert.match(missing,disclosure);assert.match(missing,/Sin enlace de compra/);assert.doesNotMatch(missing,/href=/)
})
test('both catalogs show explicit top warning, manual public detail/cards carry same disclosure, and CSS is mobile-friendly',()=>{
 const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
 for(const path of ['src/app/catalogo/RetoCatalogoPublico.tsx','src/app/catalogo/[alias]/page.tsx']){
  const s=read(path);assert.match(s,/<aside aria-label="Información de envío" className="sd-catalog-envio-aviso"/);assert.match(s,/El envío no está incluido en el precio\. Whop puede mostrar “Envío gratis”, pero el costo de envío debe confirmarse antes de comprar\./);assert.ok(s.indexOf('sd-catalog-envio-aviso')<s.indexOf('className="sd-catalog-shop"'))
 }
 const shared=read('src/components/reto-catalogo/RetoCatalogoCompartido.tsx');assert.match(shared,/!admin&&<div className="sd-catalog-envio-producto"/);assert.equal((shared.match(/ENVÍO NO INCLUIDO/g)||[]).length,2);assert.match(shared,/<div className="sd-catalog-envio-detalle"><strong>ENVÍO NO INCLUIDO<\/strong><p>Confirmá el costo antes de comprar/);assert.match(shared,/<div className="sd-catalog-envio-producto"><strong>ENVÍO NO INCLUIDO<\/strong><\/div>/)
 const css=read('src/app/catalogo/catalogo-general.css');assert.match(css,/\.sd-catalog-envio-aviso strong\s*\{[^}]*800 18px/);assert.match(css,/\.sd-catalog-envio-producto strong\s*\{[^}]*800 13px/);assert.match(css,/\.sd-catalog-envio-producto\s*\{[^}]*max-width: 100%[^}]*padding: 5px 8px/);assert.match(css,/\.sd-catalog-envio-producto strong\s*\{[^}]*font-size: 12px/);assert.match(css,/\.sd-catalog-envio-detalle p\s*\{[^}]*overflow-wrap: anywhere/)
})
