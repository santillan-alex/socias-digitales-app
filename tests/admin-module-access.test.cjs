/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(file,deps={},env={}){
 const m={exports:{}},source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
 new Function('require','module','exports','fetch',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,env.fetch)
 return m.exports
}
const d=load('src/lib/admin-module-access.ts'),audiences=overrides=>({academy:true,desafio:true,reto_diciembre:false,farmasi:true,gratuito:false,afiliadas:false,...overrides})
const matriz=(version=0,gratis=false)=>({version,modules:[
 {id:'calendar',label:'Calendario',audiences:audiences({gratuito:gratis}),editableAudiences:['academy','desafio','farmasi','reto_diciembre','gratuito'],estado:'configurable'},
 {id:'class_materials',label:'Material de clases',audiences:audiences({afiliadas:null}),editableAudiences:[],estado:'pendiente'},
]})
test('matriz DTO exacta valida claves y tipos sin afirmar desconocidos o habilitar celdas fijas',()=>{
 assert.equal(d.isModuleAccessMatrix(matriz()),true)
 for(const alter of [
  x=>x.version=-1,
  x=>x.modules.push(x.modules[0]),
  x=>x.modules[0].audiences.gratuito='true',
  x=>x.modules[0].audiences.gratuito=null,
  x=>delete x.modules[0].audiences.farmasi,
  x=>x.modules[0].editableAudiences.push('academy'),
  x=>x.modules[1].editableAudiences=['academy'],
  x=>x.modules[0].extra='dato inesperado',
 ]){const x=matriz();alter(x);assert.equal(d.isModuleAccessMatrix(x),false)}
})
const nodes=n=>n&&typeof n==='object'?[n,...React.Children.toArray(n.props?.children).flatMap(nodes)]:[]
const by=(tree,p)=>{const n=nodes(tree).find(p);assert.ok(n,'control ausente');return n}
const text=n=>React.Children.toArray(n.props?.children).filter(x=>typeof x==='string').join('')
function harness(queue){
 const states=[],refs=[],effects=[],calls=[];let si=0,ri=0
 const hooks={useState(value){const i=si++;if(!(i in states))states[i]=value;return[states[i],fn=>states[i]=typeof fn==='function'?fn(states[i]):fn]},useRef(value){const i=ri++;return refs[i]??={current:value}},useEffect(effect){effects.push(effect)}}
 const Comp=load('src/app/admin/modulos-accesos/GestionModulos.tsx',{react:hooks,'@/lib/admin-module-access':d},{fetch:async(url,opts)=>{
  calls.push({url,opts});const next=queue.shift();if(next instanceof Error)throw next;if(next===undefined)throw Error('unexpected request');return next instanceof Response?next:Response.json(next)
 }}).default
 const render=()=>{si=0;ri=0;effects.length=0;return Comp()}
 const start=()=>{render();return effects[0]()}
 return{render,start,calls}
}
const tick=()=>new Promise(r=>setTimeout(r,0))
async function settle(){await tick();await tick()}
const button=(h,label)=>by(h.render(),n=>n.type==='button'&&text(n)===label)
const cell=(h,label)=>by(h.render(),n=>n.type==='input'&&n.props['aria-label']===label)
const html=h=>renderToStaticMarkup(h.render())
test('casillas independientes muestran edición real y bloquean reglas fijas; guardado explícito + lectura nueva',async()=>{
 const h=harness([matriz(),matriz(1,true),matriz(1,true)])
 assert.match(html(h),/Comprobando/);assert.equal(nodes(h.render()).filter(n=>n.type==='input').length,0)
 const dispose=h.start();await settle()
 for(const label of Object.values(d.MODULE_ACCESS_LABELS))assert.ok(html(h).includes(label))
 assert.ok(html(h).includes('Pendiente de integración'));assert.ok(html(h).includes('Según permiso individual o sin comprobar'))
 assert.ok(html(h).includes('eventos publicados y asignados al tipo de socia'))
 assert.equal(cell(h,'Material de clases: Socias Academy').props.disabled,true)
 assert.equal(cell(h,'Calendario: Gratis').props.checked,false)
 cell(h,'Calendario: Gratis').props.onChange({target:{checked:true}})
 assert.equal(h.calls.length,1);assert.ok(html(h).includes('Sin guardar'));assert.equal(cell(h,'Calendario: Reto Diciembre').props.disabled,true)
 const guardar=button(h,'Guardar cambio').props.onClick;guardar();guardar();await settle()
 assert.equal(h.calls.length,3)
 assert.equal(h.calls[1].opts.method,'PUT');assert.deepEqual(JSON.parse(h.calls[1].opts.body),{version:0,moduleId:'calendar',audience:'gratuito',enabled:true})
 assert.equal(h.calls[2].opts.method,undefined);assert.equal(h.calls[2].opts.cache,'no-store')
 assert.ok(html(h).includes('Cambio guardado y confirmado'));assert.ok(!html(h).includes('Sin guardar'));assert.equal(cell(h,'Calendario: Gratis').props.checked,true);assert.equal(cell(h,'Calendario: Reto Diciembre').props.checked,false)
 dispose()
})
test('conflicto bloquea el reintento ciego y mantiene borrador; lectura puede verificar valor actual o permitir reintento consciente',async()=>{
 const h=harness([matriz(),Response.json({error:'conflicto'},{status:409}),matriz(2,false),matriz(3,true),matriz(3,true)])
 const dispose=h.start();await settle()
 cell(h,'Calendario: Gratis').props.onChange({target:{checked:true}})
 button(h,'Guardar cambio').props.onClick();await settle()
 assert.match(html(h),/Los permisos cambiaron/);assert.ok(!html(h).includes('Cambio guardado y confirmado'));assert.equal(button(h,'Guardar cambio').props.disabled,true);assert.equal(h.calls.length,2)
 button(h,'Reintentar lectura').props.onClick();await settle();assert.equal(button(h,'Guardar cambio').props.disabled,false);assert.ok(html(h).includes('Sin guardar'))
 button(h,'Guardar cambio').props.onClick();await settle();assert.equal(JSON.parse(h.calls[3].opts.body).version,2);assert.match(html(h),/Cambio guardado y confirmado/)
 dispose()
})
test('PUT correcto pero nueva consulta fallida no anuncia éxito; nueva lectura coincide sin atribuir la escritura',async()=>{
 const h=harness([matriz(),matriz(1,true),Error('read failed'),matriz(2,true)])
 const dispose=h.start();await settle();cell(h,'Calendario: Gratis').props.onChange({target:{checked:true}});button(h,'Guardar cambio').props.onClick();await settle()
 assert.match(html(h),/No pudimos confirmar el guardado/);assert.ok(!html(h).includes('Cambio guardado y confirmado'))
 assert.equal(button(h,'Guardar cambio').props.disabled,true)
 button(h,'Reintentar lectura').props.onClick();await settle()
 assert.match(html(h),/La lectura actual coincide/);assert.ok(!html(h).includes('Cambio guardado y confirmado'));assert.equal(cell(h,'Calendario: Gratis').props.checked,true);assert.equal(h.calls.filter(c=>c.opts.method==='PUT').length,1)
 dispose()
})
test('lectura fallida no inventa permisos; recuperar y descartar un cambio no escribe',async()=>{
 const h=harness([Response.json({error:'unavailable'},{status:503}),matriz()])
 const dispose=h.start();await settle();assert.match(html(h),/No pudimos comprobar/);assert.equal(nodes(h.render()).filter(n=>n.type==='input').length,0)
 button(h,'Reintentar lectura').props.onClick();await settle();cell(h,'Calendario: Reto Diciembre').props.onChange({target:{checked:true}});button(h,'Descartar').props.onClick()
 assert.equal(cell(h,'Calendario: Reto Diciembre').props.checked,false);assert.equal(h.calls.length,2);assert.ok(!html(h).includes('Sin guardar'))
 dispose()
})
test('ruta administrativa exige admin; no entrega matriz ni datos personales al navegador antes de autorizar',async()=>{
 const p=load('src/app/admin/modulos-accesos/page.tsx',{'next/navigation':{redirect:x=>{throw Error(x)}},'@/lib/admin-auth':{autorizarAdmin:async()=>({error:{status:403}})},'./GestionModulos':{default:()=>null}}).default
 await assert.rejects(p(),/\/inicio/)
 const q=load('src/app/admin/modulos-accesos/page.tsx',{'next/navigation':{redirect:x=>{throw Error(x)}},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:'fixture'}})},'./GestionModulos':{default:()=>null}}).default
 assert.deepEqual((await q()).props,{})
})
