/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,imports={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(x=>Object.hasOwn(imports,x)?imports[x]:require(x),m,m.exports,...Object.values(globals));return m.exports}
const alex='06bb7999-997b-49c8-ba80-b8d05bca4a84',flor='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726',admin='4b07d2d8-c1e7-4663-8403-ff08c738fc55',other='00000000-0000-4000-8000-000000000002',session='00000000-0000-4000-8000-000000000001'
function auth(opts={}){
 const user={id:alex,email:'alex.santillan+alumna@live.com',is_anonymous:false,email_confirmed_at:'confirmed',...opts.user},calls=[]
 const q={select(fields){assert.equal(fields,'id,rol,estado');return q},eq(k,v){assert.deepEqual([k,v],['id',user.id]);return q},async maybeSingle(){calls.push('profile');return {data:opts.profile===null?null:{id:user.id,rol:'alumna',estado:'activa',...opts.profile},error:null}}}
 const db={auth:{getUser:async()=>({data:{user:opts.noUser?null:user},error:null}),getClaims:async()=>({data:{claims:{sub:user.id,session_id:session,...opts.claims}},error:opts.claimError??null})},from(t){assert.equal(t,'perfiles');return q}}
 const m=load('src/lib/reto-envios-demo-alex-server.ts',{'server-only':{},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>{calls.push('reto');return {estado:'aprobada',usuariaId:user.id,...opts.reto}}}})
 return {m,calls}
}
test('only exact confirmed active approved Alex student and current claim may access isolated local fixture; Flor and all other roles denied',async()=>{
 const f=auth();assert.equal(f.m.esCuentaDemoEnviosAlex(alex),true);for(const x of [flor,admin,other,null])assert.equal(f.m.esCuentaDemoEnviosAlex(x),false)
 assert.equal(await f.m.accesoDemoEnviosAlex(),'permitida');assert.deepEqual(f.calls,['profile','reto'])
 for(const user of [{id:flor},{id:admin},{id:other},{email:'another@example.invalid'},{email_confirmed_at:null},{is_anonymous:true}]){const a=auth({user});assert.equal(await a.m.accesoDemoEnviosAlex(),'denegada');assert.deepEqual(a.calls,[])}
 for(const profile of [{rol:'admin'},{estado:'suspendida'},{id:other},null]){const a=auth({profile});assert.equal(await a.m.accesoDemoEnviosAlex(),'denegada');assert.deepEqual(a.calls,['profile'])}
 for(const reto of [{estado:'pendiente'},{estado:'revocada'},{estado:'encuesta'},{usuariaId:other}])assert.equal(await auth({reto}).m.accesoDemoEnviosAlex(),'denegada')
 assert.equal(await auth({claims:{sub:other}}).m.accesoDemoEnviosAlex(),'sin_sesion');assert.equal(await auth({claims:{session_id:'bad'}}).m.accesoDemoEnviosAlex(),'sin_sesion');assert.equal(await auth({noUser:true}).m.accesoDemoEnviosAlex(),'sin_sesion')
 assert.doesNotMatch(read('src/lib/reto-envios-demo-alex-server.ts'),/createAdminClient|\.rpc\(|actualizarDemoEnviosFlor/)
})
test('demo page chooses local Alex before shared Flor reads, preserves original Flor branch, rejects other accounts',async()=>{
 function fixture(a,f){const calls=[],Local=()=>null,Shared=()=>null;const p=load('src/app/reto-diciembre/mis-ventas-demo/page.tsx',{'next/navigation':{notFound(){throw Error('notFound')},redirect(u){throw Error(u)}},'next/link':{default:'a'},'@/components/pedidos/DemoEnviosAlex':{default:Local},'@/components/pedidos/DemoEnviosFlor':{default:Shared},'@/lib/reto-envios-demo-alex-server':{accesoDemoEnviosAlex:async()=>{calls.push('alex');return a}},'@/lib/reto-envios-demo-server':{accesoDemoEnviosFlor:async()=>{calls.push('flor');return f},leerDemoEnviosFlor:async()=>{calls.push('shared-state');return {role:'alumna',estado:'recibido',revision:0}}}}).default;return {p,calls,Local,Shared}}
 const a=fixture('permitida','denegada'),ta=await a.p();assert.deepEqual(a.calls,['alex']);assert.match(ta.props.className,/bg-\[#F4EFEA\]/);assert.equal(ta.props.children.props.children[1].type,a.Local);assert.equal(ta.props.children.props.children[0].props.href,'/reto-diciembre?paso=negocio')
 const f=fixture('denegada','permitida'),tf=await f.p();assert.deepEqual(f.calls,['alex','flor','shared-state']);assert.equal(tf.props.children[1].type,f.Shared)
 await assert.rejects(fixture('denegada','denegada').p(),/notFound/);await assert.rejects(fixture('sin_sesion','sin_sesion').p(),/login\?next=/)
})
const datos=load('src/lib/pedidos-datos-envio-ui.ts'),modPath='src/components/pedidos/DemoEnviosAlex.tsx'
function ui(){let cursor=0;const slots=[];function Field(){return null}function Summary(){return null}function Estado(){return null}
 const hooks={...React,useState:v=>{const i=cursor++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value}]}},calls=[]
 const m=load(modPath,{react:hooks,'./DatosEnvioForm':{default:Field,ResumenDatosEnvio:Summary},'./EstadoPedido':{default:Estado},'@/lib/pedidos-datos-envio-ui':datos},{fetch:()=>{calls.push('network');throw Error('Forbidden')},localStorage:{setItem(){calls.push('storage');throw Error('Forbidden')}}}).default
 const render=()=>{cursor=0;return m()}
 const walk=(n,p)=>{if(!n||typeof n!=='object')return null;if(p(n))return n;for(const c of React.Children.toArray(n.props?.children)){const x=walk(c,p);if(x)return x}return null}
 const txt=n=>typeof n==='string'?n:Array.isArray(n)?n.map(txt).join(''):n&&typeof n==='object'?txt(n.props?.children):''
 const button=(t,label)=>walk(t,n=>n.type==='button'&&txt(n.props.children)===label),click=label=>{const b=button(render(),label);assert.ok(b,label);assert.notEqual(b.props.disabled,true,label);b.props.onClick();return render()},state=t=>walk(t,n=>n.type===Estado).props.estado
 return {render,walk,button,click,txt,state,Field,Summary,calls}
}
test('local seller path never asks for Andreani or proof; direct buyer submits data-only pending then fake proof, explicit review before preparing',()=>{
 const f=ui();let t=f.render();assert.match(f.txt(t),/Solo datos ficticios/);assert.equal(f.state(t),'recibido')
 t=f.click('Envío a la vendedora');assert.match(f.txt(t),/No corresponde pedirle/);assert.equal(f.walk(t,n=>n.type===f.Field),null);assert.equal(f.button(t,'Seleccionar comprobante ficticio'),null)
 t=f.click('Simular preparación');assert.equal(f.state(t),'preparando');t=f.click('Simular enviado');assert.equal(f.state(t),'enviado')
 t=f.click('Reiniciar demo');assert.equal(f.state(t),'recibido');t=f.click('Envío directo a la clienta');assert.equal(f.button(t,'Simular preparación'),null)
 t=f.click('Ver formulario de clienta (demo)');const form=f.walk(t,n=>n.type===f.Field);assert.ok(form);assert.equal(form.props.valor.email,'ana@example.invalid')
 t=f.click('Enviar datos sin comprobante');assert.equal(f.state(t),'envio_pago_pendiente');assert.match(f.txt(t),/No se considera pagado/);assert.equal(f.button(t,'Simular preparación'),null)
 t=f.click('Volver para adjuntar comprobante');assert.equal(f.walk(t,n=>n.type===f.Field),null);t=f.click('Seleccionar comprobante ficticio');assert.match(f.txt(t),/comprobante-demo.pdf/)
 t=f.click('Enviar comprobante de ejemplo');assert.equal(f.state(t),'envio_pago_informado');assert.equal(f.button(t,'Simular preparación').props.disabled,true);t=f.click('Ver comprobante ficticio');assert.equal(f.button(t,'Simular preparación').props.disabled,true)
 const check=f.walk(t,n=>n.type==='input'&&n.props.type==='checkbox');check.props.onChange({currentTarget:{checked:true}});t=f.click('Simular preparación');assert.equal(f.state(t),'preparando');assert.equal(f.calls.length,0)
 assert.doesNotMatch(read(modPath),/\bfetch\s*\(|localStorage|sessionStorage|\/api\/|clipboard|type="file"/)
})

test('selected demonstration controls have disjoint explicit colors and the delivery title is readable in dark theme',()=>{
 const f=ui();let t=f.click('Envío directo a la clienta')
 for(const label of ['Envío directo a la clienta','Ver formulario de clienta (demo)']){
  const cls=f.button(t,label).props.className.split(/\s+/)
  assert.ok(cls.includes('bg-[#294A38]'));assert.ok(cls.includes('text-white'));assert.ok(!cls.includes('bg-white'));assert.ok(!cls.includes('text-[#294A38]'))
 }
 t=f.click('Ver formulario de clienta (demo)')
 const heading=f.walk(t,n=>n.type==='h3'&&f.txt(n)==='Datos de entrega')
 assert.ok(heading.props.className.includes('text-[#294A38]'))
 assert.ok(t.props.className.includes('text-[#211C19]'))
})
