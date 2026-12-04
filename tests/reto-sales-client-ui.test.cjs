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

test('sales metrics, QA notice and history are visible by default while manual sale form is collapsed',async()=>{
 const ui=fixture();ui.render();await settle()
 const tree=ui.render(),toggle=button(tree,'Cargar venta manual')
 assert.match(text(tree),/¿No ves una venta\?/);assert.match(text(tree),/Cargá el comprobante y esperá la aprobación de Flor/)
 assert.match(text(tree),/Cuenta de prueba · fuera del ranking/);assert.match(text(tree),/Facturación verificada/);assert.match(text(tree),/Tu historial/)
 assert.equal(toggle.props.type,'button');assert.equal(toggle.props['aria-expanded'],false);assert.equal(toggle.props['aria-controls'],form(tree).props.id);assert.equal(form(tree).props.hidden,true)
 assert.equal(ui.calls.filter(c=>c.options.method==='POST').length,0)
})
test('opening and closing the same retained form preserves draft controls and maintains accessibility',async()=>{
 const ui=fixture();ui.render();await settle();let tree=ui.render()
 button(tree,'Cargar venta manual').props.onClick();tree=ui.render()
 assert.equal(button(tree,'Cerrar formulario').props['aria-expanded'],true);assert.equal(form(tree).props.hidden,false)
 const originalId=form(tree).props.id
 assert.ok(all(form(tree)).find(n=>n.type==='input'&&n.props.type==='file'&&n.props.required))
 check(tree).props.onChange({target:{checked:true}});tree=ui.render()
 assert.ok(all(form(tree)).find(n=>n.type==='input'&&n.props.name==='commission'))
 button(tree,'Cancelar').props.onClick();tree=ui.render()
 assert.equal(form(tree).props.hidden,true);assert.equal(form(tree).props.id,originalId);assert.equal(ui.focuses,1);assert.equal(ui.resets,0)
 button(tree,'Cargar venta manual').props.onClick();tree=ui.render()
 assert.equal(form(tree).props.hidden,false);assert.equal(check(tree).props.checked,true);assert.ok(all(form(tree)).find(n=>n.type==='input'&&n.props.name==='commission'));assert.equal(ui.resets,0)
 button(tree,'Cerrar formulario').props.onClick();assert.equal(form(ui.render()).props.hidden,true)
})
test('manual submit still uses the existing API and approved message; only confirmed submission clears and collapses',async()=>{
 const ui=fixture();ui.render();await settle();let tree=ui.render()
 const values={provider:'whop',gross:'1700',currency:'ARS',reference:'fixture-sale',proof:'receipt'}
 await form(tree).props.onSubmit({preventDefault(){},currentTarget:{values}})
 assert.equal(ui.calls.filter(c=>c.options.method==='POST').length,0)
 button(tree,'Cargar venta manual').props.onClick();tree=ui.render()
 await form(tree).props.onSubmit({preventDefault(){},currentTarget:{values}})
 tree=ui.render();const submissions=ui.calls.filter(c=>c.options.method==='POST')
 assert.equal(submissions.length,1);assert.equal(submissions[0].url,'/api/reto-diciembre/ventas');assert.equal(submissions[0].options.credentials,'same-origin')
 assert.equal(submissions[0].options.body.get('id'),'generated-sale-id');assert.equal(submissions[0].options.body.get('commission'),'')
 assert.equal(submissions[0].options.body.get('proof'),'receipt');assert.equal(form(tree).props.hidden,true);assert.equal(ui.resets,1);assert.equal(ui.refreshes,1);assert.equal(ui.celebrated,1)
 assert.match(text(tree),/Tu venta quedó registrada para revisión/);assert.doesNotMatch(text(tree),/Tu venta fue aprobada/)
})
test('failed submission retains open form and idempotent retry while loading blocks cancellation',async()=>{
 const ui=fixture({fail:true});ui.render();await settle()
 button(ui.render(),'Cargar venta manual').props.onClick();let tree=ui.render()
 const values={provider:'hotmart',reference:'fixture-sale',proof:'receipt'}
 await form(tree).props.onSubmit({preventDefault(){},currentTarget:{values}});tree=ui.render()
 assert.equal(form(tree).props.hidden,false);assert.match(text(tree),/Revisá el comprobante/);assert.equal(ui.resets,0)
 await form(tree).props.onSubmit({preventDefault(){},currentTarget:{values}})
 const submissions=ui.calls.filter(c=>c.options.method==='POST')
 assert.equal(submissions.length,2);assert.equal(ui.generated,1);assert.ok(submissions.every(c=>c.options.body.get('id')==='generated-sale-id'))
 let finish;const pending=fixture({pending:new Promise(resolve=>{finish=resolve})});pending.render();await settle()
 button(pending.render(),'Cargar venta manual').props.onClick()
 const running=form(pending.render()).props.onSubmit({preventDefault(){},currentTarget:{values}})
 tree=pending.render();assert.equal(button(tree,'Cancelar').props.disabled,true);assert.equal(button(tree,'Cerrar formulario').props.disabled,true)
 finish();await running;assert.equal(form(pending.render()).props.hidden,true)
})

test('historial integra el envío una única vez por UUID de venta real aprobada, no por importe o comprador',async()=>{
 const one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002',three='00000000-0000-4000-8000-000000000003',four='00000000-0000-4000-8000-000000000004'
 const base={provider:'whop',origin:'whop',saleDate:'2026-12-02',state:'approved',isTest:false,grossMinor:10000,currency:'ARS',verifiedGrossMinor:10000,verifiedCommissionMinor:null}
 const data={...payload,ventas:[{...base,id:one},{...base,id:two},{...base,id:three,providerReview:true},{...base,id:four,origin:'manual'}]}
 const ui=fixture({props:{seguimientoHabilitado:true},payload:data,pedidos:[{id:one},{id:three},{id:four}]});ui.render();await settle();const tree=ui.render()
 const cards=all(tree).filter(n=>typeof n.type==='function'&&n.type.name==='TarjetaVentaReto');assert.equal(cards.length,4);assert.equal(cards[0].props.children.props['data-id'],one);assert.equal(cards[1].props.children,null);assert.equal(cards[2].props.children,null);assert.equal(cards[3].props.children,null)
})
