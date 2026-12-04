/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const file=path.join(__dirname,'..','src/components/reto/RetoVentasCliente.tsx')
const compiled=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
const payload={ventas:[],negocio:{facturacionUSD:150,comisionUSD:45,puntos:150},estadoNegocio:'lista',vistaPrevia:true,desglose:[{plataforma:'Whop',negocio:{facturacionUSD:150}}]}
function all(node){if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(all)]}
function text(node){if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return'';return React.Children.toArray(node.props?.children).map(text).join('')}
function button(tree,title){const found=all(tree).find(n=>n.type==='button'&&text(n)===title);assert.ok(found,'Button '+title);return found}
const form=tree=>all(tree).find(n=>n.type==='form')
const settle=()=>new Promise(resolve=>setImmediate(resolve))
const fixture=(opts={})=>{
 let stateN=0,refN=0,effectN=0,refreshes=0,focuses=0,resets=0,celebrated=0,generated=0
 const states=[],refs=[],effects=[],calls=[]
 const react={
  useState(v){const i=stateN++;if(!(i in states))states[i]=v;return [states[i],next=>{states[i]=typeof next==='function'?next(states[i]):next}]},
  useRef(v){return refs[refN++]??(refs[refN-1]={current:v})},
  useId:()=>'manual-form-fixture',
  useCallback:f=>f,
  useEffect(f){const i=effectN++;if(!(i in effects))effects[i]=f()}
 }
 const fetch=async(url,options={})=>{
  calls.push({url,options})
  if(options.method==='POST'){
   if(opts.pending){await opts.pending;return{ok:true,json:async()=>({ok:true,venta:{id:'sale-123'}})}}
   return opts.fail?{ok:false,json:async()=>({error:'Revisá el comprobante.'})}:{ok:true,json:async()=>({ok:true,venta:{id:'sale-123'}})}
  }
  return{ok:true,json:async()=>opts.payload??payload}
 }
 const deps={react,'next/navigation':{useRouter:()=>({refresh(){refreshes++}})},'@/components/SuccessCelebration':{SuccessCelebration:()=>null,useSuccessCelebration:()=>({celebration:null,celebrate(){celebrated++}})},'@/lib/reto-business':{NOMBRES_PLATAFORMA_RETO:{whop:'Whop'}},'@/components/pedidos/MisPedidos':{usePedidosPropios:enabled=>({pedidos:opts.pedidos??[],cargando:false,error:'',deshabilitado:!enabled,ocupado:false,actualizar:()=>{},tarjeta:(p,compacto)=>React.createElement('section',{className:'shipping-fixture','data-id':p.id},compacto&&'Envío de esta venta')})},'./ComisionesInternas':{default:()=>null},'./RetoVentas.module.css':{default:new Proxy({},{get:(_,key)=>String(key)})}}
 class FormDataFixture extends Map{constructor(target){super(Object.entries(target.values??{}))}}
 const m={exports:{}}
 new Function('require','module','exports','fetch','FormData','crypto',compiled)(n=>deps[n]??require(n),m,m.exports,fetch,FormDataFixture,{randomUUID(){generated++;return 'generated-sale-id'}})
 const render=()=>{
  stateN=refN=effectN=0
  const tree=m.exports.default(opts.props??{})
  for(const n of all(tree)){
   if(n.props?.ref&&n.type==='button')n.props.ref.current={focus(){focuses++}}
   if(n.props?.ref&&n.type==='form')n.props.ref.current={reset(){resets++}}
  }
  return tree
 }
 return {render,calls,get focuses(){return focuses},get resets(){return resets},get refreshes(){return refreshes},get celebrated(){return celebrated},get generated(){return generated}}
}
const check=(tree)=>all(tree).find(n=>n.type==='input'&&n.props.type==='checkbox')

test('sales metrics, QA notice and history remain; absent sale opens the private assistance circuit only',async()=>{
 const ui=fixture({props:{ayudaHabilitada:true}});ui.render();await settle()
 const tree=ui.render(),link=all(tree).find(n=>n.type==='a'&&n.props.href==='/reto-diciembre/ayuda?tema=venta')
 assert.ok(link);assert.match(text(tree),/¿No ves una venta\?/);assert.match(text(tree),/Enviá la referencia y una captura del comprobante/)
 assert.match(text(tree),/Cuenta de prueba · fuera del ranking/);assert.match(text(tree),/Facturación verificada/);assert.match(text(tree),/Tu historial/)
 assert.equal(form(tree),undefined);assert.equal(ui.calls.filter(c=>c.options.method==='POST').length,0)
 assert.doesNotMatch(text(tree),/Cargar venta manual/)
})
test('disabled support renders only verified-update guidance, with no form, link or POST',async()=>{
 const ui=fixture();ui.render();await settle();const tree=ui.render()
 assert.match(text(tree),/Las ventas se actualizan cuando se verifica la operación/)
 assert.equal(all(tree).filter(n=>n.type==='a'&&n.props.href==='/reto-diciembre/ayuda?tema=venta').length,0)
 assert.equal(form(tree),undefined);assert.equal(ui.calls.filter(c=>c.options.method==='POST').length,0)
})
test('update refreshes the real private history and no manual credit or new submission exists',async()=>{
 const ui=fixture();ui.render();await settle();button(ui.render(),'Actualizar').props.onClick();await settle()
 assert.ok(ui.calls.every(c=>c.url==='/api/reto-diciembre/ventas'&&c.options.credentials==='same-origin'&&!c.options.method));assert.equal(ui.calls.length,2)
})
test('rejected owner DTO shows only its actual reason and prior private receipt in an ordinary card',()=>{
 const {renderToStaticMarkup}=require('react-dom/server')
 const src=fs.readFileSync(file,'utf8')
 assert.match(src,/v.origin==='manual'&&v.state==='rejected'&&typeof v.reviewRejectionReason==='string'/)
 assert.match(src,/Motivo del rechazo/);assert.match(src,/Ver comprobante/)
 const m={exports:{}}
 const deps={react:React,'@/lib/reto-business':{NOMBRES_PLATAFORMA_RETO:{whop:'Whop'}},'@/components/pedidos/MisPedidos':{},'./ComisionesInternas':{default:()=>null},'./RetoVentas.module.css':{default:new Proxy({},{get:(_,k)=>String(k)})}}
 new Function('require','module','exports',compiled)(n=>deps[n]??require(n),m,m.exports)
 const id='00000000-0000-4000-8000-000000000001'
 const venta={id,origin:'manual',provider:'whop',state:'rejected',revision:2,saleDate:'2026-12-02',currency:'ARS',grossMinor:170000,commissionMinor:null,reviewRejectionReason:'Desfase <script> no coincide.'}
 const html=v=>renderToStaticMarkup(React.createElement(m.exports.TarjetaVentaReto,{venta:v}))
 const rejected=html(venta);assert.match(rejected,/Motivo del rechazo/);assert.match(rejected,/Desfase &lt;script&gt; no coincide/);assert.doesNotMatch(rejected,/<script>/);assert.ok(rejected.includes('/api/reto-diciembre/ventas/'+id+'/comprobante'))
 assert.doesNotMatch(html({...venta,reviewRejectionReason:null}),/Motivo del rechazo/)
 assert.doesNotMatch(html({...venta,state:'pending'}),/Motivo del rechazo/)
})
test('historial integra el envío una única vez por UUID de venta real aprobada, no por importe o comprador',async()=>{
 const one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002',three='00000000-0000-4000-8000-000000000003',four='00000000-0000-4000-8000-000000000004'
 const base={provider:'whop',origin:'whop',saleDate:'2026-12-02',state:'approved',isTest:false,grossMinor:10000,currency:'ARS',verifiedGrossMinor:10000,verifiedCommissionMinor:null}
 const data={...payload,ventas:[{...base,id:one},{...base,id:two},{...base,id:three,providerReview:true},{...base,id:four,origin:'manual'}]}
 const ui=fixture({props:{seguimientoHabilitado:true},payload:data,pedidos:[{id:one},{id:three},{id:four}]});ui.render();await settle();const tree=ui.render()
 const cards=all(tree).filter(n=>typeof n.type==='function'&&n.type.name==='TarjetaVentaReto');assert.equal(cards.length,4);assert.equal(cards[0].props.children.props['data-id'],one);assert.equal(cards[1].props.children,null);assert.equal(cards[2].props.children,null);assert.equal(cards[3].props.children,null)
})
