/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={},env={}){const m={exports:{}};new Function('require','module','exports','window','document','setTimeout','clearTimeout',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports,env.window,env.document,env.setTimeout??setTimeout,env.clearTimeout??clearTimeout);return m.exports}
const domain=load('src/lib/admin-consultas-avisos.ts')
const r=(total=0,unread=0,threads=unread,pending=threads)=>({estado:'lista',totalMensajesAlumna:total,mensajesSinLeer:unread,conversacionesSinLeer:threads,pendientes:pending})
const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve))}
test('count-only DTO is strict and denies PII, impossible counts, malformed or unsafe values',()=>{
 assert.deepEqual(domain.leerResumenAvisosConsultas(r(10,5,3,2)),r(10,5,3,2))
 for(const value of [null,{},[r()],{...r(),email:'private'}, {...r(),totalMensajesAlumna:-1},{...r(),mensajesSinLeer:1},{...r(2,1),conversacionesSinLeer:2},{...r(2,1),pendientes:3},{...r(),totalMensajesAlumna:Number.MAX_SAFE_INTEGER+1},{...r(),pendientes:'0'}])assert.equal(domain.leerResumenAvisosConsultas(value),null)
})
test('new messages counted even if another admin reads simultaneously; no duplicate/reply alert, deletions rebaseline, dismiss is stable',()=>{
 let previo=r(10,2,1,1),actual=r(11,2,1,1)
 assert.deepEqual(domain.siguienteAlertaConsultas(null,previo,null),{tipo:'sinLeer',cantidad:2})
 const aviso=domain.siguienteAlertaConsultas(previo,actual,null);assert.deepEqual(aviso,{tipo:'nuevos',cantidad:1})
 assert.deepEqual(domain.siguienteAlertaConsultas(actual,r(11,0,0,0),aviso),aviso)
 assert.equal(domain.siguienteAlertaConsultas(actual,r(11,0,0,0),null),null)
 assert.deepEqual(domain.siguienteAlertaConsultas(actual,r(14,0,0,0),aviso),{tipo:'nuevos',cantidad:4})
 assert.equal(domain.siguienteAlertaConsultas(actual,r(2),aviso),null)
 assert.deepEqual(domain.siguienteAlertaConsultas(actual,r(2,1),aviso),{tipo:'sinLeer',cantidad:1})
 assert.equal(domain.siguienteAlertaConsultas(actual,r(11),{tipo:'sinLeer',cantidad:2}),null)
 assert.equal(domain.etiquetaCantidadConsultas(124),'99+');assert.match(domain.textoCantidadConsultas(124),/^124 /)
})
function harness({habilitada=true,respuestas=[r()]}={}){
 let index=0,cursor=0,doc='visible',timerId=0,activos=0,maxActivos=0,value
 const calls=[],states=[],effects=[],timers=new Map(),evWin=new Map(),evDoc=new Map()
 const emitter=m=>({addEventListener:(n,f)=>m.set(n,f),removeEventListener:(n,f)=>{if(m.get(n)===f)m.delete(n)}})
 const win=emitter(evWin),document={...emitter(evDoc),get visibilityState(){return doc}}
 const hooks={...React,useState:v=>{const i=cursor++;if(!(i in states))states[i]=typeof v==='function'?v():v;return[states[i],x=>{states[i]=typeof x==='function'?x(states[i]):x}]},useEffect:fn=>effects.push(fn),useContext:()=>value}
 const Link=({children,prefetch,...props})=>React.createElement('a',props,children)
 const api=load('src/components/soporte/AdminConsultasAvisos.tsx',{react:hooks,'next/link':{default:Link},'@/components/NavigationIcon':{default:()=>React.createElement('span',{'aria-hidden':true})},'@/lib/admin-consultas-avisos':domain,'./consulta-http':{accesoPerdido:e=>[401,403,404].includes(e.status),solicitudConsulta:async(...args)=>{
  const [url,signal,body]=args;calls.push({url,signal,body});activos++;maxActivos=Math.max(maxActivos,activos)
  try{const x=respuestas[Math.min(index++,respuestas.length-1)];if(x instanceof Error)throw x;return typeof x==='function'?await x(signal):x}finally{activos--}
 }}},{window:win,document,setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)})
 const render=()=>{cursor=0;const el=api.AdminConsultasAvisosProvider({habilitada,children:React.createElement('div',null,'TEST')});value=el.props.value;return value}
 let clean
 return {api,calls,timers,evWin,evDoc,render,setup(){render();clean=effects[0]();return settle()},clear(){clean?.()},timer(){const [id,t]=timers.entries().next().value;assert.equal(t.ms,30_000);timers.delete(id);t.fn()},focus(){evWin.get('focus')?.()},inbox(){evWin.get(domain.CONSULTAS_BANDEJA_ACTUALIZADA)?.()},vis(x){doc=x;evDoc.get('visibilitychange')?.()},max:()=>maxActivos}
}
test('single polling provider keeps unread badge and raises live in-app notices across admin route navigation only',async()=>{
 const h=harness({respuestas:[r(5,3,2,2),r(6,3,2,2),r(6,0,0,0),r(7,1),r(8,2,1)]})
 try{
  await h.setup();let v=h.render();assert.equal(v.resumen.mensajesSinLeer,3);assert.equal(v.alerta.tipo,'sinLeer');assert.equal(h.calls.length,1)
  v.cerrar();assert.equal(h.render().alerta,null)
  h.timer();await settle();v=h.render();assert.deepEqual(v.alerta,{tipo:'nuevos',cantidad:1});assert.equal(v.resumen.mensajesSinLeer,3)
  const bell=renderToStaticMarkup(React.createElement(h.api.CampanaConsultasAdmin))
  const alert=renderToStaticMarkup(React.createElement(h.api.AlertaConsultasAdmin))
  assert.match(bell,/href="\/admin\/notificaciones\/consultas"/);assert.match(bell,/3 mensajes de alumnas sin leer/)
  assert.match(alert,/role="status"/);assert.match(alert,/Llegó un nuevo mensaje de una alumna/);assert.doesNotMatch(alert,/email|owner|example.com/)
  v.cerrar();h.inbox();await settle();v=h.render();assert.equal(v.resumen.mensajesSinLeer,0);assert.equal(v.alerta,null)
  h.vis('hidden');assert.equal(h.timers.size,0);h.focus();h.inbox();await settle();assert.equal(h.calls.length,3)
  h.vis('visible');await settle();v=h.render();assert.equal(v.resumen.mensajesSinLeer,1);assert.equal(v.alerta.cantidad,1)
  h.focus();await settle();v=h.render();assert.equal(v.alerta.cantidad,2)
  assert.ok(h.calls.every(c=>c.url===domain.CONSULTAS_RESUMEN_ENDPOINT&&c.body===undefined));assert.equal(h.max(),1)
 }finally{h.clear()}assert.equal(h.timers.size,0);assert.equal(h.evWin.size,0);assert.equal(h.evDoc.size,0)
})
test('unknown failures preserve last confirmed count, access loss clears the state and stops timers, disabled has no requests',async()=>{
 const unavailable=Error('transient'),forbidden=Object.assign(Error('forbidden'),{status:403})
 const h=harness({respuestas:[r(2,2),unavailable,forbidden]})
 try{await h.setup();h.render().cerrar();h.timer();await settle();let v=h.render();assert.equal(v.resumen.mensajesSinLeer,2);assert.equal(v.desactualizada,true);assert.equal(v.alerta,null);h.timer();await settle();v=h.render();assert.equal(v.resumen,null);assert.equal(v.alerta,null);assert.equal(v.desactualizada,false);assert.equal(h.timers.size,0);h.focus();await settle();assert.equal(h.calls.length,3)}finally{h.clear()}
 const off=harness({habilitada:false});await off.setup();assert.equal(off.render().habilitada,false);assert.equal(off.calls.length,0);off.clear()
})
test('signals coalesce concurrent focus, inbox and visibility refreshes without overlapping reads; abort on hidden',async()=>{
 let liberar
 const h=harness({respuestas:[signal=>new Promise(resolve=>{liberar=()=>resolve(r(1));signal.addEventListener('abort',()=>resolve(r(1)),{once:true})}),r(2,1),r(3,1)]})
 try{await h.setup();assert.equal(h.calls.length,1);h.focus();h.inbox();assert.equal(h.calls.length,1)
  h.vis('hidden');assert.equal(h.calls[0].signal.aborted,true);await settle();assert.equal(h.timers.size,0)
  h.vis('visible');await settle();assert.equal(h.calls.length,2);assert.equal(h.render().resumen.totalMensajesAlumna,2);assert.equal(h.max(),1)
  liberar?.()
 }finally{h.clear()}
})
test('admin header, sidebar and consultation tab show same count, only consultation route and flag gate are used',()=>{
 const lib=domain,context={habilitada:true,resumen:r(6,3,2,2),desactualizada:false,alerta:null,cerrar:()=>{}}
 const Link=({children,prefetch,...props})=>React.createElement('a',props,children)
 const components=load('src/components/soporte/AdminConsultasAvisos.tsx',{react:{...React,useContext:()=>context},'next/link':{default:Link},'@/components/NavigationIcon':{default:()=>null},'@/lib/admin-consultas-avisos':lib,'./consulta-http':{}})
 const modules={'./AdminConsultasAvisos':components,'./soporte/AdminConsultasAvisos':components,'next/link':{default:Link}}
 const tab=load('src/components/soporte/BandejaComunicacionNav.tsx',modules).default
 const html=renderToStaticMarkup(React.createElement(tab,{actual:'avisos'}))
 assert.match(html,/Consultas privadas[^<]*<span[^>]*3 mensajes de alumnas sin leer/);assert.doesNotMatch(html,/Avisos[^<]*<span[^>]*sin leer/)
 const sections=load('src/lib/admin-sections.ts'),nav=load('src/lib/admin-navigation.ts',{'./admin-sections':sections})
 const Sidebar=load('src/components/AdminSidebar.tsx',{...modules,'next/navigation':{usePathname:()=>'/admin'},'./NavigationIcon':{default:()=>null},'@/lib/admin-navigation':nav}).default
 const sidebar=renderToStaticMarkup(React.createElement(Sidebar,{datos:{nombre:'Flor',solicitudesPendientes:1,solicitudesFarmasiPendientes:2}}))
 assert.match(sidebar,/Notificaciones[^<]*<\/span><\/span><span[^>]*><span class="group-open:hidden"><span[^>]*3 mensajes de alumnas sin leer/);assert.match(sidebar,/Consultas privadas<\/span><\/span><span[^>]*3 mensajes de alumnas sin leer/);assert.match(sidebar,/3 solicitudes pendientes de Desafío y Farmasi/)
 const layout=read('src/app/admin/layout.tsx'),frame=read('src/components/AdminShellFrame.tsx')
 assert.match(layout,/consultasHabilitadas=\{soporteRetoHabilitado\(\)\}/);assert.match(frame,/AdminConsultasAvisosProvider habilitada=\{consultasHabilitadas\}/);assert.match(frame,/<AlertaConsultasAdmin\/>/)
 assert.match(read('src/app/admin/notificaciones/consultas/ConsultasAdmin.tsx'),/avisarBandejaConsultasActualizada\(\)/)
})
