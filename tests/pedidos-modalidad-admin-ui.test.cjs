/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const dataUI=load('src/lib/pedidos-datos-envio-ui.ts'),ui=load('src/lib/pedidos-seguimiento-ui.ts',{'./pedidos-datos-envio-ui':dataUI})
const Form=load('src/components/pedidos/DatosEnvioForm.tsx',{'@/lib/pedidos-datos-envio-ui':dataUI})
const Badge=load('src/components/pedidos/EstadoPedido.tsx',{'@/lib/pedidos-seguimiento-ui':ui}).default
function harness(){
 const vals=[],refs=[],effects=[];let cursor=0,refCursor=0
 const hooks={useState:v=>{const i=cursor++;if(!(i in vals))vals[i]=typeof v==='function'?v():v;return [vals[i],next=>{vals[i]=typeof next==='function'?next(vals[i]):next}]},useRef:v=>{const i=refCursor++;return refs[i]??={current:v}},useCallback:fn=>fn,useEffect:fn=>effects.push(fn)}
 const {default:Comp,coincideModalidadEntrega}=load('src/app/admin/pedidos/PedidosWhop.tsx',{react:hooks,'./FormularioClientePedido':{FormularioClienteSocia:()=>null},'@/components/pedidos/FormularioClientePedido':{FormularioClienteFlor:()=>null},'@/lib/pedidos-seguimiento-ui':ui,'@/components/pedidos/EstadoPedido':{default:Badge},'@/lib/pedidos-datos-envio-ui':dataUI,'@/components/pedidos/DatosEnvioForm':Form,'@/components/reto/ComisionesInternas':{ComisionesInternasAdmin:()=>null},'@/lib/reto-comisiones-internas':{importePedidoComisionInterna:()=>null}})
 const render=()=>{cursor=0;refCursor=0;return Comp({habilitado:true,seguimientoHabilitado:true})}
 function all(n,fn){if(Array.isArray(n))return n.flatMap(v=>all(v,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...all(n.props.children,fn)]}
 const text=n=>Array.isArray(n)?n.map(text).join(''):typeof n==='string'?n:n?.props?text(n.props.children):''
 return {render,effects,all,coincideModalidadEntrega,button:(tree,label)=>all(tree,n=>n.type==='button'&&text(n.props.children)===label)[0],modalidad:tree=>all(tree,n=>n.type==='select'&&text(n.props.children).includes('Todas las modalidades'))[0],html:tree=>renderToStaticMarkup(tree)}
}
const stamp='2026-12-03T15:01:00Z',day='2026-12-02',baseEnvio={datos:null,referenciaWhop:null,cubiertoPorFlor:false,estado:'incompleto',origen:'manual',revision:0}
const seguimiento=(id,modalidad,afiliada={nombre:'Socia vendedora',whatsapp:'+54 9 341 1111111'})=>({id,estado:'recibido',revision:1,actualizadoAt:stamp,enlacePagoEnvio:null,comprobanteDisponible:false,comprobanteRevisado:false,afiliada,editable:true,envio:{...baseEnvio,modalidad}})
const recent=(id,title,s)=>({paymentId:id,paidAt:stamp,updatedAt:stamp,paymentStatus:'pagado',destination:{name:'Compradora ficticia',line1:'Calle prueba',line2:null,city:'Rosario',state:'Santa Fe',postalCode:'2000',country:'AR'},phone:null,lines:[{id:'li_'+id,productId:'prod_fixture',variantId:'plan_fixture',sku:'sku1',title,quantity:1,subtotal:null,discount:null}],charged:{amount:'15000',currency:'ars',decimals:2},refund:null,checkoutConfigurationId:null,shipmentId:null,blocks:[],seguimiento:s})
const old=(s,title)=>({...s,fecha:day,producto:{titulo:title}})
const reply=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data}),tick=()=>new Promise(r=>setImmediate(r))
const vendorId='pay_VendorExample',clientId='pay_ClientExample',directId='pay_DirectExample',oldVendorId='pay_VendorOld',oldClientId='pay_ClientOld',oldUndefinedId='pay_UndefinedOld'
test('Flor filtra modalidades recientes e históricas sin ocultar ventas directas, y la modalidad vendedora nunca solicita ni acredita Andreani',async()=>{
 const original=global.fetch,calls=[],h=harness()
 let vendor=seguimiento(vendorId,'vendedora'),client=seguimiento(clientId,'clienta')
 const directs=seguimiento(directId,null,null),oldVendor=old({...seguimiento(oldVendorId,'vendedora'),estado:'envio_pago_pendiente',enlacePagoEnvio:'https://andreani.com/pago/Anterior',comprobanteDisponible:true,comprobanteRevisado:true,envio:{...baseEnvio,modalidad:'vendedora',estado:'completo',revision:1,cubiertoPorFlor:true}},'Vendedora anterior'),oldClient=old(seguimiento(oldClientId,'clienta'),'Clienta anterior'),oldUndefined=old(seguimiento(oldUndefinedId,null,null),'Sin atribucion anterior')
 global.fetch=async(url,opts={})=>{calls.push([url,opts]);if(url==='/api/admin/pedidos/whop')return reply({estado:'lista',pedidos:[recent(vendorId,'Vendedora reciente',vendor),recent(clientId,'Clienta reciente',client),recent(directId,'Directa reciente',directs)],sinClasificar:0});if(opts.method==='POST'){const p=JSON.parse(opts.body);vendor={...vendor,estado:p.estado,revision:vendor.revision+1,enlacePagoEnvio:null};return reply({seguimiento:vendor})}return reply({estado:'lista',pedidos:[oldVendor,oldClient,oldUndefined]})}
 const control=(tree,id)=>h.all(tree,n=>typeof n.type==='function'&&n.type.name==='SeguimientoControl'&&n.props.s?.id===id)[0]
 const filter=(tree,mode)=>h.modalidad(tree).props.onChange({target:{value:mode}})
 try{
  h.render();h.effects[0]();await tick();let tree=h.render();assert.ok(h.button(tree,'Actualizar pedidos'))
  let html=h.html(tree)
  for(const title of ['Vendedora reciente','Clienta reciente','Directa reciente','Vendedora anterior','Clienta anterior','Sin atribucion anterior'])assert.match(html,new RegExp(title))
  assert.match(html,/Sin afiliada comprobada/);assert.match(html,/Envío a la vendedora/);assert.match(html,/Envío a la clienta/);assert.match(html,/Sin definir/)
  filter(tree,'vendedora');tree=h.render();html=h.html(tree)
  assert.match(html,/Vendedora reciente/);assert.match(html,/Vendedora anterior/);assert.doesNotMatch(html,/Clienta reciente|Clienta anterior|Directa reciente|Sin atribucion anterior|Datos para Andreani|Confirmo que este pedido ofrecía|Envío pagado informado/);assert.match(html,/Coordiná la entrega con ella/);assert.match(html,/Datos de envío anteriores/);assert.match(html,/Ver comprobante anterior/);assert.match(html,/Enlace anterior \(histórico\)/);assert.match(html,/Cobertura anterior registrada/)
  let a=control(tree,vendorId);assert.equal(a.props.s.envio.modalidad,'vendedora')
  const controls=h.html(a);assert.doesNotMatch(controls,/Pago de envío pendiente|Pago de envío informado|Adjuntar comprobante/);assert.match(controls,/Preparando/);assert.match(controls,/Enviado/)
  a.props.onElegir('envio_pago_pendiente');tree=h.render();control(tree,vendorId).props.onGuardar();await tick()
  assert.equal(calls.filter(([url,o])=>url==='/api/admin/pedidos/seguimiento'&&o.method==='POST').length,0)
  a=control(h.render(),vendorId);a.props.onElegir('preparando');tree=h.render();control(tree,vendorId).props.onGuardar();await tick();tree=h.render()
  assert.equal(control(tree,vendorId).props.s.estado,'preparando')
  const writes=calls.filter(([url,o])=>url==='/api/admin/pedidos/seguimiento'&&o.method==='POST').map(([,o])=>JSON.parse(o.body));assert.deepEqual(writes,[{id:vendorId,revision:1,estado:'preparando',enlacePagoEnvio:null}])
  filter(tree,'clienta');tree=h.render();html=h.html(tree);assert.match(html,/Clienta reciente|Clienta anterior/);assert.match(html,/Datos para Andreani/);assert.doesNotMatch(html,/Vendedora reciente|Directa reciente|Vendedora anterior/)
  let b=control(tree,clientId);b.props.onElegir('preparando');tree=h.render();b=control(tree,clientId);assert.match(h.html(b),/Completá los datos y el comprobante/);b.props.onGuardar();await tick();assert.equal(calls.filter(([url,o])=>url==='/api/admin/pedidos/seguimiento'&&o.method==='POST').length,1)
  filter(tree,'sin_definir');tree=h.render();html=h.html(tree);assert.match(html,/Directa reciente/);assert.match(html,/Sin atribucion anterior/);assert.match(html,/Datos para Andreani/);assert.doesNotMatch(html,/Clienta reciente|Vendedora reciente|Clienta anterior|Vendedora anterior/)
  assert.equal(h.coincideModalidadEntrega(null,'sin_definir'),true);assert.equal(h.coincideModalidadEntrega(null,'vendedora'),false)
 }finally{global.fetch=original}
})
