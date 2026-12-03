/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const ui=load('src/lib/pedidos-seguimiento-ui.ts')
const Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui}).default
const id='pay_Example123',oldId='pay_ExampleOlder',own='00000000-0000-4000-8000-000000000001',day='2026-12-02',stamp='2026-12-03T15:01:00Z'
const afiliada={nombre:'Afiliada ejemplo',whatsapp:'+54 9 341 1111111'}
const stored={id, estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,afiliada,editable:true}
const oldStored={...stored,id:oldId,estado:'en_camino',revision:2,fecha:'2026-12-01',producto:{titulo:'Cartera anterior'}}
const ownRow={id:own,estado:'enviado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,fecha:day,producto:{titulo:'Cartera de muestra'}}
const r=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data})
const tick=()=>new Promise(r=>setImmediate(r))
test('contrato UI distingue estado inicial no guardado, revisión exacta, estado editable y WhatsApp explícito',()=>{
 assert.deepEqual(Object.values(ui.ESTADOS_SEGUIMIENTO_PEDIDO),['Recibido','Pago de envío pendiente','Pago de envío informado','Preparando','Listo para retirar','Enviado','En camino','Entregado','Incidencia'])
 assert.deepEqual(ui.leerSeguimientoAdminUI(stored,id),stored)
 assert.equal(ui.leerSeguimientoAdminUI({...stored,estado:'recibido',revision:0,actualizadoAt:null},id).revision,0)
 for(const bad of [{...stored,id:oldId},{...stored,estado:'falso'},{...stored,revision:0},{...stored,afiliada:{...afiliada,buyer_phone:'private'}},{...stored,editable:undefined}])assert.equal(ui.leerSeguimientoAdminUI(bad,id),null)
 assert.equal(ui.confirmarSeguimientoAdminUI({id,estado:'enviado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false},stored,'enviado',null).estado,'enviado')
 for(const bad of [{id,estado:'enviado',revision:1,actualizadoAt:stamp},{id:oldId,estado:'enviado',revision:2,actualizadoAt:stamp},{id,estado:'en_camino',revision:2,actualizadoAt:stamp},{id,estado:'enviado',revision:2,actualizadoAt:null}])assert.equal(ui.confirmarSeguimientoAdminUI({...bad,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false},stored,'enviado',null),null)
 assert.equal(ui.urlWhatsappAfiliadaUI(afiliada.whatsapp),'https://wa.me/5493411111111');assert.equal(ui.urlWhatsappAfiliadaUI('3411111111'),null);assert.equal(ui.urlWhatsappAfiliadaUI(null),null)
})
test('proyección afiliada propia rechaza pago raw, buyer PII, filas duplicadas y estados dudosos',()=>{
 assert.deepEqual(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[ownRow]}),[ownRow]);assert.deepEqual(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[]}),[])
 for(const rows of [[{...ownRow,id}],[{...ownRow,buyer:{name:'Privado'}}],[{...ownRow,phone:'privado'}],[ownRow,ownRow],[{...ownRow,producto:{titulo:'Cartera',destination:'privado'}}],[{...ownRow,fecha:'2026-02-30'}],[{...ownRow,estado:'en_revision'}]])assert.equal(ui.leerPedidosPropiosUI({estado:'lista',pedidos:rows}),null)
 assert.equal(ui.leerSeguimientosGuardadosUI({estado:'lista',pedidos:[oldStored,oldStored]}),null)
 assert.equal(ui.leerSeguimientosGuardadosUI({estado:'lista',pedidos:[oldStored]}).length,1)
})
function harness(file,extra={}){
 const vals=[],refs=[],effects=[];let cursor=0,refCursor=0
 const hooks={useState:v=>{const i=cursor++;if(!(i in vals))vals[i]=typeof v==='function'?v():v;return [vals[i],next=>{vals[i]=typeof next==='function'?next(vals[i]):next}]},useRef:v=>{const i=refCursor++;return refs[i]??={current:v}},useCallback:fn=>fn,useEffect:fn=>effects.push(fn)}
 const Comp=load(file,{react:hooks,'@/lib/pedidos-seguimiento-ui':ui,'./EstadoPedido':{default:Badge},'@/components/pedidos/EstadoPedido':{default:Badge},...extra}).default
 const render=props=>{cursor=0;refCursor=0;return Comp(props)}
 function all(n,fn){if(Array.isArray(n))return n.flatMap(v=>all(v,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...all(n.props.children,fn)]}
 const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='string'?n:n?.props?text(n.props.children):''
 return {render,effects,all,button:(tree,label)=>all(tree,n=>n.type==='button'&&text(n.props.children)===label)[0],html:tree=>renderToStaticMarkup(tree)}
}
test('Mis pedidos muestra estado real, producto y fecha sin publicar identidad/pago/PII y diferencia fallo de vacío',async()=>{
 const original=global.fetch,calls=[]
 const h=harness('src/components/pedidos/MisPedidos.tsx')
 let reply=r({estado:'lista',pedidos:[ownRow]})
 global.fetch=async(url,opts)=>{calls.push([url,opts]);return reply}
 try{
  assert.match(h.html(h.render()),/Comprobando tus pedidos/)
  h.effects[0]();await tick()
  let tree=h.render(),html=h.html(tree)
  assert.match(html,/Mis pedidos/);assert.match(html,/Enviado/);assert.match(html,/Cartera de muestra/);assert.match(html,/02\/12\/2026/);assert.match(html,/Estados informados por Flor/);assert.doesNotMatch(html,new RegExp(own+'|pay_|compradora|Teléfono'))
  assert.equal(calls[0][0],'/api/afiliadas/pedidos');assert.equal(calls[0][1].method,undefined);assert.equal(calls[0][1].cache,'no-store')
  reply=r({error:'private buyer field'},503);h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();html=h.html(tree);assert.match(html,/No pudimos comprobar tus pedidos/);assert.doesNotMatch(html,/Cartera de muestra|Todavía no hay pedidos|private buyer field/)
  reply=r({estado:'lista',pedidos:[]});h.button(tree,'Actualizar').props.onClick();await tick();html=h.html(h.render());assert.match(html,/Todavía no hay pedidos/)
 }finally{global.fetch=original}
})
const recent={paymentId:id,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',destination:{name:'Compradora de prueba',line1:'Calle ficticia 123',line2:null,city:'Rosario',state:'Santa Fe',postalCode:'2000',country:'AR'},phone:'+54 9 341 2222222',lines:[{id:'li_fixture',productId:'prod_fixture',variantId:'plan_fixture',sku:'sku1',title:'Cartera actual',quantity:1,subtotal:null,discount:null}],charged:{amount:'15000',currency:'ars',decimals:2},refund:null,checkoutConfigurationId:null,shipmentId:null,blocks:[],seguimiento:stored}
const overlap={...stored,fecha:day,producto:{titulo:'Cartera actual'}}
test('Flor ve contacto de afiliada separado de la compradora, consulta histórico duradero y actualiza solamente estado local con CAS',async()=>{
 const original=global.fetch,calls=[];let saveStatus=200
 const h=harness('src/app/admin/pedidos/PedidosWhop.tsx')
 global.fetch=async(url,opts={})=>{
  calls.push([url,opts])
  if(url==='/api/admin/pedidos/whop')return r({estado:'lista',pedidos:[recent],sinClasificar:0})
  if(opts.method==='POST')return r(saveStatus===200?{seguimiento:{id,estado:'enviado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false}}:{error:'conflict'},saveStatus)
  return r({estado:'lista',pedidos:[overlap,oldStored]})
 }
 const props={habilitado:true,seguimientoHabilitado:true}
 try{
  h.render(props);h.effects[0]();await tick();let tree=h.render(props)
  assert.match(h.html(tree),/Cartera anterior/);assert.match(h.html(tree),/Seguimientos guardados/)
  h.button(tree,'Consultar ventas').props.onClick();await tick();tree=h.render(props);let html=h.html(tree)
  assert.match(html,/Compradora de prueba/);assert.match(html,/Teléfono de la compradora/);assert.match(html,/Afiliada de esta venta/);assert.match(html,/Afiliada ejemplo/);assert.match(html,/https:\/\/wa\.me\/5493411111111/);assert.doesNotMatch(html,/https:\/\/wa\.me\/5493412222222/)
  assert.equal((html.match(/Cartera actual/g)||[]).length,1);assert.match(html,/Cartera anterior/)
  function control(tree,paymentId){return h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===paymentId)[0]}
  let a=control(tree,id);assert.equal(a.props.s.estado,'preparando');a.props.onElegir('enviado');tree=h.render(props);a=control(tree,id);assert.equal(a.props.elegido,'enviado');a.props.onGuardar();await tick();tree=h.render(props);html=h.html(tree)
  assert.match(html,/Seguimiento guardado/);assert.equal(control(tree,id).props.s.estado,'enviado')
  const writes=calls.filter(([url,opts])=>url==='/api/admin/pedidos/seguimiento'&&opts.method==='POST')
  assert.equal(writes.length,1);assert.deepEqual(JSON.parse(writes[0][1].body),{id,revision:1,estado:'enviado',enlacePagoEnvio:null})
  saveStatus=409;a=control(tree,id);a.props.onElegir('entregado');tree=h.render(props);control(tree,id).props.onGuardar();await tick();tree=h.render(props)
  const stale=control(tree,id);assert.equal(stale.props.s.estado,'enviado');assert.equal(stale.props.bloqueado,true);assert.match(h.html(tree),/El pedido cambió/)
  const prior=calls.length;stale.props.onGuardar();await tick();assert.equal(calls.length,prior)
 }finally{global.fetch=original}
})
test('el Reto solo monta el mismo componente en Mi negocio con afiliación activa; no tracking carrier ni acceso buyer en alumna',()=>{
 const page=read('src/app/reto-diciembre/page.tsx'),classroom=read('src/app/reto-diciembre/RetoClassroom.tsx'),ownComponent=read('src/components/pedidos/MisPedidos.tsx')
 assert.match(page,/ventas=\{activa\?<RetoVentasCliente[^>]+seguimientoHabilitado=\{process\.env\.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED==='true'&&process\.env\.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY==='true'\}/);assert.doesNotMatch(page,/<MisPedidos\s*\//)
 assert.match(classroom,/\{pedidos\}\s*\{ventas\}/)
 assert.match(ownComponent,/\/api\/afiliadas\/pedidos/);assert.doesNotMatch(ownComponent,/paymentId|destination|phone|whatsapp|\/api\/admin\//)
})

const enlaceEjemplo='https://www.andreani.com/pago/ejemplo'
test('enlaces de pago opcionales: solo ruta HTTPS exacta de Andreani, sin exponer fuera de pago pendiente',()=>{
 assert.equal(ui.enlacePagoEnvioUI(enlaceEjemplo),enlaceEjemplo)
 for(const v of [null,'https://andreani.com/','http://andreani.com/pago','https://andreani.com.example/pago','https://usuario@andreani.com/pago','https://andreani.com:443/pago','https://andreani.com/pago?token=abc','https://andreani.com/pago#foo','https://andreani.com/%70ago','https://andreani.com//pago','https://andreani.com/pago/../abc',' https://andreani.com/pago','https://andreani.com/'+ 'a'.repeat(500)])assert.equal(ui.enlacePagoEnvioUI(v),null)
 assert.equal(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[{...ownRow,enlacePagoEnvio:enlaceEjemplo}]}),null)
 const p={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo}
 assert.deepEqual(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[p]}),[p])
 assert.equal(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[{...p,enlacePagoEnvio:'http://example.invalid/pago'}]}),null)
 assert.equal(ui.confirmarSeguimientoAdminUI({id,estado:'envio_pago_pendiente',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false},stored,'envio_pago_pendiente',enlaceEjemplo),null)
})
test('Flor puede registrar pago de envío pendiente, cambiar solo enlace y retirarlo con cambio de estado; no envío automático',async()=>{
 const original=global.fetch,calls=[];let state={...stored,estado:'envio_pago_pendiente'}
 const h=harness('src/app/admin/pedidos/PedidosWhop.tsx'),props={habilitado:true,seguimientoHabilitado:true}
 global.fetch=async(url,opts={})=>{calls.push([url,opts]);if(url==='/api/admin/pedidos/whop')return r({estado:'lista',pedidos:[{...recent,seguimiento:state}],sinClasificar:0});if(opts.method==='POST'){const payload=JSON.parse(opts.body);state={...state,estado:payload.estado,revision:state.revision+1,enlacePagoEnvio:payload.enlacePagoEnvio};return r({seguimiento:state})}return r({estado:'lista',pedidos:[{...overlap,...state}]})}
 const control=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0]
 try{
  h.render(props);h.effects[0]();await tick();let tree=h.render(props)
  assert.match(h.html(tree),/Pago de envío pendiente/);assert.match(h.html(tree),/Enlace de pago del envío \(opcional\)/)
  control(tree).props.onEnlace('https://example.invalid/pago');tree=h.render(props);assert.match(h.html(tree),/Ingresá un enlace admitido/);control(tree).props.onGuardar();await tick()
  assert.equal(calls.filter(([url,opts])=>url==='/api/admin/pedidos/seguimiento'&&opts.method==='POST').length,0)
  control(tree).props.onEnlace(enlaceEjemplo);tree=h.render(props);control(tree).props.onGuardar();await tick();tree=h.render(props)
  assert.equal(control(tree).props.s.enlacePagoEnvio,enlaceEjemplo);assert.equal(control(tree).props.s.estado,'envio_pago_pendiente');assert.match(h.html(tree),/Seguimiento guardado/)
  control(tree).props.onElegir('preparando');tree=h.render(props);assert.match(h.html(tree),/se retira este enlace/);control(tree).props.onGuardar();await tick();tree=h.render(props)
  assert.equal(control(tree).props.s.enlacePagoEnvio,null);assert.equal(control(tree).props.s.estado,'preparando')
  const writes=calls.filter(([url,opts])=>url==='/api/admin/pedidos/seguimiento'&&opts.method==='POST').map(([,opts])=>JSON.parse(opts.body))
  assert.deepEqual(writes,[{id,revision:1,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo},{id,revision:2,estado:'preparando',enlacePagoEnvio:null}]);assert.ok(calls.every(([url])=>url.startsWith('/api/admin/')))
 }finally{global.fetch=original}
})
test('afiliada acreditada ve solo el enlace pendiente de su propio pedido, con botón copiar (sin cobro ni envío automático)',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo}
 global.fetch=async(url,opts)=>{calls.push([url,opts]);return r({estado:'lista',pedidos:[row]})}
 try{
  h.render();h.effects[0]();await tick();let tree=h.render(),html=h.html(tree);assert.match(html,/Pago de envío pendiente/);assert.match(html,/Copiar enlace/);assert.ok(html.includes(enlaceEjemplo));assert.doesNotMatch(html,/href=|Teléfono|compradora|pay_/)
  row={...row,enlacePagoEnvio:null};h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();html=h.html(tree);assert.match(html,/todavía no dejó el enlace/);assert.doesNotMatch(html,/Copiar enlace/)
  row={...row,estado:'preparando'};h.button(tree,'Actualizar').props.onClick();await tick();html=h.html(h.render());assert.match(html,/Preparando/);assert.doesNotMatch(html,/Copiar enlace|Pago del envío|andreani/)
  assert.ok(calls.every(([url])=>url==='/api/afiliadas/pedidos'))
 }finally{global.fetch=original}
})

test('confirmar aviso de afiliada exige respuesta exacta, revisión nueva, mismo pedido y sin enlace; nunca lo marca pagado',()=>{
 const p={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo}
 const s={id:own,estado:'envio_pago_informado',revision:p.revision+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true}
 assert.deepEqual(ui.confirmarPagoInformadoUI({seguimiento:s},p),{...p,...s})
 for(const bad of [{...s,comprobanteDisponible:false},{...s,estado:'entregado'},{...s,revision:p.revision},{...s,id:'00000000-0000-4000-8000-000000000002'},{...s,enlacePagoEnvio:enlaceEjemplo},{...s,actualizadoAt:null},{...s,phone:'privado'}])assert.equal(ui.confirmarPagoInformadoUI({seguimiento:bad},p),null)
 assert.equal(ui.confirmarPagoInformadoUI({seguimiento:s,compradora:'privado'},p),null)
 assert.equal(ui.confirmarPagoInformadoUI({seguimiento:s},ownRow),null)
 assert.deepEqual(ui.confirmarPagoInformadoUI({seguimiento:{...s,revision:1}}, {...ownRow,estado:'recibido',revision:0,actualizadoAt:null}),{...ownRow,...s,revision:1})
})
test('afiliada adjunta comprobante de una venta propia desde recibido; exige archivo válido y confirma solo revisión',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...ownRow,estado:'recibido',revision:0,actualizadoAt:null},status=200
 const proof=new File([new Uint8Array([1,2,3])],'recibo.png',{type:'image/png'})
 global.fetch=async(url,opts)=>{calls.push([url,opts]);if(opts.method==='POST'){if(status!==200)return r({error:'private'},status);const s={id:row.id,estado:'envio_pago_informado',revision:row.revision+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true};row={...row,...s};return r({seguimiento:s})}return r({estado:'lista',pedidos:[row]})}
 const card=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='TarjetaPedido')[0]
 try{
  h.render();h.effects[0]();await tick();let tree=h.render(),html=h.html(tree);assert.match(html,/Envío pagado/);assert.doesNotMatch(html,/Enviar comprobante a Flor/)
  card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onSolicitar();tree=h.render();html=h.html(tree);assert.match(html,/Enviar comprobante a Flor/);assert.match(html,/Flor lo revise antes del despacho/);assert.match(html,/accept="image\/jpeg,image\/png,image\/webp"/)
  card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onArchivo(new File(['wrong'],'receipt.pdf',{type:'application/pdf'}));tree=h.render();assert.match(h.html(tree),/Usá una imagen JPG/);card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onCancelar();tree=h.render();assert.doesNotMatch(h.html(tree),/Enviar comprobante a Flor/)
  card(tree).props.onSolicitar();tree=h.render();card(tree).props.onArchivo(proof);tree=h.render();card(tree).props.onInformar();await tick();tree=h.render();html=h.html(tree)
  assert.match(html,/Comprobante enviado · pendiente de revisión por Flor/);assert.doesNotMatch(html,/Copiar enlace|andreani|Enviado|Entregado/)
  const writes=calls.filter(([,o])=>o.method==='POST');assert.equal(writes.length,1);assert.equal(writes[0][1].headers,undefined);assert.equal(writes[0][1].body.get('id'),own);assert.equal(writes[0][1].body.get('revision'),'0');assert.equal(writes[0][1].body.get('comprobante').name,'recibo.png');assert.ok(calls.every(([u])=>u==='/api/afiliadas/pedidos'))
  h.button(tree,'Actualizar').props.onClick();await tick();assert.match(h.html(h.render()),/pendiente de revisión por Flor/)
  row={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:null};status=409;tree=h.render();h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();card(tree).props.onSolicitar();tree=h.render();card(tree).props.onArchivo(proof);tree=h.render();card(tree).props.onInformar();await tick();html=h.html(h.render());assert.match(html,/No pudimos confirmar el comprobante/);assert.doesNotMatch(html,/pendiente de revisión por Flor|Copiar enlace|private/)
 }finally{global.fetch=original}
})
test('Flor recibe el comprobante privado y debe confirmar su revisión antes de preparar; el documento no acredita el cobro automáticamente', async()=>{
 const original=global.fetch,calls=[];let state={...stored,estado:'envio_pago_informado',comprobanteDisponible:true};const h=harness('src/app/admin/pedidos/PedidosWhop.tsx'),props={habilitado:true,seguimientoHabilitado:true}
 global.fetch=async(url,opts={})=>{calls.push([url,opts]);if(url==='/api/admin/pedidos/whop')return r({estado:'lista',pedidos:[{...recent,seguimiento:state}],sinClasificar:0});if(opts.method==='POST'){const payload=JSON.parse(opts.body);state={...state,estado:payload.estado,revision:state.revision+1,enlacePagoEnvio:payload.enlacePagoEnvio,comprobanteRevisado:payload.comprobanteRevisado===true};return r({seguimiento:state})}return r({estado:'lista',pedidos:[{...overlap,...state}]})}
 const control=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0]
 try{
  h.render(props);h.effects[0]();await tick();let tree=h.render(props),html=h.html(tree)
  assert.match(html,/Envío pagado informado · comprobante pendiente de revisión/);assert.match(html,/\/api\/admin\/pedidos\/seguimiento\/pay_Example123\/comprobante/)
  control(tree).props.onElegir('preparando');tree=h.render(props);html=h.html(tree);assert.match(html,/Revisé el comprobante y confirmé el pago del envío/);control(tree).props.onGuardar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  control(tree).props.onRevisar(true);tree=h.render(props);control(tree).props.onGuardar();await tick();tree=h.render(props);html=h.html(tree)
  assert.match(html,/Comprobante de envío revisado por Flor/);assert.equal(control(tree).props.s.estado,'preparando');assert.equal(control(tree).props.s.comprobanteRevisado,true)
  assert.deepEqual(calls.filter(([,o])=>o.method==='POST').map(([,o])=>JSON.parse(o.body)),[{id,revision:1,estado:'preparando',enlacePagoEnvio:null,comprobanteRevisado:true}])
  assert.equal(ui.leerSeguimientoAdminUI({...state,comprobanteDisponible:false},id),null)
 }finally{global.fetch=original}
})
