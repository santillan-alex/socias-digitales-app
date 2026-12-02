/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server'),path=require('node:path')
const source=fs.readFileSync(path.resolve(__dirname,'../src/app/catalogo/RetoCatalogoPublico.tsx'),'utf8'),m={exports:{}}
const Image=({priority:_p,...props})=>React.createElement('img',props)
const deps={'./catalogo-general.css':{},'next/image':{default:Image},'@/components/reto-catalogo/WhopMirrorCards':{default:({productos})=>React.createElement('div',null,productos.map(p=>p.nombre).join(','))},'@/lib/whop-public-catalog':{EMPTY_MIRROR:{estado:'lista',productos:[],consultadoEn:null},esMirrorPublico:()=>true,filtrarEspejoWhop:p=>p},'@/components/reto-catalogo/RetoCatalogoCompartido':{botonReto:'fixture-btn',FiltrosReto:()=>React.createElement('div',null,'Filtros'),TarjetaProductoReto:({producto})=>React.createElement('article',null,producto.nombre)},'@/lib/reto-catalogo':{filtrarCatalogoReto:p=>p,esCatalogoPublicoReto:()=>true,reconciliarDetalleReto:()=>({})}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports)
const Component=m.exports.default,markup=(inicial,espejoInicial)=>render(React.createElement(Component,{inicial,espejoInicial,urlCompartir:'https://example.invalid'}))
test('Christmas hero reuses approved editorial image and existing product anchor, without promising stock or delivery',()=>{
 const html=markup({estado:'lista',productos:[{id:'manual',nombre:'Ficha de muestra'}]},{estado:'lista',productos:[{id:'mirror',nombre:'Producto espejo'}],consultadoEn:null});assert.match(html,/Navidad · Edición diciembre/);assert.match(html,/Regalos que/);assert.match(html,/src="\/art\/reto-diciembre-editorial.webp"/);assert.match(html,/Imagen de ambientación ilustrativa/);assert.match(html,/href="#productos-reto"/);assert.match(html,/id="productos-reto"/);assert.match(html,/Ficha de muestra/);assert.match(html,/Producto espejo/);assert.doesNotMatch(html,/envío garantizado|stock asegurado|entrega antes/i)
})
test('Christmas hero preserves unavailable catalogue state and does not offer dead product anchor',()=>{
 const html=markup({estado:'error',mensaje:'No pudimos cargar'},{estado:'error',productos:[],consultadoEn:null});assert.match(html,/Catálogo no disponible/);assert.match(html,/Reintentar/);assert.doesNotMatch(html,/href="#productos-reto"/)
})

test('microinteractions stay scoped and respect reduced motion without artificial delays',()=>{
 const css=fs.readFileSync(path.resolve(__dirname,'../src/app/catalogo/catalogo-general.css'),'utf8');assert.match(source,/data-catalogo-general="true"/);assert.match(css,/prefers-reduced-motion: no-preference/);assert.match(css,/prefers-reduced-motion: reduce/);assert.match(css,/transition: none !important/);assert.match(css,/hover: hover\) and \(pointer: fine/);assert.doesNotMatch(css,/animation-duration|@keyframes|transition-delay|\.scale-\[/)
})

test('Christmas design includes original decorative gifts and a scoped festive category palette without representing merchandise',()=>{
 const html=markup({estado:'lista',productos:[]},{estado:'lista',productos:[],consultadoEn:null});assert.match(html,/sd-holiday-gifts/);assert.match(html,/<svg aria-hidden="true" focusable="false" viewBox="0 0 520 178"/);assert.match(html,/id="navidad-papel"/);assert.match(html,/Imagen de ambientación ilustrativa/);const css=fs.readFileSync(path.resolve(__dirname,'../src/app/catalogo/catalogo-general.css'),'utf8');assert.match(css,/background: #7c1d2a !important/);assert.match(css,/sd-holiday-figure/);assert.doesNotMatch(html,/envoltorio incluido|regalos incluidos|pack de regalo/i)
})
