/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(file,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,...Object.values(globals));return m.exports}
function nodes(t,test){return Array.isArray(t)?t.flatMap(x=>nodes(x,test)):!t||!t.props?[]:[...(test(t)?[t]:[]),...nodes(t.props.children,test)]}
function text(t){return Array.isArray(t)?t.map(text).join(''):typeof t==='string'||typeof t==='number'?String(t):t?.props?text(t.props.children):''}
function find(t,type,label){return nodes(t,n=>n.type===type&&(!label||text(n)===label||n.props.type===label))[0]}
function html(t){return renderToStaticMarkup(t)}
function hooks(){const states=[],refs=[];let i=0,j=0;const mock={useState:v=>{const n=i++;if(!(n in states))states[n]=typeof v==='function'?v():v;return[states[n],nv=>{states[n]=typeof nv==='function'?nv(states[n]):nv}]},useRef:v=>refs[j++]??(refs[j-1]={current:v})};return{mock,reset:()=>{i=j=0}}}
const bienvenida='00000000-0000-4000-8000-000000000001',envios='00000000-0000-4000-8000-000000000002'
const file=(name='envios.mp4')=>new File([new Uint8Array([0,0,0,24,102,116,121,112])],name,{type:'video/mp4'})
const resp=(json,status=200)=>({ok:status>=200&&status<300,json:async()=>json})
function uploader(props,opts={}){
 const state=hooks(),calls=[],locks=[],confirmed=[];let failed=false,paused
 let input={...props,onBloqueo:v=>locks.push(v),onUploaded:v=>confirmed.push(v)}
 const Comp=load('src/app/admin/reto-diciembre/RetoUpload.tsx',{react:state.mock,'@/lib/class-management':{validarVideo:(n,b)=>String(n).endsWith('.mp4')&&b>0}},{
 fetch:async(url,request)=>{
   if(request.method==='PUT'){calls.push(['PUT',url,request.body.size]);return resp({},opts.failPart&&!failed?(failed=true,502):200)}
   const p=JSON.parse(request.body);calls.push([p.action,p])
   if(p.action==='iniciar')return resp({token:'opaque-test-session',partSize:4})
   if(p.action==='parte')return resp({url:'https://example.invalid/part-'+p.numero})
   if(p.action==='cancelar')return resp({ok:true})
   if(p.action==='finalizar'){
    if(opts.pauseFinal){await new Promise(r=>{paused=r})}
    if(opts.failFinal&&!failed){failed=true;return resp({error:'No se confirmó'},502)}
    return resp({ok:true,claseId:input.claseId,titulo:input.titulo,activo:opts.activo===true,tieneVideo:true,...opts.result})
   }
 }}).default
 return {render:()=>{state.reset();return Comp(input)},change:v=>input={...input,...v},calls,locks,confirmed,resume:()=>paused?.(),pick:(t,f=file())=>find(t,'input','file').props.onChange({target:{files:[f]}})}
}
function open(h,t){find(t,'button','Reemplazar este video').props.onClick();return h.render()}
function aprobar(h,t){find(t,'input','checkbox').props.onChange({target:{checked:true}});return h.render()}
test('published welcome is closed by default; a filename alone cannot replace it; confirmation names the exact class and file',async()=>{
 const h=uploader({claseId:bienvenida,titulo:'Bienvenida al Reto',activo:true,tieneVideo:true})
 let t=h.render();assert.match(html(t),/Video privado guardado/);assert.match(html(t),/Reemplazar este video/);assert.equal(find(t,'input','file'),undefined)
 t=open(h,t);h.pick(t);t=h.render();assert.match(html(t),/Elegir MP4 para «Bienvenida al Reto»/);assert.match(html(t),/envios.mp4/);assert.match(html(t),/Entiendo que quedará en borrador/);assert.equal(find(t,'button','Confirmar reemplazo y cargar').props.disabled,true)
 await find(t,'button','Confirmar reemplazo y cargar').props.onClick();assert.equal(h.calls.length,0)
 t=aprobar(h,t);assert.equal(find(t,'button','Confirmar reemplazo y cargar').props.disabled,false)
 await find(t,'button','Confirmar reemplazo y cargar').props.onClick();t=h.render()
 assert.deepEqual(h.calls[0],['iniciar',{action:'iniciar',claseId:bienvenida,nombre:'envios.mp4',bytes:8,tituloConfirmado:'Bienvenida al Reto',confirmarReemplazo:true}])
 assert.equal(h.confirmed[0].claseId,bienvenida);assert.equal(h.confirmed[0].activo,false);assert.match(html(t),/Video guardado en «Bienvenida al Reto». Está en borrador/);assert.equal(h.locks.at(-1),false)
})
test('new Envíos card permits first upload, no replacement consent; previous confirmation does not survive a new file or stale title',async()=>{
 const h=uploader({claseId:envios,titulo:'Envíos',activo:false,tieneVideo:false})
 let t=h.render();assert.match(html(t),/Elegir MP4 para «Envíos»/);h.pick(t);t=h.render();assert.equal(find(t,'input','checkbox'),undefined)
 await find(t,'button','Cargar video de esta clase').props.onClick();assert.deepEqual(h.calls[0],['iniciar',{action:'iniciar',claseId:envios,nombre:'envios.mp4',bytes:8,tituloConfirmado:'Envíos',confirmarReemplazo:false}])
 const existing=uploader({claseId:bienvenida,titulo:'Bienvenida',activo:false,tieneVideo:true});t=open(existing,existing.render());existing.pick(t);t=aprobar(existing,existing.render());existing.pick(t,file('otro.mp4'));t=existing.render();assert.equal(find(t,'input','checkbox').props.checked,false)
 t=aprobar(existing,t);existing.change({titulo:'Clase de inicio'});t=existing.render();assert.match(html(t),/La ficha cambió/);assert.equal(find(t,'button','Confirmar reemplazo y cargar').props.disabled,true);await find(t,'button','Confirmar reemplazo y cargar').props.onClick();assert.equal(existing.calls.length,0)
})
test('multipart interruption preserves exact token and retry starts from missing part; cancellation prior to finalization restores existing class',async()=>{
 const h=uploader({claseId:envios,titulo:'Envíos',activo:false,tieneVideo:false},{failPart:true})
 let t=h.render();h.pick(t);t=h.render();await find(t,'button','Cargar video de esta clase').props.onClick();t=h.render();assert.match(html(t),/Carga interrumpida/);assert.equal(h.locks.at(-1),true);assert.equal(find(t,'input','file').props.disabled,true)
 await find(t,'button','Reintentar carga').props.onClick();assert.equal(h.calls.filter(v=>v[0]==='iniciar').length,1);assert.equal(h.calls.filter(v=>v[0]==='parte'&&v[1].numero===1).length,2);assert.equal(h.confirmed.length,1)
 const cancel=uploader({claseId:envios,titulo:'Envíos',activo:false,tieneVideo:false},{failPart:true});t=cancel.render();cancel.pick(t);t=cancel.render();await find(t,'button','Cargar video de esta clase').props.onClick();t=cancel.render();await find(t,'button','Cancelar').props.onClick();t=cancel.render();assert.equal(cancel.calls.at(-1)[0],'cancelar');assert.match(html(t),/Carga cancelada. No se cambió el video de esta clase/);assert.equal(cancel.confirmed.length,0);assert.equal(cancel.locks.at(-1),false)
})
test('ambiguous finalization retries readback, never uploads parts again, never reports a published retry as draft',async()=>{
 const h=uploader({claseId:envios,titulo:'Envíos',activo:false,tieneVideo:false},{failFinal:true,activo:true})
 let t=h.render();h.pick(t);t=h.render();await find(t,'button','Cargar video de esta clase').props.onClick();t=h.render()
 assert.match(html(t),/Guardado por confirmar/);assert.equal(find(t,'button','Cancelar'),undefined);assert.equal(h.confirmed.length,0);assert.equal(h.locks.at(-1),true);await find(t,'button','Comprobar guardado').props.onClick();t=h.render()
 assert.equal(h.calls.filter(v=>v[0]==='iniciar').length,1);assert.equal(h.calls.filter(v=>v[0]==='PUT').length,2);assert.equal(h.calls.filter(v=>v[0]==='finalizar').length,2)
 assert.match(html(t),/Servidor confirmó el video guardado y publicado en «Envíos»/);assert.doesNotMatch(html(t),/Está en borrador/)
})
test('no success or unlock on unbound finalization response; finalization in progress is not presented as saved',async()=>{
 const h=uploader({claseId:envios,titulo:'Envíos',activo:false,tieneVideo:false},{pauseFinal:true,result:{claseId:bienvenida}})
 let t=h.render();h.pick(t);t=h.render();const promised=find(t,'button','Cargar video de esta clase').props.onClick()
 await new Promise(r=>setImmediate(r));t=h.render();assert.match(html(t),/Verificando y guardando/);assert.doesNotMatch(html(t),/Video guardado en/);assert.equal(h.locks.at(-1),true)
 h.resume();await promised;t=h.render();assert.match(html(t),/No pudimos confirmar el resultado exacto de esta clase/);assert.equal(h.confirmed.length,0);assert.equal(h.locks.at(-1),true)
})
test('admin binds each uploader to class ID/title/status, locks actions while pending and refreshes only confirmed status',async()=>{
 const state=hooks(),calls=[],refreshes=[];const Uploader=()=>null
 const Comp=load('src/app/admin/reto-diciembre/RetoAdmin.tsx',{react:state.mock,'next/navigation':{useRouter:()=>({refresh:()=>refreshes.push(true)})},'./RetoUpload':{default:Uploader},'./RetoRegistroLink':{default:()=>null},'./RetoWorkflowNav':{default:()=>null},'./RetoMensajeDiarioAdmin':{default:()=>null},'./RetoModulosAdmin':{default:()=>null},'@/components/reto/RetoPremios':{RetoPremiosBadge:()=>null}},{fetch:async(_,req)=>{const payload=JSON.parse(req.body);calls.push(payload);return resp({activo:payload.action==='publicar',id:payload.id??envios})}}).default
 const clases=[{id:bienvenida,titulo:'Bienvenida',activo:true,tieneVideo:true,tipo:'bienvenida',orden:0,descripcion:''},{id:envios,titulo:'Envíos',activo:false,tieneVideo:false,tipo:'clase',orden:1,descripcion:''}]
 const render=()=>{state.reset();return Comp({miembros:[],clases,aprendizajeHabilitado:true})}
 let t=render(),cards=nodes(t,n=>n.type==='article');assert.equal(cards.length,2)
 const firstUpload=nodes(cards[0],n=>n.type===Uploader)[0],secondUpload=nodes(cards[1],n=>n.type===Uploader)[0]
 assert.deepEqual([firstUpload.props.claseId,firstUpload.props.titulo,firstUpload.props.activo],[bienvenida,'Bienvenida',true]);assert.deepEqual([secondUpload.props.claseId,secondUpload.props.titulo,secondUpload.props.activo],[envios,'Envíos',false]);assert.equal(cards[1].props.id,'clase-'+envios)
 firstUpload.props.onBloqueo(true);t=render();cards=nodes(t,n=>n.type==='article')
 assert.equal(find(cards[0],'button','Retirar publicación').props.disabled,true);assert.equal(find(cards[0],'button','Editar ficha').props.disabled,true);await find(cards[0],'button','Retirar publicación').props.onClick();assert.equal(calls.length,0)
 firstUpload.props.onUploaded({ok:true,claseId:bienvenida,titulo:'Bienvenida',activo:false,tieneVideo:true});firstUpload.props.onBloqueo(false);t=render();cards=nodes(t,n=>n.type==='article')
 assert.match(html(cards[0]),/Bienvenida · Borrador/);assert.equal(find(cards[0],'button','Publicar').props.disabled,false);assert.equal(refreshes.length,1)
 await find(cards[0],'button','Publicar').props.onClick();t=render();cards=nodes(t,n=>n.type==='article');assert.match(html(cards[0]),/«Bienvenida» está publicada/);assert.doesNotMatch(html(cards[1]),/está publicada/);assert.deepEqual(calls,[{action:'publicar',id:bienvenida}])
})
