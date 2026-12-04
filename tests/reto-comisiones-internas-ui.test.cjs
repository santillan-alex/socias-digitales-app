/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000003',other='00000000-0000-4000-8000-000000000004',id='00000000-0000-4000-8000-000000000070',paymentId='pay_fixture',stamp='2026-12-04T14:56:45Z'
const reto=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':reto}),rules=load('src/lib/reto-comisiones-internas.ts',{'./reto-catalogo':reto,'./reto-business':business})
const row={id,paidAt:stamp,declaradoAt:stamp,grossARSMinor:26200000,providerGrossUSDMinor:null,rateBps:3000,commissionARSMinor:7860000,estado:'pendiente',liquidacion:null,source:'admin_declaration'}
const adminRow={...row,ownerId:owner,paymentId},candidatas=[{id:owner,nombre:'Socia Fixture',alias:'socia-fixture'},{id:other,nombre:'Otra socia',alias:'otra-socia'}]
const pedido={paymentId,grossMinor:26200000,paidAt:stamp,titulo:'Producto físico de ejemplo'}
const response=(data,status=200)=>({status,ok:status<400,json:async()=>data})
const tick=()=>new Promise(r=>setImmediate(r))
function harness(){const values=[],refs=[],effects=[];let s=0,r=0;const react={useState(v){const i=s++;if(!(i in values))values[i]=v;return [values[i],v=>{values[i]=typeof v==='function'?v(values[i]):v}]},useRef(v){const i=r++;return refs[i]??={current:v}},useCallback:f=>f,useEffect:f=>effects.push(f)}
 const mod=load('src/components/reto/ComisionesInternas.tsx',{react,'@/lib/reto-comisiones-internas':rules})
 const render=(admin,props={})=>{s=r=0;return (admin?mod.ComisionesInternasAdmin:mod.default)(props)}
 function all(n,f){if(Array.isArray(n))return n.flatMap(x=>all(x,f));if(!n||!n.props)return [];return [...(f(n)?[n]:[]),...all(n.props.children,f)]}
 const html=n=>n?renderToStaticMarkup(n):'';return{render,effects,all,html}
}
test('student sees only her separate pending commission and no payment ID, other identity, fake total or ranking credit',async()=>{
 const prev=global.fetch,h=harness(),calls=[];global.fetch=async(u,o)=>{calls.push([u,o]);return response({estado:'lista',comisiones:[row]})}
 try{assert.equal(h.render(false),null);h.effects[0]();await tick();const html=h.html(h.render(false));assert.match(html,/Comisiones internas/);assert.match(html,/Pendiente de pago/);assert.match(html,/78\.600,00/);assert.match(html,/262\.000,00/);assert.doesNotMatch(html,/USD|46,24|1\.700/);assert.match(html,/pendientes o en revisión no suman a tu facturación ni ranking/);assert.doesNotMatch(html,/pay_fixture|00000000-0000/);assert.equal(calls[0][0],'/api/reto-diciembre/comisiones-internas');assert.equal(calls[0][1].cache,'no-store');assert.equal(calls[0][1].credentials,'same-origin')
 global.fetch=async()=>response({estado:'lista',comisiones:[adminRow]});h.effects.at(-1)();await tick();assert.doesNotMatch(h.html(h.render(false)),/78\.600,00|pay_fixture|00000000-0000/)
 }finally{global.fetch=prev}
})
test('Flor chooses only confirmed server-provided payment and candidate, explicit checkbox, exact 30%; saved record cannot be selected twice',async()=>{
 const prev=global.fetch,h=harness(),calls=[];let rows=[];global.fetch=async(u,o)=>{calls.push([u,o]);if(o?.method==='POST'){rows=[adminRow];return response({ok:true,comision:adminRow})}return response({estado:'lista',comisiones:rows,candidatas})}
 const props={pedidos:[pedido,{...pedido,paymentId:'not-a-payment'}],disponibles:true};try{h.render(true,props);h.effects[0]();await tick();let tree=h.render(true,props),selects=h.all(tree,x=>x.type==='select');assert.equal(selects.length,2);assert.match(h.html(tree),/Socia Fixture/);assert.doesNotMatch(h.html(tree),/not-a-payment/)
 const button=()=>h.all(tree,x=>x.type==='button'&&x.props.type==='submit')[0];assert.equal(button().props.disabled,true);selects[0].props.onChange({target:{value:paymentId}});selects[1].props.onChange({target:{value:owner}});tree=h.render(true,props);assert.equal(button().props.disabled,true);const check=h.all(tree,x=>x.type==='input'&&x.props.type==='checkbox')[0];check.props.onChange({currentTarget:{checked:true}});tree=h.render(true,props);assert.equal(button().props.disabled,false);const changed=h.render(true,{...props,pedidos:[{...pedido,grossMinor:26201000}]});assert.equal(h.all(changed,x=>x.type==='button'&&x.props.type==='submit')[0].props.disabled,true);tree=h.render(true,props);const form=h.all(tree,x=>x.type==='form')[0];await form.props.onSubmit({preventDefault(){}});await tick();tree=h.render(true,props)
 assert.equal(calls.filter(([,o])=>o.method==='POST').length,1);assert.deepEqual(JSON.parse(calls.find(([,o])=>o.method==='POST')[1].body),{paymentId,ownerId:owner,expectedGrossMinor:26200000,rateBps:3000,confirmado:true,tasasConfirmadas:true});const html=h.html(tree);assert.match(html,/Comisión interna registrada, pendiente de pago/);assert.match(html,/78\.600,00/);assert.match(html,/pay_fixture/);assert.doesNotMatch(html,/USD|46,24|1\.700/);assert.match(html,/No hay operaciones disponibles/);assert.equal(h.all(tree,x=>x.type==='button'&&x.props.type==='submit').length,0)
 }finally{global.fetch=prev}
})

test('paid card shows actual USD manual transfer separately from recognized ARS, never a fixed currency equivalence',()=>{
 const paid={...adminRow,estado:'pagada',liquidacion:{moneda:'USD',importeMinor:4856,pagadaAt:'2026-12-04T17:20:00.000Z',metodo:'whop_transfer_manual',evidencia:'whop_system_dm',referencia:'a'.repeat(64)}}
 const mod=load('src/components/reto/ComisionesInternas.tsx',{'@/lib/reto-comisiones-internas':rules}),html=renderToStaticMarkup(React.createElement(mod.ComisionInternaCard,{row:paid,nombre:'Socia fixture'}))
 assert.match(html,/78\.600,00/);assert.match(html,/USD 48,56/);assert.match(html,/Pagada manualmente/);assert.match(html,/no es una recompensa automática ni una conversión/);assert.doesNotMatch(html,/46,24|1\.700|Pendiente de pago/)
 const own={...row,estado:'pagada',liquidacion:{moneda:'USD',importeMinor:4856,pagadaAt:'2026-12-04T17:20:00.000Z',metodo:'whop_transfer_manual',evidencia:'whop_system_dm'}};assert.ok(rules.leerComisionInternaUI(own,false));assert.equal(rules.leerComisionInternaUI({...own,liquidacion:{...own.liquidacion,referencia:'a'.repeat(64)}},false),null)
})
