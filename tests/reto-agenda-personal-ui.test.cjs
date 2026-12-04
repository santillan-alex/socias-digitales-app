/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports,...Object.values(globals));return m.exports}
const styles=new Proxy({},{get:(_,k)=>String(k)}),ui=load('src/lib/reto-agenda-personal-ui.ts'),negocio=load('src/lib/reto-negocio-dashboard-ui.ts')
const deps={'@/lib/reto-agenda-personal-ui':ui,'@/lib/reto-negocio-dashboard-ui':negocio,'./RetoAgendaPersonal.module.css':{default:styles}}
const id='00000000-0000-4000-8000-000000000001',now=Date.parse('2026-12-04T13:00:00Z'),agenda={hitos:[],error:false,desde:now,habilitada:false}
const item={id,tipo:'tarea',fecha:'2026-12-04',titulo:'Compartir mi catálogo',detalle:null,hora:'14:00',completada:false,revision:1}
const tick=()=>new Promise(r=>setImmediate(r)),settle=async()=>{await tick();await tick()}
const response=(d,status=200)=>({ok:status>=200&&status<300,status,json:async()=>d})
function nodes(n,fn){if(Array.isArray(n))return n.flatMap(x=>nodes(x,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...nodes(n.props.children,fn)]}
function text(n){return Array.isArray(n)?n.map(text).join(''):typeof n==='string'||typeof n==='number'?String(n):n?.props?text(n.props.children):''}
function harness(opts={}){const val=[],refs=[],effects=[];let i=0,j=0;const hooks={useState:v=>{const x=i++;if(!(x in val))val[x]=typeof v==='function'?v():v;return[val[x],nv=>{val[x]=typeof nv==='function'?nv(val[x]):nv}]},useRef:v=>refs[j++]??(refs[j-1]={current:v}),useEffect:f=>effects.push(f),useId:()=>':agenda-fixture:'}
 const mod=load('src/components/reto/RetoCalendarioNegocio.tsx',{...deps,react:hooks},{fetch:opts.fetch,...opts.globals})
 const render=()=>{i=j=0;effects.length=0;return mod.default({agenda:opts.agenda??agenda})}
 const btn=(t,label)=>nodes(t,n=>n.type==='button'&&(text(n)===label||n.props['aria-label']===label))[0],editor=t=>nodes(t,n=>typeof n.type==='function'&&n.type.name==='EditorAgenda')[0],item=t=>nodes(t,n=>typeof n.type==='function'&&n.type.name==='ItemPersonal')[0]
 return {render,read:()=>effects[2](),official:()=>effects[0](),btn,editor,item,html:t=>renderToStaticMarkup(t)}
}
test('calendar range is inclusive and correct around Dec/Jan; fields validate exact dates and safe text, no cross-year writing',()=>{
 const r=ui.rangoAgendaPersonal('2026-12-04','mes');assert.equal(r.desde,'2026-11-30');assert.equal(r.hasta,'2027-01-03');assert.equal(r.dias.length,35)
 assert.deepEqual(ui.rangoAgendaPersonal('2026-12-04','semana').dias,['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06'])
 assert.equal(ui.moverMesAgendaPersonal('2026-12-04',1),'2027-01-01');assert.equal(ui.fechaRetoEditable('2027-01-01'),false)
 const fields={tipo:'tarea',fecha:item.fecha,titulo:'  Catálogo  ',detalle:'  ',hora:''}
 assert.deepEqual(ui.normalizarCamposAgendaPersonal(fields),{...fields,titulo:'Catálogo',detalle:null,hora:null})
 for(const bad of [{...fields,fecha:'2027-01-01'},{...fields,titulo:'x'.repeat(121)},{...fields,hora:'25:00'},{...fields,titulo:'abc\uD800'},{...fields,detalle:'a\u0000'},{...fields,owner_id:'private'}])assert.equal(ui.normalizarCamposAgendaPersonal(bad),null)
 assert.ok(ui.normalizarCamposAgendaPersonal({...fields,titulo:'✅ Mi meta'}))
})
test('own agenda DTO and exact mutation responses reject duplicate/unverified IDs, fields or unintended type/date changes',()=>{
 const range=ui.rangoAgendaPersonal('2026-12-04','mes')
 assert.deepEqual(ui.leerAgendaPersonalUI({estado:'lista',items:[item]},range),[item])
 for(const rows of [[item,item],[{...item,owner_id:'private'}],[{...item,fecha:'2027-01-01'}],[{...item,tipo:'nota',completada:true}],[{...item,titulo:'  x'}]])assert.equal(ui.leerAgendaPersonalUI({estado:'lista',items:rows},range),null)
 const {id:_,revision:__,completada:___,...fields}=item,create={accion:'crear',requestId:id,...fields}
 assert.deepEqual(ui.confirmarAgendaPersonalUI({estado:'lista',item},create),item)
 assert.equal(ui.confirmarAgendaPersonalUI({estado:'lista',item:{...item,revision:2}},create),null)
 const act={accion:'completar',id,revision:1,completada:true}
 assert.equal(ui.confirmarAgendaPersonalUI({estado:'lista',item:{...item,revision:2,completada:true}},act,item).completada,true)
 assert.equal(ui.confirmarAgendaPersonalUI({estado:'lista',item:{...item,revision:2,completada:true,titulo:'Otra'}},act,item),null)
 assert.equal(ui.confirmarAgendaPersonalUI({estado:'lista',id}, {accion:'eliminar',id,revision:1},item),'eliminado')
})
test('personal planner works without official class access; create, edit, check, pending focus and confirmed delete persist the exact own payload',async()=>{
 const calls=[],map=new Map();const fetch=async(url,opts={})=>{calls.push({url,opts});assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store')
  if(opts.method!=='POST'){const q=new URL('https://example.invalid'+url).searchParams;return response({estado:'lista',items:[...map.values()].filter(x=>x.fecha>=q.get('desde')&&x.fecha<=q.get('hasta'))})}
  const p=JSON.parse(opts.body);let saved
  if(p.accion==='crear'){const {accion,requestId,...fields}=p;saved={id:requestId,...fields,revision:1,completada:false}}
  else if(p.accion==='editar'){const {accion,id,revision,...fields}=p;saved={...map.get(id),...fields,revision:revision+1}}
  else if(p.accion==='completar'){saved={...map.get(p.id),completada:p.completada,revision:p.revision+1}}
  else if(p.accion==='eliminar'){map.delete(p.id);return response({estado:'lista',id:p.id})}
  map.set(saved.id,saved);return response({estado:'lista',item:saved})
 }
 const h=harness({fetch});let t=h.render();h.official();const clean=h.read();await settle();t=h.render();let html=h.html(t)
 assert.match(html,/Mi agenda/);assert.match(html,/Clases de Flor por ahora no disponibles/);assert.match(html,/Todavía no agregaste nada/);assert.deepEqual(calls.map(x=>x.url),['/api/reto-diciembre/agenda?desde=2026-11-30&hasta=2027-01-03'])
 h.btn(t,'Agregar').props.onClick();t=h.render();let e=h.editor(t);assert.ok(e);assert.equal(e.props.editor.campos.tipo,'tarea');assert.equal(e.props.editor.campos.fecha,'2026-12-04');assert.equal(h.btn(t,'Mes siguiente').props.disabled,true)
 e.props.onChange({...e.props.editor,campos:{...e.props.editor.campos,titulo:'Compartir mi catálogo',hora:'14:00',detalle:'Recordatorio'}});t=h.render();h.editor(t).props.onGuardar();await settle();t=h.render()
 assert.match(h.html(t),/Agregado a tu agenda/);assert.equal(h.item(t).props.item.titulo,'Compartir mi catálogo');assert.equal(h.editor(t),undefined)
 let row=h.item(t).props;row.onEditar();t=h.render();e=h.editor(t);e.props.onChange({...e.props.editor,campos:{...e.props.editor.campos,titulo:'Compartir mi catálogo hoy'}});t=h.render();h.editor(t).props.onGuardar();await settle();t=h.render();assert.equal(h.item(t).props.item.revision,2)
 h.btn(t,'Pendientes1').props.onClick();t=h.render();assert.match(h.html(t),/Checklist de diciembre/);h.item(t).props.onCompletar();await settle();t=h.render();assert.match(h.html(t),/No tenés tareas pendientes en diciembre/);assert.match(h.html(t),/¡Tarea completada!/)
 h.btn(t,'Hoy').props.onClick();t=h.render();row=h.item(t).props;assert.equal(row.item.completada,true);row.onEliminar();t=h.render();assert.equal(h.item(t).props.confirmando,true);assert.equal(calls.filter(x=>x.opts.method==='POST').length,3);h.item(t).props.onEliminar();await settle();t=h.render();assert.match(h.html(t),/Elemento eliminado/)
 const writes=calls.filter(x=>x.opts.method==='POST').map(x=>JSON.parse(x.opts.body));const rid=writes[0].requestId
 assert.deepEqual(writes,[{accion:'crear',requestId:rid,tipo:'tarea',fecha:'2026-12-04',titulo:'Compartir mi catálogo',detalle:'Recordatorio',hora:'14:00'},{accion:'editar',id:rid,revision:1,fecha:'2026-12-04',titulo:'Compartir mi catálogo hoy',detalle:'Recordatorio',hora:'14:00'},{accion:'completar',id:rid,revision:2,completada:true},{accion:'eliminar',id:rid,revision:3}])
 clean()
})
test('uncertain create preserves draft and retries same UUID only after exact re-read; January grid has no new/edited entries',async()=>{
 const calls=[];let attempts=0
 const fetch=async(url,opts={})=>{calls.push({url,opts});if(opts.method==='POST'){const p=JSON.parse(opts.body);if(++attempts===1)return response({},503);const {accion,requestId,...f}=p;return response({estado:'lista',item:{id:requestId,...f,revision:1,completada:false}})}return response({estado:'lista',items:[]})}
 const h=harness({fetch});let t=h.render();let clean=h.read();await settle();t=h.render();h.btn(t,'Agregar').props.onClick();t=h.render();let e=h.editor(t);e.props.onChange({...e.props.editor,campos:{...e.props.editor.campos,tipo:'nota',titulo:'Una idea'}});t=h.render();h.editor(t).props.onGuardar();await settle();t=h.render()
 assert.match(h.html(t),/No pudimos confirmar el cambio/);assert.equal(h.editor(t).props.bloqueado,true);assert.equal(h.editor(t).props.editor.campos.titulo,'Una idea');h.editor(t).props.onGuardar();await settle();assert.equal(attempts,1)
 h.btn(t,'Actualizar y comprobar').props.onClick();t=h.render();clean();clean=h.read();await settle();t=h.render();assert.equal(h.editor(t).props.bloqueado,false)
 h.editor(t).props.onGuardar();await settle();t=h.render();assert.equal(attempts,2);const writes=calls.filter(x=>x.opts.method==='POST').map(x=>JSON.parse(x.opts.body));assert.equal(writes[0].requestId,writes[1].requestId)
 h.btn(t,'Mes siguiente').props.onClick();t=h.render();clean();clean=h.read();await settle();t=h.render();assert.match(h.html(t),/enero de 2027/);assert.doesNotMatch(h.html(t),/>Agregar<\/button>/);assert.match(h.html(t),/consultar otros días/)
 clean()
})
test('actual official class stays a read-only separate marker, no personal mutation or copied data',async()=>{
 const cls={id:'clase-ejemplo',titulo:'Encuentro con Flor',fecha:'2026-12-04T09:00:00-03:00',enlace:'https://meet.example.invalid/real',accion:'Entrar a la clase'}
 const calls=[],h=harness({agenda:{...agenda,habilitada:true,hitos:[cls]},fetch:async(url,opts)=>{calls.push(url);return response({estado:'lista',items:[item]})}})
 let t=h.render();h.read();await settle();t=h.render();const html=h.html(t)
 assert.match(html,/con encuentro, tarea pendiente/);assert.match(html,/Encuentro con Flor/);assert.match(html,/href="https:\/\/meet.example.invalid\/real"/);assert.match(html,/Mi lista personal/);assert.equal(nodes(t,n=>typeof n.type==='function'&&n.type.name==='ItemPersonal').length,1)
 assert.deepEqual(calls,['/api/reto-diciembre/agenda?desde=2026-11-30&hasta=2027-01-03']);assert.doesNotMatch(html,/Clases de Flor por ahora no disponibles/)
})
test('mobile layout stacks calendar and day, 44px tappable controls, no horizontal masking, dedicated dashboard anchors',()=>{
 const css=read('src/components/reto/RetoAgendaPersonal.module.css'),source=read('src/components/reto/RetoCalendarioNegocio.tsx')
 assert.match(css,/\.layout\{display:grid;grid-template-columns:minmax\(0,1\.15fr\) minmax\(0,1fr\)/)
 assert.match(css,/@media\(max-width:800px\)\{\.layout\{grid-template-columns:minmax\(0,1fr\)/)
 assert.match(css,/\.calendarGrid\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/)
 assert.match(css,/\.day\{min-height:44px/);assert.doesNotMatch(css,/overflow-x\s*:\s*hidden/)
 assert.match(source,/id="reto-agenda-personal"/);assert.match(source,/id="reto-tareas-personales"/);assert.match(source,/\/api\/agenda\?alcance=reto_diciembre/);assert.match(source,/\/api\/reto-diciembre\/agenda/)
 for(const w of [320,390,430]){const inner=w-32-2*15-2*11-2;assert.ok(inner/7>=33,'space for date cells at '+w)}
})
