/* eslint-disable @typescript-eslint/no-require-imports */
// Simulated React hooks and same-origin responses. No R2, real session or browser.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},extra={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(extra),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports,...Object.values(extra));return m.exports}
const logic=load('src/lib/agenda-management.ts')
const initial=logic.HITO_INICIAL, id='00000000-0000-4000-8000-000000000002'
const settle=()=>new Promise(resolve=>setImmediate(resolve))
test('gestión lista legado, crea Farmasi, cambia de clase, oculta sin destruir y conserva formulario en conflicto',async()=>{
 let states=[],cursor=0,effect=false,conflict=false,corteDisponible=false,stored=[initial],revision='v1:-';const requests=[]
 const hooks={useState:init=>{const i=cursor++;if(!(i in states))states[i]=typeof init==='function'?init():init;return [states[i],next=>states[i]=typeof next==='function'?next(states[i]):next]},useCallback:fn=>fn,useEffect:fn=>{if(!effect){effect=true;fn()}}}
 const fakeFetch=async(url,opts)=>{requests.push({url,opts});if(opts?.method==='PUT'){
   if(conflict)return {ok:false,json:async()=>({error:'Recargá, tus cambios siguen en el formulario.'})}
   const body=JSON.parse(opts.body);assert.equal(body.revision,revision);stored=logic.validarColeccionAgenda(body.hitos);revision='v2:"fixture-'+requests.length+'"'
 }return {ok:true,json:async()=>({hitos:stored,revision})}}
 const Component=load('src/app/admin/agenda/AgendaAdmin.tsx',{react:hooks,'@/lib/agenda-management':logic,'@/components/AdminSectionMenu':{default:()=>null},'@/app/inicio/ProximaClase':{default:()=>null}},{fetch:fakeFetch,window:{confirm:()=>true},crypto:{randomUUID:()=>id}}).default
 const render=()=>{cursor=0;return Component({corteDisponible})}
 const walk=(n,p)=>n&&typeof n==='object'?[...(p(n)?[n]:[]),...[n.props?.children].flat(Infinity).flatMap(x=>walk(x,p))]:[]
 const text=n=>typeof n==='string'||typeof n==='number'?String(n):n&&typeof n==='object'?[n.props?.children].flat(Infinity).map(text).join(''):''
 const button=label=>walk(render(),n=>n.type==='button'&&text(n)===label)[0]
 const input=pred=>walk(render(),n=>n.type==='input'&&pred(n.props))[0]
 const labelInput=label=>walk(render(),n=>n.type==='label'&&text(n).includes(label)).flatMap(n=>walk(n,k=>k.type==='input'))[0]
 render();await settle();assert.equal(stored.length,1)
 assert.equal(button('Nuevo encuentro').props.disabled,true)
 walk(render(),n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});await settle()
 assert.equal(requests.filter(r=>r.opts?.method==='PUT').length,0)
 corteDisponible=true
 assert.equal(button('Nuevo encuentro').props.disabled,false)
 button('Nuevo encuentro').props.onClick()
 labelInput('Título').props.onChange({target:{value:'Encuentro Farmasi'}})
 input(p=>p.type==='date').props.onChange({target:{value:'2026-12-04'}})
 input(p=>p.type==='time').props.onChange({target:{value:'20:00'}})
 labelInput('Farmasi habilitadas').props.onChange({target:{checked:true}})
 walk(render(),n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});await settle()
 assert.equal(stored.length,2);assert.equal(stored.find(h=>h.id===id).titulo,'Encuentro Farmasi')
 assert.deepEqual(stored.find(h=>h.id===id).audiencias,['farmasi'])
 assert.equal(stored.find(h=>h.id===id).publicado,true)
 button('Guardar oculto').props.onClick();await settle();assert.equal(stored.find(h=>h.id===id).publicado,false);assert.equal(stored.length,2)
 const legacyButton=walk(render(),n=>n.type==='button'&&n.props['aria-pressed']===false&&text(n).includes(initial.titulo))[0]
 legacyButton.props.onClick();assert.equal(labelInput('Título').props.value,initial.titulo)
 labelInput('Título').props.onChange({target:{value:'Título en edición'}})
 conflict=true;walk(render(),n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});await settle()
 assert.equal(labelInput('Título').props.value,'Título en edición');assert.equal(stored.find(h=>h.id===initial.id).titulo,initial.titulo)
 assert.ok(walk(render(),n=>n.props?.role==='alert').length===1)
 assert.equal(requests.filter(r=>r.opts?.method==='PUT').length,3)
})
