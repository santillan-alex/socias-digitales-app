/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),compiled=ts.transpileModule(read('src/components/reto/RetoVentasAdmin.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
const id='00000000-0000-4000-8000-000000000001'
const all=n=>!n||typeof n!=='object'?[]:[n,...React.Children.toArray(n.props?.children).flatMap(all)]
const text=n=>typeof n==='string'||typeof n==='number'?String(n):!n||typeof n!=='object'?'':React.Children.toArray(n.props.children).map(text).join('')
function fixture(opts={}){
 const states=[],refs=[],calls=[],saved=[];let i=0,j=0
 const react={useState(v){const k=i++;if(!(k in states))states[k]=v;return [states[k],x=>{states[k]=typeof x==='function'?x(states[k]):x}]},useRef(v){return refs[j++]??(refs[j-1]={current:v})},useId:()=>':fixture:',useCallback:x=>x,useEffect:()=>{}}
 const deps={react,'./RetoVentasCliente':{TarjetaVentaReto:()=>null},'./RetoWhopSalesSyncAdmin':{default:()=>null},'./RetoVentas.module.css':{default:new Proxy({},{get:(_,k)=>String(k)})}}
 const fetch=async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return {ok:!opts.fail,json:async()=>opts.fail?{error:'No comprobada.'}:{ok:true}}}
 class Data extends Map{constructor(target){super(Object.entries(target.values))}}
 const m={exports:{}};new Function('require','module','exports','fetch','FormData',compiled)(n=>deps[n]??require(n),m,m.exports,fetch,Data)
 const venta={id,state:'pending',origin:'manual',provider:opts.provider??'whop',revision:1,currency:'ARS',grossMinor:170000,commissionMinor:null,commissionCurrency:null,...opts.venta}
 const render=()=>{i=j=0;return m.exports.Revision({venta,onSaved:async x=>saved.push(x)})}
 const button=(tree,label)=>all(tree).find(n=>n.type==='button'&&text(n)===label)
 const form=tree=>all(tree).find(n=>n.type==='form')
 const submit=async(values)=>form(render()).props.onSubmit({preventDefault(){},currentTarget:{values}})
 return {render,button,form,submit,calls,saved}
}
test('pending Whop claim can be rejected with reason or sent to verified native sync, never approved by screenshot',async()=>{
 const f=fixture(),initial=f.render();assert.equal(f.button(initial,'Verificar y aprobar'),undefined)
 assert.ok(all(initial).find(n=>n.type==='a'&&n.props.href==='#whop-sync-title'));assert.match(text(initial),/Un comprobante por sí solo no acredita/)
 f.button(initial,'Rechazar reclamo').props.onClick();const open=f.render()
 const input=all(f.form(open)).find(n=>n.props?.name==='reason');assert.equal(input.props.required,true);assert.equal(input.props.maxLength,300)
 await f.submit({confirmed:'on',reason:'x'});assert.equal(f.calls.length,0)
 await f.submit({confirmed:'on',reason:'  Operación no comprobada.  '});assert.equal(f.calls.length,1)
 assert.deepEqual(f.calls[0].body,{id,revision:1,action:'rejected',confirmed:true,gross:null,reference:null,commission:null,commission_currency:null,reason:'Operación no comprobada.',verifiedExternally:false});assert.deepEqual(f.saved,['rejected'])
})
test('non-Whop claims explicitly require checking original platform, a separate action from rejection',async()=>{
 const f=fixture({provider:'hotmart'});let tree=f.render();f.button(tree,'Verificar y aprobar').props.onClick()
 tree=f.render();assert.match(text(tree),/plataforma original/);assert.ok(all(f.form(tree)).find(n=>n.props?.name==='verifiedExternally'&&n.props.required))
 await f.submit({confirmed:'on',gross:'1700',reference:'provider_actual'});assert.equal(f.calls.length,0)
 await f.submit({confirmed:'on',verifiedExternally:'on',gross:'1700',reference:'provider_actual'});assert.equal(f.calls.length,1)
 assert.equal(f.calls[0].body.verifiedExternally,true);assert.equal(f.calls[0].body.reason,null);assert.deepEqual(f.saved,['approved'])
})
test('manual claim support context is fixed, gated, private and does not send a message automatically',()=>{
 const page=read('src/app/reto-diciembre/ayuda/page.tsx'),client=read('src/app/reto-diciembre/ayuda/AyudaReto.tsx')
 assert.match(page,/temaVenta=\(await searchParams\)\?\.tema==='venta'/)
 assert.match(page,/soporteRetoVisible\(\)\?<AyudaReto temaVenta=\{temaVenta\}/)
 assert.match(page,/retoExperienciaNuevaPara\(acceso\.usuariaId\)/)
 assert.match(client,/placeholder=\{temaVenta\?'Referencia, fecha e importe de la venta/)
 assert.match(client,/Esta conversación es privada/);assert.doesNotMatch(client,/useEffect\([^}]*enviar\(/)
})
