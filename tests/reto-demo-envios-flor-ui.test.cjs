/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const data=load('src/lib/pedidos-datos-envio-ui.ts'),ui=load('src/lib/pedidos-seguimiento-ui.ts',{'./pedidos-datos-envio-ui':data}),Form=load('src/components/pedidos/DatosEnvioForm.tsx',{'@/lib/pedidos-datos-envio-ui':data}),Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui})
function nodes(n,fn){if(Array.isArray(n))return n.flatMap(v=>nodes(v,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...nodes(n.props.children,fn)]}
const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='string'?n:n?.props?text(n.props.children):''
const button=(tree,label)=>nodes(tree,n=>n.type==='button'&&text(n.props.children)===label)[0]
const html=x=>renderToStaticMarkup(x),settle=async()=>{for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r))}
function harness(role,initial){
 const values=[],refs=[];let index=0,rc=0
 const hooks={useState:v=>{const i=index++;if(!(i in values))values[i]=typeof v==='function'?v():v;return [values[i],nv=>{values[i]=typeof nv==='function'?nv(values[i]):nv}]},useRef:v=>refs[rc++]??(refs[rc-1]={current:v})}
 const module=load('src/components/pedidos/DemoEnviosFlor.tsx',{react:hooks,'./DatosEnvioForm':Form,'./EstadoPedido':Badge,'@/lib/pedidos-datos-envio-ui':data})
 const render=()=>{index=rc=0;return module.default({role,initial})}
 return {render,leerEstadoDemo:module.leerEstadoDemo}
}
const reply=(d,status=200)=>({ok:status>=200&&status<300,status,json:async()=>d})
test('separate authorized demo views share only demo state/revision, never recipient input, attachment metadata or actual sales; retry and reset',async()=>{
 const original=global.fetch,calls=[];let estado='recibido',revision=0,role='alumna',deny=false
 const student=harness('alumna',{estado,revision}),admin=harness('admin',{estado,revision})
 global.fetch=async(url,opts)=>{
  calls.push({url,opts,role});assert.equal(url,'/api/reto-diciembre/demo-envios');assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store')
  if(deny)return reply({},403)
  if(opts.method==='GET')return reply({estado,revision,role})
  const payload=JSON.parse(opts.body);assert.deepEqual(Object.keys(payload).sort(),['action','revision'])
  if(payload.revision!==revision)return reply({},409)
  if(payload.action==='informar'&&role==='alumna'&&estado==='recibido')estado='envio_pago_informado'
  else if(payload.action==='preparar'&&role==='admin'&&estado==='envio_pago_informado')estado='preparando'
  else if(payload.action==='reset')estado='recibido'
  else return reply({},403)
  revision++;return reply({estado,revision,role})
 }
 async function click(h,tree,label){const b=button(tree,label);assert(b,label);b.props.onClick();await settle();return h.render()}
 try{
  let s=student.render(),a=admin.render();assert.match(html(s),/Demostración · datos ficticios/);assert.doesNotMatch(html(s),/02 · Panel de Flor/);assert.match(html(a),/esperando datos y comprobante/);assert.doesNotMatch(html(a),/Completar datos de envío/)
  s=await click(student,s,'Completar datos de envío');assert.match(html(s),/DNI/);assert.equal(button(s,'Enviar datos y comprobante a Flor').props.disabled,true)
  s=await click(student,s,'Usar datos de ejemplo');const form=nodes(s,n=>n.type===Form.default)[0];form.props.onChange({...form.props.valor,nombre:'Nombre local simulado',email:'local-only@example.invalid'});s=student.render();assert.equal(button(s,'Enviar datos y comprobante a Flor').props.disabled,true)
  let picker=nodes(s,n=>n.type==='input'&&n.props.type==='file')[0];picker.props.onChange({currentTarget:{files:[new File(['bad'],'invalid.exe',{type:'application/octet-stream'})]}});s=student.render();assert.match(html(s),/Usá PDF/);assert.equal(button(s,'Enviar datos y comprobante a Flor').props.disabled,true)
  picker=nodes(s,n=>n.type==='input'&&n.props.type==='file')[0];picker.props.onChange({currentTarget:{files:[new File(['local-bytes'],'local-only.pdf',{type:'application/pdf'})]}});s=student.render();assert.match(html(s),/local-only.pdf/);assert.equal(button(s,'Enviar datos y comprobante a Flor').props.disabled,false)
  s=await click(student,s,'Enviar datos y comprobante a Flor');assert.match(html(s),/listo para revisión por Flor/);assert.doesNotMatch(html(s),/local-only/);assert.equal(calls.length,1)
  role='admin';a=await click(admin,a,'Actualizar demo');assert.match(html(a),/comprobante pendiente de revisión/);assert.equal(button(a,'Guardar seguimiento').props.disabled,true)
  a=await click(admin,a,'Ver datos de envío');assert.match(html(a),/Ana Ejemplo/);assert.doesNotMatch(html(a),/Nombre local simulado|local-only/)
  a=await click(admin,a,'Ver comprobante de envío ↗');assert.match(html(a),/comprobante-ejemplo.pdf/);assert.match(html(a),/Documento de muestra/);a=await click(admin,a,'Cerrar comprobante')
  let select=nodes(a,n=>n.type==='select')[0];select.props.onChange({currentTarget:{value:'preparando'}});a=admin.render();assert.equal(button(a,'Guardar seguimiento').props.disabled,true)
  let check=nodes(a,n=>n.type==='input'&&n.props.type==='checkbox')[0];check.props.onChange({currentTarget:{checked:true}});a=admin.render();assert.equal(button(a,'Guardar seguimiento').props.disabled,false)
  a=await click(admin,a,'Guardar seguimiento');assert.match(html(a),/Pedido en preparación/)
  role='alumna';s=await click(student,s,'Actualizar demo');assert.match(html(s),/Flor revisó el envío · pedido en preparación/)
  // Admin resets while student has older state: CAS forces explicit refresh.
  role='admin';a=await click(admin,a,'Reiniciar demo ↺');assert.match(html(a),/esperando datos y comprobante/)
  role='alumna';s=await click(student,s,'Reiniciar demo ↺');assert.match(html(s),/La demostración cambió/);assert.equal(button(s,'Reiniciar demo ↺').props.disabled,true)
  s=await click(student,s,'Actualizar demo');assert.match(html(s),/Faltan los datos de envío/);assert.doesNotMatch(html(s),/local-only|comprobante-ejemplo.pdf/)
  assert.deepEqual(calls.filter(c=>c.opts.method==='POST').map(c=>[c.role,JSON.parse(c.opts.body)]),[['alumna',{action:'informar',revision:0}],['admin',{action:'preparar',revision:1}],['admin',{action:'reset',revision:2}],['alumna',{action:'reset',revision:2}]])
  deny=true;s=await click(student,s,'Actualizar demo');assert.match(html(s),/No pudimos comprobar tu acceso/);assert.doesNotMatch(html(s),/Mis ventas|Reiniciar demo/)
 }finally{global.fetch=original}
})
test('demo DTO validates fixed role, exact state/revision and rejects additional metadata',()=>{
 const h=harness('admin',{estado:'recibido',revision:0})
 assert.deepEqual(h.leerEstadoDemo({estado:'recibido',revision:0,role:'admin'},'admin'),{estado:'recibido',revision:0})
 for(const v of [null,{estado:'enviado',revision:1,role:'admin'},{estado:'recibido',revision:-1,role:'admin'},{estado:'recibido',revision:1,role:'alumna'},{estado:'recibido',revision:1,role:'admin',nombre:'private'}])assert.equal(h.leerEstadoDemo(v,'admin'),null)
})
