/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const dataUI=load('src/lib/pedidos-datos-envio-ui.ts')
const ui=load('src/lib/pedidos-seguimiento-ui.ts',{'./pedidos-datos-envio-ui':dataUI})
const Form=load('src/components/pedidos/DatosEnvioForm.tsx',{'@/lib/pedidos-datos-envio-ui':dataUI})
const envioVacio={datos:null,referenciaWhop:null,cubiertoPorFlor:false,estado:'incompleto',origen:'manual',revision:0}
const envioCompleto=(revision,cubiertoPorFlor=false)=>({...envioVacio,estado:'completo',revision,cubiertoPorFlor})
const datosValidos={...dataUI.datosEnvioVacios(),nombre:'Ana',apellido:'Ejemplo',dni:'12345678',telefono:'+54 9 341 1234567',email:'ana@example.invalid',provincia:'Santa Fe',localidad:'Rosario',calle:'Calle Ejemplo',altura:'123',cp:'2000'}
const detalleVacio={...envioVacio,datos:{...dataUI.datosEnvioVacios(),provincia:'Santa Fe',localidad:'Rosario',cp:'2000'},referenciaWhop:{nombre:'Ana Ejemplo',direccion:'Calle Ejemplo 123',linea2:null}}
const Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui}).default
const id='pay_Example123',oldId='pay_ExampleOlder',own='00000000-0000-4000-8000-000000000001',day='2026-12-02',stamp='2026-12-03T15:01:00Z'
const afiliada={nombre:'Afiliada ejemplo',whatsapp:'+54 9 341 1111111'}
const stored={id, estado:'preparando',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,afiliada,editable:true,envio:envioVacio}
const oldStored={...stored,id:oldId,estado:'en_camino',revision:2,fecha:'2026-12-01',producto:{titulo:'Cartera anterior'}}
const ownRow={id:own,estado:'enviado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,envio:envioVacio,fecha:day,producto:{titulo:'Cartera de muestra'}}
const r=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data})
const tick=()=>new Promise(r=>setImmediate(r))
test('contrato UI distingue estado inicial no guardado, revisión exacta, estado editable y WhatsApp explícito',()=>{
 assert.deepEqual(Object.values(ui.ESTADOS_SEGUIMIENTO_PEDIDO),['Recibido','Pago de envío pendiente','Pago de envío informado','Preparando','Listo para retirar','Enviado','En camino','Entregado','Incidencia'])
 assert.deepEqual(ui.leerSeguimientoAdminUI(stored,id),stored)
 assert.equal(ui.leerSeguimientoAdminUI({...stored,estado:'recibido',revision:0,actualizadoAt:null},id).revision,0)
 for(const bad of [{...stored,id:oldId},{...stored,estado:'falso'},{...stored,revision:0},{...stored,afiliada:{...afiliada,buyer_phone:'private'}},{...stored,editable:undefined}])assert.equal(ui.leerSeguimientoAdminUI(bad,id),null)
 assert.equal(ui.confirmarSeguimientoAdminUI({id,estado:'enviado',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,envio:envioVacio},stored,'enviado',null).estado,'enviado')
 for(const bad of [{id,estado:'enviado',revision:1,actualizadoAt:stamp},{id:oldId,estado:'enviado',revision:2,actualizadoAt:stamp},{id,estado:'en_camino',revision:2,actualizadoAt:stamp},{id,estado:'enviado',revision:2,actualizadoAt:null}])assert.equal(ui.confirmarSeguimientoAdminUI({...bad,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,envio:envioVacio},stored,'enviado',null),null)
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
 const Comp=load(file,{react:hooks,'./FormularioClientePedido':{FormularioClienteSocia:()=>null},'@/components/pedidos/FormularioClientePedido':{FormularioClienteFlor:()=>null},'@/lib/pedidos-seguimiento-ui':ui,'./EstadoPedido':{default:Badge},'./ContactoPedido':{default:()=>null},'@/components/pedidos/EstadoPedido':{default:Badge},'@/lib/pedidos-datos-envio-ui':dataUI,'./DatosEnvioForm':Form,'@/components/pedidos/DatosEnvioForm':Form,'@/components/reto/ComisionesInternas':{ComisionesInternasAdmin:()=>null},'@/lib/reto-comisiones-internas':{importePedidoComisionInterna:()=>null},...extra}).default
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
  if(opts.method==='POST')return r(saveStatus===200?{seguimiento:{id,estado:'listo_para_retirar',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,envio:envioVacio}}:{error:'conflict'},saveStatus)
  return r({estado:'lista',pedidos:[overlap,oldStored]})
 }
 const props={habilitado:true,seguimientoHabilitado:true}
 try{
  h.render(props);h.effects[0]();await tick();let tree=h.render(props)
  assert.match(h.html(tree),/Cartera anterior/);assert.match(h.html(tree),/Seguimientos guardados/)
  assert.ok(h.button(tree,'Actualizar pedidos'));let html=h.html(tree)
  assert.match(html,/Compradora de prueba/);assert.match(html,/Teléfono de la compradora/);assert.match(html,/Afiliada de esta venta/);assert.match(html,/Afiliada ejemplo/);assert.match(html,/https:\/\/wa\.me\/5493411111111/);assert.doesNotMatch(html,/https:\/\/wa\.me\/5493412222222/)
  assert.equal((html.match(/Cartera actual/g)||[]).length,1);assert.match(html,/Cartera anterior/)
  function control(tree,paymentId){return h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===paymentId)[0]}
  let a=control(tree,id);assert.equal(a.props.s.estado,'preparando');a.props.onElegir('listo_para_retirar');tree=h.render(props);a=control(tree,id);assert.equal(a.props.elegido,'listo_para_retirar');a.props.onGuardar();await tick();tree=h.render(props);html=h.html(tree)
  assert.match(html,/Seguimiento guardado/);assert.equal(control(tree,id).props.s.estado,'listo_para_retirar')
  const writes=calls.filter(([url,opts])=>url==='/api/admin/pedidos/seguimiento'&&opts.method==='POST')
  assert.equal(writes.length,1);assert.deepEqual(JSON.parse(writes[0][1].body),{id,revision:1,estado:'listo_para_retirar',enlacePagoEnvio:null})
  saveStatus=409;a=control(tree,id);a.props.onElegir('entregado');tree=h.render(props);control(tree,id).props.onGuardar();await tick();tree=h.render(props)
  const stale=control(tree,id);assert.equal(stale.props.s.estado,'listo_para_retirar');assert.equal(stale.props.bloqueado,true);assert.match(h.html(tree),/El pedido cambió/)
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
 assert.equal(ui.confirmarSeguimientoAdminUI({id,estado:'envio_pago_pendiente',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,envio:envioVacio},stored,'envio_pago_pendiente',enlaceEjemplo),null)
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
  control(tree).props.onElegir('recibido');tree=h.render(props);assert.match(h.html(tree),/se retira este enlace/);control(tree).props.onGuardar();await tick();tree=h.render(props)
  assert.equal(control(tree).props.s.enlacePagoEnvio,null);assert.equal(control(tree).props.s.estado,'recibido')
  const writes=calls.filter(([url,opts])=>url==='/api/admin/pedidos/seguimiento'&&opts.method==='POST').map(([,opts])=>JSON.parse(opts.body))
  assert.deepEqual(writes,[{id,revision:1,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo},{id,revision:2,estado:'recibido',enlacePagoEnvio:null}]);assert.ok(calls.every(([url])=>url.startsWith('/api/admin/')))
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

test('confirmar aviso de afiliada exige respuesta exacta, revisión nueva, mismo pedido y datos completos; nunca lo marca pagado',()=>{
 const p={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:enlaceEjemplo}
 const s={id:own,estado:'envio_pago_informado',revision:p.revision+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true,envio:envioCompleto(p.revision+1)}
 assert.deepEqual(ui.confirmarPagoInformadoUI({seguimiento:s},p),{...p,...s})
 for(const bad of [{...s,comprobanteDisponible:false},{...s,estado:'entregado'},{...s,revision:p.revision},{...s,id:'00000000-0000-4000-8000-000000000002'},{...s,enlacePagoEnvio:enlaceEjemplo},{...s,actualizadoAt:null},{...s,phone:'privado'},{...s,envio:envioVacio}])assert.equal(ui.confirmarPagoInformadoUI({seguimiento:bad},p),null)
 assert.equal(ui.confirmarPagoInformadoUI({seguimiento:s,compradora:'privado'},p),null)
 assert.equal(ui.confirmarPagoInformadoUI({seguimiento:s},ownRow),null)
 const fresh={...ownRow,estado:'recibido',revision:0,actualizadoAt:null}
 assert.deepEqual(ui.confirmarPagoInformadoUI({seguimiento:{...s,revision:1,envio:envioCompleto(1)}},fresh),{...fresh,...s,revision:1,envio:envioCompleto(1)})
 const covered={...p,envio:envioCompleto(p.revision,true)}
 assert.equal(ui.confirmarPagoInformadoUI({seguimiento:{...s,comprobanteDisponible:false,envio:envioCompleto(p.revision+1,true)}},covered).estado,'envio_pago_informado')
})
test('afiliada completa datos y adjunta PDF de una venta propia; no accede a datos de otras ventas y persiste el borrador si falla',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...ownRow,estado:'recibido',revision:0,actualizadoAt:null},status=200
 const proof=new File(['%PDF-synthetic'],'recibo.pdf',{type:'application/pdf'})
 global.fetch=async(url,opts)=>{calls.push([url,opts]);if(opts.method==='POST'){if(status!==200)return r({error:'private'},status);const s={id:row.id,estado:'envio_pago_informado',revision:row.revision+1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:true,envio:envioCompleto(row.revision+1)};row={...row,...s};return r({seguimiento:s})}if(url.includes('?id='))return r({estado:'lista',pedido:{...row,envio:{...(row.envio.estado==='completo'?row.envio:detalleVacio),datos:row.envio.estado==='completo'?datosValidos:detalleVacio.datos}}});return r({estado:'lista',pedidos:[row]})}
 const card=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='TarjetaPedido')[0]
 try{
  h.render();h.effects[0]();await tick();let tree=h.render(),html=h.html(tree);assert.match(html,/Completar datos de envío/);assert.doesNotMatch(html,/Enviar datos y comprobante a Flor|Calle Ejemplo 123/)
  card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onSolicitar();await tick();tree=h.render();html=h.html(tree);assert.match(html,/Enviar datos y comprobante a Flor/);assert.match(html,/Datos ingresados en Whop/);assert.match(html,/DNI/);assert.match(html,/accept="application\/pdf,image\/jpeg,image\/png,image\/webp"/);assert.equal(card(tree).props.datos.nombre,null);assert.equal(card(tree).props.datos.calle,null);assert.equal(card(tree).props.datos.provincia,'Santa Fe')
  card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onDatos(datosValidos);tree=h.render();card(tree).props.onArchivo(new File(['wrong'],'receipt.exe',{type:'application/octet-stream'}));tree=h.render();assert.match(h.html(tree),/Usá un PDF/);card(tree).props.onInformar();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
  card(tree).props.onCancelar();tree=h.render();assert.doesNotMatch(h.html(tree),/Enviar datos y comprobante a Flor/)
  card(tree).props.onSolicitar();await tick();tree=h.render();card(tree).props.onDatos(datosValidos);tree=h.render();card(tree).props.onArchivo(proof);tree=h.render();card(tree).props.onInformar();await tick();tree=h.render();html=h.html(tree)
  assert.match(html,/Envío informado · listo para revisión por Flor/);assert.match(html,new RegExp('/api/afiliadas/pedidos/'+own+'/comprobante'));assert.doesNotMatch(html,/Calle Ejemplo 123|Copiar enlace|andreani|Enviado|Entregado/)
  const writes=calls.filter(([,o])=>o.method==='POST');assert.equal(writes.length,1);assert.equal(writes[0][1].headers,undefined);assert.equal(writes[0][1].body.get('id'),own);assert.equal(writes[0][1].body.get('revision'),'0');assert.deepEqual(JSON.parse(writes[0][1].body.get('datosEnvio')),datosValidos);assert.equal(writes[0][1].body.get('comprobante').name,'recibo.pdf');assert.ok(calls.every(([u])=>u==='/api/afiliadas/pedidos'||u==='/api/afiliadas/pedidos?id='+own))
  h.button(tree,'Actualizar').props.onClick();await tick();assert.match(h.html(h.render()),/listo para revisión por Flor/)
  row={...ownRow,estado:'envio_pago_pendiente',enlacePagoEnvio:null};status=409;tree=h.render();h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();card(tree).props.onSolicitar();await tick();tree=h.render();card(tree).props.onDatos(datosValidos);tree=h.render();card(tree).props.onArchivo(proof);tree=h.render();card(tree).props.onInformar();await tick();tree=h.render();html=h.html(tree);assert.match(html,/No pudimos confirmar el envío/);assert.equal(card(tree).props.archivo,proof);assert.deepEqual(card(tree).props.datos,datosValidos);assert.equal(card(tree).props.bloqueado,true);assert.doesNotMatch(html,/listo para revisión por Flor|Copiar enlace|private/)
 }finally{global.fetch=original}
})
test('Flor recibe el comprobante privado y debe confirmar su revisión antes de preparar; el documento no acredita el cobro automáticamente', async()=>{
 const original=global.fetch,calls=[];let state={...stored,estado:'envio_pago_informado',comprobanteDisponible:true,envio:envioCompleto(stored.revision)};const h=harness('src/app/admin/pedidos/PedidosWhop.tsx'),props={habilitado:true,seguimientoHabilitado:true}
 global.fetch=async(url,opts={})=>{calls.push([url,opts]);if(url==='/api/admin/pedidos/whop')return r({estado:'lista',pedidos:[{...recent,seguimiento:state}],sinClasificar:0});if(opts.method==='POST'){const payload=JSON.parse(opts.body);state={...state,estado:payload.estado,revision:state.revision+1,enlacePagoEnvio:payload.enlacePagoEnvio,comprobanteRevisado:payload.comprobanteRevisado===true};return r({seguimiento:state})}return r({estado:'lista',pedidos:[{...overlap,...state}]})}
 const control=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0]
 try{
  h.render(props);h.effects[0]();await tick();let tree=h.render(props),html=h.html(tree)
  assert.match(html,/Envío pagado informado · comprobante pendiente de revisión/);assert.match(html,/\/api\/admin\/pedidos\/seguimiento\/pay_Example123\/comprobante/)
  control(tree).props.onElegir('preparando');tree=h.render(props);html=h.html(tree);assert.match(html,/Revisé el comprobante y confirmé el pago del envío/);control(tree).props.onGuardar();await tick();assert.equal(calls.filter(([u,o])=>u==='/api/admin/pedidos/seguimiento'&&o.method==='POST').length,0)
  control(tree).props.onRevisar(true);tree=h.render(props);control(tree).props.onGuardar();await tick();tree=h.render(props);html=h.html(tree)
  assert.match(html,/Comprobante de envío revisado por Flor/);assert.equal(control(tree).props.s.estado,'preparando');assert.equal(control(tree).props.s.comprobanteRevisado,true)
  assert.deepEqual(calls.filter(([u,o])=>u==='/api/admin/pedidos/seguimiento'&&o.method==='POST').map(([,o])=>JSON.parse(o.body)),[{id,revision:1,estado:'preparando',enlacePagoEnvio:null,comprobanteRevisado:true}])
  assert.equal(ui.leerSeguimientoAdminUI({...state,comprobanteDisponible:false},id),null)
 }finally{global.fetch=original}
})

test('campos enviados coinciden con datos requeridos de Andreani y comprobante permitido',()=>{
 assert.deepEqual(dataUI.normalizarDatosEnvioUI({...datosValidos,dni:'12.345.678',cp:'s2000abc'}),{...datosValidos,cp:'S2000ABC'})
 for(const d of [{...datosValidos,dni:'123'},{...datosValidos,telefono:'ABC12345678'},{...datosValidos,email:'a@@b.invalid'},{...datosValidos,cp:'N/A'},{...datosValidos,calle:'-'},{...datosValidos,altura:'ABC'}])assert.equal(dataUI.normalizarDatosEnvioUI(d),null)
 assert.ok(dataUI.normalizarDatosEnvioUI({...datosValidos,sinNumero:true,altura:null}))
 assert.ok(dataUI.comprobanteEnvioValidoUI(new File(['x'],'a.pdf',{type:'application/pdf'})))
 assert.equal(dataUI.comprobanteEnvioValidoUI(new File([new Uint8Array(3*1024*1024+1)],'a.png',{type:'image/png'})),false)
 assert.equal(ui.requiereDatosDespachoUI(stored,'enviado'),true)
 assert.equal(ui.requiereDatosDespachoUI({...stored,estado:'recibido'},'preparando'),true)
 assert.equal(ui.requiereEntregaPreviaUI(stored,'entregado'),true)
 assert.equal(ui.requiereRevisionComprobanteUI({...stored,comprobanteDisponible:true},'listo_para_retirar'),false)
 assert.equal(ui.requiereDatosDespachoUI(stored,'listo_para_retirar'),false)
 assert.equal(ui.requiereDatosDespachoUI({...stored,envio:envioCompleto(stored.revision,true)},'enviado'),false)
 assert.equal(ui.requiereRevisionComprobanteUI({...stored,envio:envioCompleto(stored.revision,true)},'enviado'),false)
})
test('Flor completa una venta directa, confirma cobertura de envío anterior sin inventar afiliada ni comprobante, y recién entonces despacha',async()=>{
 const original=global.fetch,calls=[];let state={...stored,estado:'recibido',revision:1,afiliada:null};const h=harness('src/app/admin/pedidos/PedidosWhop.tsx'),props={habilitado:true,seguimientoHabilitado:true}
 global.fetch=async(url,opts={})=>{calls.push([url,opts]);if(url==='/api/admin/pedidos/whop')return r({estado:'lista',pedidos:[{...recent,seguimiento:state}],sinClasificar:0});if(opts.method==='POST'){const payload=JSON.parse(opts.body);state={...state,estado:payload.estado,revision:state.revision+1,enlacePagoEnvio:payload.enlacePagoEnvio,envio:payload.datosEnvio?envioCompleto(state.revision+1,payload.envioCubierto===true):state.envio};return r({seguimiento:state})}if(url.includes('?id='))return r({estado:'lista',pedido:{...state,envio:{...detalleVacio,...state.envio,datos:detalleVacio.datos,referenciaWhop:detalleVacio.referenciaWhop}}});return r({estado:'lista',pedidos:[{...overlap,...state}]})}
 const control=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0]
 const form=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='DatosEnvioAdmin'&&n.props.s?.id===id)[0]
 try{
 h.render(props);h.effects[0]();await tick();let tree=h.render(props)
 assert.doesNotMatch(h.html(tree),/12345678|Ana Ejemplo/);control(tree).props.onElegir('enviado');tree=h.render(props);control(tree).props.onGuardar();await tick();assert.equal(calls.filter(([u,o])=>u==='/api/admin/pedidos/seguimiento'&&o.method==='POST').length,0)
 form(tree).props.onAbrir();await tick();tree=h.render(props);assert.match(h.html(tree),/Confirmo que este pedido ofrecía envío gratis/)
 form(tree).props.onDatos(datosValidos);tree=h.render(props);form(tree).props.onCubierto(true);tree=h.render(props);form(tree).props.onGuardar();await tick();tree=h.render(props)
 assert.match(h.html(tree),/Envío cubierto por Flor/);assert.match(h.html(tree),/Sin afiliada comprobada/);assert.doesNotMatch(h.html(tree),/12345678|Ver comprobante de envío/)
 control(tree).props.onElegir('enviado');tree=h.render(props);control(tree).props.onGuardar();await tick();tree=h.render(props);assert.equal(control(tree).props.s.estado,'enviado')
 const writes=calls.filter(([u,o])=>u==='/api/admin/pedidos/seguimiento'&&o.method==='POST').map(([,o])=>JSON.parse(o.body))
 assert.deepEqual(writes,[{id,revision:1,estado:'recibido',enlacePagoEnvio:null,datosEnvio:datosValidos,envioCubierto:true},{id,revision:2,estado:'enviado',enlacePagoEnvio:null}])
 }finally{global.fetch=original}
})

const modoEnvio=(modalidad)=>({...envioVacio,modalidad})
const nuevoPedido={...ownRow,estado:'recibido',revision:0,actualizadoAt:null,envio:modoEnvio(null)}
const baseGuardada=(row)=>{const {fecha,producto,...base}=row;return base}
test('modalidad explícita nunca se presume; seller habilita despacho sin comprobante y cliente histórico mantiene evidencia',()=>{
 assert.equal(ui.puedeElegirModalidadEnvioUI(nuevoPedido),true);assert.equal(ui.puedeElegirVendedoraEnvioUI(nuevoPedido),true);assert.equal(ui.puedeInformarPagoEnvioUI(nuevoPedido),false)
 const anterior={...ownRow,estado:'envio_pago_informado',comprobanteDisponible:true,envio:{...envioCompleto(2),modalidad:null}}
 assert.equal(ui.puedeElegirModalidadEnvioUI(anterior),true);assert.equal(ui.puedeElegirVendedoraEnvioUI(anterior),false)
 assert.equal(ui.puedeElegirModalidadEnvioUI({...anterior,estado:'enviado'}),false)
 assert.equal(ui.puedeElegirModalidadEnvioUI({...nuevoPedido,envio:envioVacio}),false)
 const vendor={...stored,estado:'recibido',envio:modoEnvio('vendedora')}
 for(const estado of ['preparando','enviado','en_camino']){assert.equal(ui.requiereDatosDespachoUI(vendor,estado),false);assert.equal(ui.requiereRevisionComprobanteUI(vendor,estado),false)}
 assert.equal(ui.requiereDatosDespachoUI({...vendor,envio:modoEnvio(null)},'enviado'),true)
 const saved={...baseGuardada(nuevoPedido),revision:1,actualizadoAt:stamp,envio:modoEnvio('vendedora')}
 assert.equal(ui.confirmarModalidadEnvioUI({seguimiento:saved},nuevoPedido,'vendedora').envio.modalidad,'vendedora')
 for(const bad of [{...saved,revision:2},{...saved,envio:modoEnvio('clienta')},{...saved,envio:{...modoEnvio('vendedora'),datos:datosValidos}},{...saved,comprobanteDisponible:true},{...saved,estado:'envio_pago_informado'}])assert.equal(ui.confirmarModalidadEnvioUI({seguimiento:bad},nuevoPedido,'vendedora'),null)
 const selected={...baseGuardada(anterior),revision:3,envio:{...anterior.envio,modalidad:'clienta'}}
 assert.equal(ui.confirmarModalidadEnvioUI({seguimiento:selected},anterior,'clienta').comprobanteDisponible,true)
 assert.equal(ui.confirmarModalidadEnvioUI({seguimiento:{...selected,envio:{...anterior.envio,modalidad:'vendedora'}}},anterior,'vendedora'),null)
 assert.equal(ui.leerPedidosPropiosUI({estado:'lista',pedidos:[{...nuevoPedido,envio:modoEnvio('otro')}]}),null)
})
test('alumna elige envío a la vendedora, confirma una sola vez y nunca debe cargar datos o comprobante',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...nuevoPedido,estado:'envio_pago_pendiente',revision:1,actualizadoAt:stamp,enlacePagoEnvio:enlaceEjemplo}
 global.fetch=async(url,opts)=>{calls.push([url,opts]);if(opts.method==='POST'){assert.deepEqual([...opts.body.keys()],['id','revision','modalidad']);assert.equal(opts.body.get('modalidad'),'vendedora');row={...row,estado:'recibido',revision:2,actualizadoAt:stamp,enlacePagoEnvio:null,envio:modoEnvio('vendedora')};return r({seguimiento:baseGuardada(row)})}return r(url.includes('?id=')?{estado:'lista',pedido:row}:{estado:'lista',pedidos:[row]})}
 const card=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='TarjetaPedido')[0]
 try{h.render();h.effects[0]();await tick();let tree=h.render(),html=h.html(tree);assert.match(html,/Envío a la vendedora/);assert.match(html,/Envío a la clienta/);assert.match(html,/Guardar destino/);assert.doesNotMatch(html,/Copiar enlace|Adjuntar comprobante|Datos para Andreani|checked=""/)
 card(tree).props.onConfirmarModalidad();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,0)
 card(tree).props.onElegirModalidad('vendedora');tree=h.render();assert.equal(card(tree).props.modalidadElegida,'vendedora');assert.equal(calls.length,1)
 card(tree).props.onConfirmarModalidad();card(tree).props.onConfirmarModalidad();await tick();tree=h.render();html=h.html(tree)
 assert.match(html,/Flor organizará el envío a la vendedora/);assert.doesNotMatch(html,/Guardar destino|Completar datos de envío|Adjuntar comprobante|Pago de envío pendiente|Copiar enlace/)
 assert.deepEqual(calls.map(([url,o])=>[url,o.method??'GET']),[['/api/afiliadas/pedidos','GET'],['/api/afiliadas/pedidos','POST'],['/api/afiliadas/pedidos?id='+own,'GET']])
 }finally{global.fetch=original}
})
test('cliente seleccionado conserva estado y abre formulario exacto; segundo envío exige datos y comprobante sin repetir modalidad',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...nuevoPedido},writes=0;const proof=new File(['fake-pdf'],'recibo.pdf',{type:'application/pdf'})
 global.fetch=async(url,opts)=>{calls.push([url,opts]);if(opts.method==='POST'){writes++;if(writes===1){assert.deepEqual([...opts.body.keys()],['id','revision','modalidad']);assert.equal(opts.body.get('modalidad'),'clienta');row={...row,revision:1,actualizadoAt:stamp,envio:modoEnvio('clienta')}}else{assert.deepEqual([...opts.body.keys()],['id','revision','datosEnvio','comprobante']);assert.equal(opts.body.get('revision'),'1');row={...row,estado:'envio_pago_informado',revision:2,comprobanteDisponible:true,envio:{...envioCompleto(2),modalidad:'clienta'}}}return r({seguimiento:baseGuardada(row)})}if(url.includes('?id='))return r({estado:'lista',pedido:{...row,envio:{...detalleVacio,modalidad:row.envio.modalidad}}});return r({estado:'lista',pedidos:[row]})}
 const card=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='TarjetaPedido')[0]
 try{h.render();h.effects[0]();await tick();let tree=h.render();card(tree).props.onElegirModalidad('clienta');tree=h.render();card(tree).props.onConfirmarModalidad();await tick();tree=h.render();assert.match(h.html(tree),/Datos para Andreani/);assert.match(h.html(tree),/Adjuntar comprobante/);assert.equal(card(tree).props.datos.provincia,'Santa Fe')
 card(tree).props.onDatos(datosValidos);tree=h.render();card(tree).props.onInformar();await tick();assert.equal(writes,1);card(tree).props.onArchivo(proof);tree=h.render();card(tree).props.onInformar();await tick();tree=h.render()
 assert.equal(writes,2);assert.match(h.html(tree),/Envío informado · listo para revisión por Flor/);assert.equal(card(tree).props.pedido.envio.modalidad,'clienta')
 }finally{global.fetch=original}
})
test('destino ambiguo requiere relectura antes de retry y conserva radio; histórico no obliga cambio',async()=>{
 const original=global.fetch,calls=[];const h=harness('src/components/pedidos/MisPedidos.tsx')
 let row={...nuevoPedido},fail=true
 global.fetch=async(url,opts)=>{calls.push([url,opts]);if(opts.method==='POST'){if(fail)return r({},409);row={...row,revision:1,actualizadoAt:stamp,envio:modoEnvio('vendedora')};return r({seguimiento:baseGuardada(row)})}return r(url.includes('?id=')?{estado:'lista',pedido:row}:{estado:'lista',pedidos:[row]})}
 const card=tree=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='TarjetaPedido')[0]
 try{h.render();h.effects[0]();await tick();let tree=h.render();card(tree).props.onElegirModalidad('vendedora');tree=h.render();card(tree).props.onConfirmarModalidad();await tick();tree=h.render();assert.match(h.html(tree),/Volver a comprobar el destino/);assert.equal(card(tree).props.modalidadElegida,'vendedora');card(tree).props.onConfirmarModalidad();await tick();assert.equal(calls.filter(([,o])=>o.method==='POST').length,1)
 card(tree).props.onComprobarModalidad();await tick();tree=h.render();assert.equal(card(tree).props.modalidadBloqueada,false);assert.equal(card(tree).props.modalidadElegida,'vendedora')
 fail=false;card(tree).props.onConfirmarModalidad();await tick();tree=h.render();assert.match(h.html(tree),/Flor organizará el envío/)
 row={...ownRow,estado:'envio_pago_informado',comprobanteDisponible:true,envio:{...envioCompleto(2),modalidad:null}};h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();assert.match(h.html(tree),/Destino sin definir · pedido anterior/);assert.match(h.html(tree),/Envío a la clienta/);assert.doesNotMatch(h.html(tree),/Envío a la vendedora/);assert.match(h.html(tree),/Ver comprobante guardado/)
 row={...row,estado:'enviado'};h.button(tree,'Actualizar').props.onClick();await tick();tree=h.render();assert.match(h.html(tree),/Destino sin definir · pedido anterior/);assert.doesNotMatch(h.html(tree),/Guardar destino/)
 }finally{global.fetch=original}
})
