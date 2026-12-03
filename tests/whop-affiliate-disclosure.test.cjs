/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
function load(file,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports.default}
const p={id:'prod_fixture',nombre:'Producto sintético',precioARS:'1000',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/fixture'},url=p.productoUrl+'?a=fixture'
const W=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':{formatearARS:x=>x,enlaceProductoWhop:x=>x===p.productoUrl,fotoCatalogoPublica:()=>null,WHOP_MIRROR_CATEGORY_LABELS:{carteras:'Carteras'}}})
const M=load('src/components/reto-catalogo/ManualNativeMirrorCards.tsx',{'./WhopMirrorCards':{default:W},'@/lib/whop-personal-native-links':{nativeProductLink:x=>x===url}})
const disclosure=/Compra segura\. El envío puede tener un costo adicional\./
test('personal purchase and possible shipping notice adjacent to buy button only',()=>{
 const html=render(React.createElement(W,{productos:[p],checkoutAlias:'maria',checkoutProductIds:[p.id]}))
 assert.match(html,/<\/button><p[^>]*>Compra segura\. El envío puede tener un costo adicional\./);assert.match(html,disclosure);assert.doesNotMatch(html,/La socia puede recibir una comisión|Compra en Whop a través de MujerBlack/)
 for(const props of [{productos:[p]},{productos:[p],comprasGenerales:true},{productos:[p],checkoutAlias:'maria',checkoutProductIds:[]}])assert.doesNotMatch(render(React.createElement(W,props)),disclosure)
})
test('manual reviewed original links keep the same purchase and possible shipping notice adjacent to link',()=>{
 const html=render(React.createElement(M,{productos:[p],enlaces:{[p.id]:url}}))
 assert.match(html,/<\/a><p[^>]*>Compra segura\. El envío puede tener un costo adicional\./);assert.match(html,disclosure);assert.match(html,/rel="noopener noreferrer sponsored"/);assert.doesNotMatch(html,/La socia puede recibir una comisión|Compra en Whop a través de MujerBlack/);assert.match(html,/href="https:\/\/whop\.com\/mujerblack\/fixture\?a=fixture"/)
 assert.doesNotMatch(render(React.createElement(M,{productos:[p],enlaces:{}})),disclosure)
})
