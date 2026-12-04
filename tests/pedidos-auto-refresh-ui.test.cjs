/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const dataUI=load('src/lib/pedidos-datos-envio-ui.ts'),ui=load('src/lib/pedidos-seguimiento-ui.ts',{'./pedidos-datos-envio-ui':dataUI}),Form=load('src/components/pedidos/DatosEnvioForm.tsx',{'@/lib/pedidos-datos-envio-ui':dataUI}),Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui}).default
const id='pay_Example123',stamp='2026-12-04T15:00:00Z',envio={datos:null,referenciaWhop:null,cubiertoPorFlor:false,estado:'incompleto',origen:'manual',revision:0,modalidad:'clienta'},s={id,estado:'recibido',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,afiliada:null,editable:true,envio}
const recent=(seguimiento=s)=>({paymentId:seguimiento.id,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',destination:{name:'Compradora sintética',line1:'Calle ficticia 123',line2:null,city:'Rosario',state:'Santa Fe',postalCode:'2000',country:'AR'},phone:null,lines:[{id:'li_fixture',productId:'prod_fixture',variantId:'plan_fixture',sku:null,title:'Cartera sintética',quantity:1,subtotal:null,discount:null}],charged:{amount:'15000',currency:'ars',decimals:2},refund:null,checkoutConfigurationId:null,shipmentId:null,blocks:[],seguimiento})
const ok=(d,status=200)=>({ok:status>=200&&status<300,status,json:async()=>d}),tick=()=>new Promise(r=>setImmediate(r))
function nodes(t,match){return Array.isArray(t)?t.flatMap(x=>nodes(x,match)):!t||!t.props?[]:[...(match(t)?[t]:[]),...nodes(t.props.children,match)]}
function text(t){return Array.isArray(t)?t.map(text).join(''):typeof t==='string'||typeof t==='number'?String(t):t?.props?text(t.props.children):''}
function harness(props={habilitado:true,seguimientoHabilitado:true}){
 const state=[],refs=[],effects=[];let i=0,j=0;const hooks={useState:v=>{const at=i++;if(!(at in state))state[at]=typeof v==='function'?v():v;return[state[at],n=>{state[at]=typeof n==='function'?n(state[at]):n}]},useRef:v=>refs[j++]??(refs[j-1]={current:v}),useCallback:f=>f,useEffect:f=>effects.push(f)}
 const mod=load('src/app/admin/pedidos/PedidosWhop.tsx',{react:hooks,'./FormularioClientePedido':{FormularioClienteSocia:()=>null},'@/components/pedidos/FormularioClientePedido':{FormularioClienteFlor:()=>null},'@/lib/pedidos-seguimiento-ui':ui,'@/components/pedidos/EstadoPedido':{default:Badge},'@/lib/pedidos-datos-envio-ui':dataUI,'@/components/pedidos/DatosEnvioForm':Form,'@/components/reto/ComisionesInternas':{ComisionesInternasAdmin:()=>null},'@/lib/reto-comisiones-internas':{importePedidoComisionInterna:()=>null}})
 const render=()=>{i=j=0;effects.length=0;return mod.default(props)},control=t=>nodes(t,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0],detail=t=>nodes(t,n=>typeof n.type==='function'&&n.type.name==='DatosEnvioAdmin'&&n.props.s?.id===id)[0],button=(t,label)=>nodes(t,n=>n.type==='button'&&text(n)===label)[0],filter=t=>nodes(t,n=>n.type==='select'&&n.props.children?.some(x=>x?.props?.value==='sin_definir'))[0]
 return{render,mount:()=>effects[0](),control,detail,button,filter,interval:mod.INTERVALO_PEDIDOS_WHOP_MS,html:renderToStaticMarkup}
}
function fakeBrowser(hidden=false){
 const orig={window:global.window,document:global.document,fetch:global.fetch,now:Date.now},calls=[],timers=new Map(),listeners=new Set();let time=1_000_000,seq=1,confirm=false,confirmCount=0,cleared=0
 const doc={visibilityState:hidden?'hidden':'visible',addEventListener:(n,fn)=>{assert.equal(n,'visibilitychange');listeners.add(fn)},removeEventListener:(n,fn)=>{assert.equal(n,'visibilitychange');listeners.delete(fn)}}
 global.document=doc;global.window={setInterval:(f,ms)=>{assert.equal(ms,90000);const n=seq++;timers.set(n,f);return n},clearInterval:id=>{cleared++;timers.delete(id)},confirm:()=>{confirmCount++;return confirm}};Date.now=()=>time
 return{calls,fetch(fn){global.fetch=async(u,o)=>{calls.push([u,o]);return fn(u,o)}},advance(ms){time+=ms;for(const f of timers.values())f()},visible(v){doc.visibilityState=v?'visible':'hidden';for(const fn of listeners)fn()},confirm(v){confirm=v},countConfirm:()=>confirmCount,active:()=>[timers.size,listeners.size],cleared:()=>cleared,restore(){global.window=orig.window;global.document=orig.document;global.fetch=orig.fetch;Date.now=orig.now}}
}
const readCalls=(b)=>b.calls.filter(([u,o])=>u==='/api/admin/pedidos/whop'||u==='/api/admin/pedidos/seguimiento'&&o.method!=='POST')
const normal=(u)=>u==='/api/admin/pedidos/whop'?ok({estado:'lista',pedidos:[recent()],sinClasificar:0}):ok({estado:'lista',pedidos:[]})
test('automatic initial read, soft 90-second visible refresh, stale on return only, exact existing routes and no duplicate calls',async()=>{
 const b=fakeBrowser(),h=harness();let cleanup,release,delayed=false
 try{
  b.fetch(async(u,o)=>{assert.equal(o.credentials,'same-origin');assert.equal(o.cache,'no-store');assert.equal(o.body,undefined);if(u==='/api/admin/pedidos/whop'){assert.equal(o.method,'POST');if(delayed)await new Promise(r=>{release=r})}else assert.equal(o.method,undefined);return normal(u)})
  let t=h.render();assert.ok(h.button(t,'Consultar ventas'));cleanup=h.mount();await tick();t=h.render();assert.equal(readCalls(b).length,2);assert.match(h.html(t),/Compradora sintética/);assert.match(h.html(t),/Última consulta/)
  h.filter(t).props.onChange({target:{value:'clienta'}});t=h.render();assert.equal(h.filter(t).props.value,'clienta')
  b.advance(89_999);await tick();assert.equal(readCalls(b).length,2);b.visible(false);b.advance(180_000);await tick();assert.equal(readCalls(b).length,2)
  delayed=true;b.visible(true);await tick();t=h.render();assert.equal(readCalls(b).length,4);assert.match(h.html(t),/Compradora sintética/);assert.ok(h.button(t,'Consultando…').props.disabled)
  h.button(t,'Consultando…').props.onClick();b.advance(90_000);b.visible(true);await tick();assert.equal(readCalls(b).length,4)
  release();await tick();t=h.render();assert.equal(h.filter(t).props.value,'clienta');assert.match(h.html(t),/Compradora sintética/)
 }finally{cleanup?.();assert.deepEqual(b.active(),[0,0]);b.restore()}
})
test('automatic refresh pauses for draft, receipt/details, and manual never discards without explicit confirmation',async()=>{
 const b=fakeBrowser(),h=harness();let cleanup
 try{
  b.fetch(u=>u.includes('?id=')?ok({estado:'lista',pedido:{...s,envio:{...envio,datos:dataUI.datosEnvioVacios()}}}):normal(u))
  h.render();cleanup=h.mount();await tick();let t=h.render();let a=h.control(t);assert.ok(a)
  a.props.onElegir('envio_pago_pendiente');t=h.render();assert.match(h.html(t),/en pausa mientras editás/);assert.equal(h.control(t).props.elegido,'envio_pago_pendiente')
  b.advance(180_000);b.visible(false);b.visible(true);await tick();assert.equal(readCalls(b).length,2);assert.equal(h.control(h.render()).props.elegido,'envio_pago_pendiente')
  h.button(t,'Actualizar pedidos').props.onClick();await tick();assert.equal(b.countConfirm(),1);assert.equal(readCalls(b).length,2)
  b.confirm(true);h.button(t,'Actualizar pedidos').props.onClick();await tick();t=h.render();assert.equal(readCalls(b).length,4);assert.equal(h.control(t).props.elegido,undefined)
  h.detail(t).props.onAbrir();await tick();t=h.render();assert.ok(h.detail(t).props.abierto);assert.ok(h.button(t,'Actualizar pedidos').props.disabled)
  h.detail(t).props.onDatos({...dataUI.datosEnvioVacios(),nombre:'Borrador que no se debe perder'});t=h.render();b.advance(180_000);await tick();assert.equal(readCalls(b).length,4);assert.equal(h.detail(h.render()).props.datos.nombre,'Borrador que no se debe perder')
  h.detail(h.render()).props.onCerrar();await tick();b.advance(90_000);await tick();assert.equal(readCalls(b).length,6)
 }finally{cleanup?.();b.restore()}
})
test('failed background keeps last list but makes stale orders read-only; authorization denial clears private UI and halts scheduler',async()=>{
 const b=fakeBrowser(),h=harness();let cleanup,mode='normal'
 try{
  b.fetch((u)=>mode==='fail'&&u==='/api/admin/pedidos/whop'?ok({estado:'error'},503):mode==='deny'&&u==='/api/admin/pedidos/whop'?{status:403,ok:false,json:async()=>{throw Error('must not parse forbidden')}}:normal(u))
  h.render();cleanup=h.mount();await tick();let t=h.render();assert.equal(h.control(t).props.s.editable,true)
  mode='fail';b.advance(90_000);await tick();t=h.render();assert.match(h.html(t),/Compradora sintética/);assert.match(h.html(t),/lista anterior quedó desactualizada/);assert.equal(h.control(t).props.s.editable,false)
  mode='normal';b.advance(90_000);await tick();t=h.render();assert.equal(h.control(t).props.s.editable,true)
  mode='deny';b.advance(90_000);await tick();t=h.render();assert.match(h.html(t),/Ingresá nuevamente/);assert.doesNotMatch(h.html(t),/Compradora sintética/);const count=b.calls.length;b.advance(900_000);b.visible(true);await tick();assert.equal(b.calls.length,count)
 }finally{cleanup?.();b.restore()}
})
test('disabled flags read nothing, hidden entry waits for visibility, unmount aborts both pending reads and removes timer/listener',async()=>{
 const b=fakeBrowser(true);let cleanup
 try{
  b.fetch(async()=>new Promise(()=>{}));let h=harness({habilitado:false,seguimientoHabilitado:false});h.render();h.mount();assert.deepEqual(b.active(),[0,0]);assert.equal(b.calls.length,0)
  h=harness();h.render();cleanup=h.mount();await tick();assert.equal(b.calls.length,0);b.visible(true);await tick();assert.equal(b.calls.length,2);assert.ok(b.calls.every(([,o])=>!o.signal.aborted))
  cleanup();cleanup=undefined;assert.ok(b.calls.every(([,o])=>o.signal.aborted));assert.deepEqual(b.active(),[0,0]);b.advance(180_000);b.visible(true);await tick();assert.equal(b.calls.length,2)
 }finally{cleanup?.();b.restore()}
})
