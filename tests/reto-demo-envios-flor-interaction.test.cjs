const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const data=load('src/lib/pedidos-datos-envio-ui.ts'),ui=load('src/lib/pedidos-seguimiento-ui.ts',{'./pedidos-datos-envio-ui':data}),Form=load('src/components/pedidos/DatosEnvioForm.tsx',{'@/lib/pedidos-datos-envio-ui':data}),Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui})
const values=[];let index=0
const hooks={useState:v=>{const i=index++;if(!(i in values))values[i]=typeof v==='function'?v():v;return [values[i],nv=>{values[i]=typeof nv==='function'?nv(values[i]):nv}]}}
const Demo=load('src/components/pedidos/DemoEnviosFlor.tsx',{react:hooks,'./DatosEnvioForm':Form,'./EstadoPedido':Badge,'@/lib/pedidos-datos-envio-ui':data}).default
const render=()=>{index=0;return Demo()},html=x=>renderToStaticMarkup(x)
function all(n,fn){if(Array.isArray(n))return n.flatMap(v=>all(v,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...all(n.props.children,fn)]}
const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='string'?n:n?.props?text(n.props.children):''
const button=(tree,label)=>all(tree,n=>n.type==='button'&&text(n.props.children)===label)[0]
const click=(label)=>{const b=button(tree,label);assert(b, label);b.props.onClick();tree=render();}
global.fetch=()=>{throw new Error('No network permitted in demo')}
let tree=render();assert.match(html(tree),/Demostración · datos ficticios/);click('Completar datos de envío');assert.match(html(tree),/DNI/);assert.equal(button(tree,'Enviar datos y comprobante a Flor').props.disabled,true)
click('Usar datos de ejemplo');assert.equal(button(tree,'Enviar datos y comprobante a Flor').props.disabled,true)
const filePicker=all(tree,n=>n.type==='input'&&n.props.type==='file')[0];filePicker.props.onChange({currentTarget:{files:[new File(['wrong'],'bad.exe',{type:'application/octet-stream'})]}});tree=render();assert.match(html(tree),/Usá PDF/)
click('Usar comprobante de ejemplo');assert.equal(button(tree,'Enviar datos y comprobante a Flor').props.disabled,false);click('Enviar datos y comprobante a Flor');assert.match(html(tree),/listo para revisión por Flor/);click('Ver cómo le aparece a Flor →');assert.match(html(tree),/comprobante pendiente de revisión/);assert.equal(button(tree,'Guardar seguimiento').props.disabled,true)
click('Ver datos de envío');assert.match(html(tree),/12345678/);click('Ver comprobante de envío ↗');assert.match(html(tree),/Documento de muestra/);click('Cerrar comprobante');const select=all(tree,n=>n.type==='select')[0];select.props.onChange({currentTarget:{value:'preparando'}});tree=render();assert.equal(button(tree,'Guardar seguimiento').props.disabled,true)
const check=all(tree,n=>n.type==='input'&&n.props.type==='checkbox')[0];check.props.onChange({currentTarget:{checked:true}});tree=render();assert.equal(button(tree,'Guardar seguimiento').props.disabled,false);click('Guardar seguimiento');assert.match(html(tree),/Pedido en preparación/);click('Volver a la vista alumna →');assert.match(html(tree),/Flor revisó el envío · pedido en preparación/);click('Reiniciar demo ↺');assert.match(html(tree),/Faltan los datos de envío/);assert.doesNotMatch(html(tree),/12345678|comprobante-ejemplo.pdf/)
console.log('PASS: student -> actual form -> validation -> sample PDF -> Flor review -> select Preparing -> return student -> reset; no network')
