/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports,...Object.values(globals));return m.exports}
const styles=new Proxy({},{get:(_,k)=>String(k)}),ui=load('src/lib/reto-negocio-dashboard-ui.ts'),personal=load('src/lib/reto-agenda-personal-ui.ts',{'./reto-negocio-dashboard-ui':ui}),calendar=load('src/components/reto/RetoCalendarioNegocio.tsx',{'@/lib/reto-negocio-dashboard-ui':ui,'@/lib/reto-agenda-personal-ui':personal,'./RetoAgendaPersonal.module.css':{default:styles},'./RetoNegocioDashboard.module.css':{default:styles}}),deps={'@/lib/reto-negocio-dashboard-ui':ui,'./RetoCalendarioNegocio':calendar,'./RetoNegocioDashboard.module.css':{default:styles}},dashboard=load('src/components/reto/RetoNegocioDashboard.tsx',deps)
const meta={mes:'2026-12',objetivoUSD:300,objetivoARS:510000,revision:1,facturacionUSD:299.99,editable:true}
const dias=[{fecha:'2026-12-01',facturacionUSD:100,comisionUSD:20,ventas:1,comisionesSinVerificar:0},{fecha:'2026-12-02',facturacionUSD:0,comisionUSD:0,ventas:0,comisionesSinVerificar:0},{fecha:'2026-12-03',facturacionUSD:200,comisionUSD:null,ventas:2,comisionesSinVerificar:1}]
const data={estado:'lista',periodo:'mes',desde:'2026-12-01',hasta:'2026-12-03',tasaARS:1700,vistaPrevia:false,totales:{facturacionUSD:300,comisionUSD:null,ventas:3,comisionesSinVerificar:1},dias,meta}
const reply=(d,status=200)=>({ok:status>=200&&status<300,status,json:async()=>d}),tick=()=>new Promise(r=>setImmediate(r)),settle=async()=>{await tick();await tick()}
const h=React.createElement,html=(C,p)=>renderToStaticMarkup(h(C,p))
function nodes(n,fn){if(Array.isArray(n))return n.flatMap(v=>nodes(v,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...nodes(n.props.children,fn)]}
test('period reader accepts real early-December days incl zero and unknown commission; rejects malformed order, hidden fields, unverified commission and fabricated totals',()=>{
 for(const periodo of ['7d','10d','mes'])assert.deepEqual(ui.leerDatosNegocioRetoUI({...data,periodo},periodo),{...data,periodo})
 for(const bad of [{...data,vistaPrevia:undefined},{...data,tasaARS:1600},{...data,desde:'2026-11-31'},{...data,dias:dias.slice(0,2)},{...data,dias:[dias[1],dias[0],dias[2]]},{...data,totales:{...data.totales,ventas:4}},{...data,totales:{...data.totales,comisionUSD:0}},{...data,meta:{...meta,owner_id:'private'}},{...data,extra:'private'}])assert.equal(ui.leerDatosNegocioRetoUI(bad,'mes'),null)
 assert.equal(ui.leerDatosNegocioRetoUI(data,'7d'),null)
 assert.deepEqual(ui.leerDatosNegocioRetoUI({...data,meta:{...meta,editable:false}},'mes').meta.editable,false)
})
test('personal objective is USD decimal, CAS and progress not rounded up early; undefined data never treated as zero',()=>{
 for(const raw of ['0','-1','1.000,00','1e3','NaN','1000000001','4.555',''])assert.equal(ui.objetivoRetoUI(raw),null)
 assert.equal(ui.objetivoRetoUI(' 500,2 '),'500.20')
 assert.equal(ui.objetivoRetoUI('1000000000'),'1000000000.00')
 assert.deepEqual(ui.avanceMetaReto(meta),{porcentaje:99,faltanteUSD:.01})
 assert.deepEqual(ui.avanceMetaReto({...meta,facturacionUSD:300}),{porcentaje:100,faltanteUSD:0})
 assert.equal(ui.avanceMetaReto({...meta,objetivoUSD:null,objetivoARS:null,revision:0}),null)
 assert.equal(ui.avanceMetaReto(null),null)
 const next={...meta,objetivoUSD:500,objetivoARS:850000,revision:2}
 assert.deepEqual(ui.confirmarMetaNegocioRetoUI({ok:true,meta:next},meta,'500.00'),next)
 for(const m of [{...next,revision:1},{...next,editable:false},{...next,objetivoUSD:499},{...next,mes:'2027-01'}])assert.equal(ui.confirmarMetaNegocioRetoUI({ok:true,meta:m},meta,'500.00'),null)
 const pending=html(dashboard.ObjetivoNegocioReto,{meta:null,loading:true,error:'',ocupado:true,alGuardar:async()=>false});assert.match(pending,/Objetivo por comprobar|Comprobando tu objetivo/);assert.doesNotMatch(pending,/0%|Objetivo cumplido/)
 const closed=html(dashboard.ObjetivoNegocioReto,{meta:{...meta,editable:false},loading:false,error:'',ocupado:false,alGuardar:async()=>false});assert.match(closed,/Edición finalizada/);assert.doesNotMatch(closed,/Editar objetivo|Definir objetivo/)
})
test('real chart shows explicit range/count/gross and no false zero commission; empty and unknown states are visually distinct',()=>{
 const props={periodo:'mes',loading:false,error:'',ocupado:false,alPeriodo(){},reintentar(){}}
 const result=html(dashboard.VentasNegocioReto,{...props,data})
 assert.match(result,/3 ventas/);assert.match(result,/Por verificar/);assert.match(result,/Ver detalle diario/);assert.match(result,/1 dic/);assert.match(result,/3 dic/);assert.equal((result.match(/<rect[^>]*class="chartBar(?: |")/g)||[]).length,3);assert.equal((result.match(/data-dia=/g)||[]).length,3)
 assert.match(result,/Comisión del período<\/span><strong>—/)
 const zeroDays=dias.map(d=>({...d,facturacionUSD:0,comisionUSD:0,ventas:0,comisionesSinVerificar:0}))
 assert.match(html(dashboard.GraficoVentasReto,{dias:zeroDays}),/Sin ventas verificadas en este período/)
 assert.match(html(dashboard.GraficoVentasReto,{dias:[{...zeroDays[0],ventas:1}]}),/menor a US\$0,01/)
 const unknown=html(dashboard.VentasNegocioReto,{...props,data:null,error:'No pudimos comprobar tus ventas.'})
 assert.match(unknown,/Reintentar/);assert.doesNotMatch(unknown,/Sin ventas verificadas|<rect |0 ventas/)
})
test('calendar uses Córdoba local day and only actual supplied events; past-today is labelled Hoy, not Próximo; unsafe links rejected',()=>{
 const now=Date.parse('2026-12-03T02:00:00Z')
 assert.equal(ui.fechaArgentinaReto(now),'2026-12-02')
 assert.equal(ui.diasCalendarioReto('2026-12')[0].dia,0);assert.equal(ui.diasCalendarioReto('2026-12')[1].fecha,'2026-12-01')
 assert.equal(ui.moverMesReto('2026-12',1),'2027-01')
 const event={id:'e1',titulo:'Clase real del Reto',fecha:'2026-12-02T20:00:00-03:00',enlace:'https://meet.example.invalid/reto',accion:'Entrar a la clase'}
 const events=[event,{id:'e2',titulo:'Encuentro futuro',fecha:'2026-12-04T18:00:00-03:00',enlace:null,accion:'Entrar'}]
 assert.deepEqual(ui.leerHitosNegocioRetoUI({hitos:events}),events)
 for(const e of [{...event,enlace:'javascript:alert(1)'},{...event,enlace:'https://usuario@example.invalid/'},{...event,fecha:'bad'},{...event,audiencias:['farmasi']}])assert.equal(ui.leerHitosNegocioRetoUI({hitos:[e]}),null)
 const view=html(calendar.default,{agenda:{hitos:events,desde:now,error:false}})
 assert.match(view,/aria-current="date"[^>]*aria-label="2 dic, con encuentro"/);assert.match(view,/Hoy<\/h4>/);assert.match(view,/Clase real del Reto/);assert.doesNotMatch(view,/Próximos encuentros/)
 assert.match(view,/href="https:\/\/meet.example.invalid\/reto"/)
 const none=html(calendar.default,{agenda:{hitos:[],desde:now,error:false}});assert.match(none,/Todavía no hay próximos encuentros/);assert.doesNotMatch(none,/Clase real del Reto/)
})
function harness(globals={}){
 const vals=[],refs=[],effects=[];let i=0,j=0
 const hooks={useState:v=>{const x=i++;if(!(x in vals))vals[x]=typeof v==='function'?v():v;return [vals[x],nv=>{vals[x]=typeof nv==='function'?nv(vals[x]):nv}]},useRef:v=>refs[j++]??(refs[j-1]={current:v}),useEffect:fn=>effects.push(fn),useId:()=>':fixture:'}
 const mod=load('src/components/reto/RetoNegocioDashboard.tsx',{...deps,react:hooks},globals)
 const render=()=>{i=j=0;return mod.default({})}
 const chart=t=>nodes(t,n=>n.type===mod.VentasNegocioReto)[0],goal=t=>nodes(t,n=>n.type===mod.ObjetivoNegocioReto)[0]
 return {mod,render,effects,chart,goal}
}
test('dashboard reads own period and writes only exact personal goal payload; stale write refreshes instead of showing success',async()=>{
 const calls=[];let fail=false
 const fetch=async(url,opts={})=>{calls.push([url,opts]);if(opts.method==='POST'){if(fail)return reply({},409);return reply({ok:true,meta:{...meta,objetivoUSD:500,objetivoARS:850000,revision:2}})}let periodo=new URL('https://example.invalid'+url).searchParams.get('periodo');return reply({...data,periodo})}
 const app=harness({fetch}),run=()=>{const tree=app.render();return {tree,clean:app.effects[app.effects.length-2]()}}
 let current=run();await settle();let t=app.render();assert.equal(app.chart(t).props.data.periodo,'mes');assert.equal(app.goal(t).props.meta.objetivoUSD,300)
 app.chart(t).props.alPeriodo('7d');t=app.render();assert.equal(app.chart(t).props.loading,true);assert.equal(app.chart(t).props.periodo,'7d');current.clean();current=run();await settle();t=app.render();assert.equal(app.chart(t).props.data.periodo,'7d')
 assert.equal(await app.goal(t).props.alGuardar('500.00',meta),true);t=app.render();assert.equal(app.goal(t).props.meta.objetivoUSD,500)
 const payload=JSON.parse(calls.find(([,o])=>o.method==='POST')[1].body);assert.deepEqual(payload,{mes:'2026-12',revision:1,objetivoUSD:'500.00'})
 fail=true;assert.equal(await app.goal(t).props.alGuardar('600.00',app.goal(t).props.meta),false);t=app.render();assert.equal(app.chart(t).props.loading,true);assert.equal(app.goal(t).props.meta.objetivoUSD,500)
 assert.ok(calls.every(([url,o])=>url.startsWith('/api/reto-diciembre/negocio')&&o.credentials==='same-origin'&&o.cache==='no-store'))
 current.clean()
})
test('timeout exits loading with explicit retry error; filter cleanup abort does not display stale error',()=>{
 const timers=[];const fetch=()=>new Promise(()=>{})
 const app=harness({fetch,setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout:()=>{}})
 let t=app.render();const cleanup=app.effects[0]();timers[0]();t=app.render();assert.equal(app.chart(t).props.loading,false);assert.match(app.chart(t).props.error,/demoró más/)
 cleanup()
 app.chart(t).props.alPeriodo('10d');t=app.render();const clean=app.effects[app.effects.length-2]();clean();timers[1]();t=app.render();assert.equal(app.chart(t).props.error,'')
})
test('layout retains Poppins semibold numbers, pastel layout at phone widths, no horizontal masking and original module entrypoints',()=>{
 const css=read('src/components/reto/RetoNegocioDashboard.module.css'),classroom=read('src/app/reto-diciembre/RetoClassroom.tsx')
 assert.match(css,/\.analyticsGrid\{display:grid;grid-template-columns:minmax\(0,1\.4fr\) minmax\(260px,1fr\)/)
 assert.match(css,/\.metricGrid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
 assert.match(css,/\.metricTile \.metricValue\{font-family:var\(--font-poppins\),Arial,sans-serif;font-weight:600/)
 assert.doesNotMatch(css,/overflow-x\s*:\s*hidden/)
 assert.match(classroom,/<RetoNegocioDashboard agenda=\{agendaNegocio\} calendario=\{calendario\} negocio=\{negocio\} herramientas=\{<div className=\{styles.businessTools\}/)
 assert.equal((classroom.match(/<RetoRedes\/>/g)||[]).length,1)
 assert.match(classroom,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio"/)
})

test('bento uses one real metric set; loading/error do not turn unknown commission into zero or draw invented series',()=>{
 const base={periodo:'mes',negocio:{facturacionUSD:300,comisionUSD:null,puntos:300},data:null,error:'',loading:true}
 const initial=html(dashboard.MetricasNegocioReto,base)
 assert.match(initial,/Mi facturación/);assert.match(initial,/Por verificar/);assert.doesNotMatch(initial,/role="img"/)
 const verified=html(dashboard.MetricasNegocioReto,{...base,data,loading:false})
 assert.equal((verified.match(/role="img"/g)||[]).length,0);assert.match(verified,/3 ventas/);assert.match(verified,/Promedio/)
 const missing=html(dashboard.MetricasNegocioReto,{...base,error:'No se pudo comprobar',loading:false})
 assert.doesNotMatch(missing,/role="img"/);assert.match(missing,/Mi comisión/);assert.doesNotMatch(missing,/\$\s*0/)
 const graph=html(dashboard.GraficoVentasReto,{dias:[...dias,{...dias[2],fecha:'2026-12-04',comisionUSD:42}]});assert.equal((graph.match(/<path[^>]*stroke="#658774"/g)||[]).length,2)
 const done=html(dashboard.ObjetivoNegocioReto,{meta:{...meta,facturacionUSD:300},loading:false,error:'',ocupado:false,alGuardar:async()=>true})
 assert.match(done,/goalComplete/);assert.match(done,/¡Objetivo cumplido!/)
 assert.match(read('src/components/reto/RetoNegocioDashboard.module.css'),/@media\(prefers-reduced-motion:no-preference\)/)
})

test('editorial chart insights use only verified active days and actual peak; zero/unknown never invent a highlight',()=>{
 const chart=html(dashboard.GraficoVentasReto,{dias});assert.match(chart,/Días con ventas<\/span><strong>2<\/strong>/);assert.match(chart,/Mejor día · 3 dic/);assert.match(chart,/200[\s\S]*USD/);assert.match(chart,/Comisión por verificar/);
 const zero=html(dashboard.GraficoVentasReto,{dias:dias.map(d=>({...d,facturacionUSD:0,comisionUSD:0,ventas:0,comisionesSinVerificar:0}))});assert.match(zero,/Sin ventas verificadas en este período/);assert.doesNotMatch(zero,/Mejor día|Días con ventas/);
 const blank=html(dashboard.ObjetivoNegocioReto,{meta:{...meta,objetivoUSD:null,objetivoARS:null,revision:0},loading:false,error:'',ocupado:false,alGuardar:async()=>false});assert.match(blank,/Sin objetivo definido/);assert.match(blank,/Sin definir/);
})

test('financial figures precede the exact practical tools; charts follow them without duplicate links',()=>{
 const source=read('src/components/reto/RetoNegocioDashboard.tsx'),pos=source.lastIndexOf('<MetricasNegocioReto');assert.ok(pos>0&&source.indexOf('{herramientas}',pos)>pos&&source.indexOf('<VentasNegocioReto',pos)>source.indexOf('{herramientas}',pos));
 const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx');assert.equal((classroom.match(/className=\{styles.businessTools\}/g)||[]).length,1);assert.equal((classroom.match(/https:\/\/www.andreani.com\/\?tab=cotizar-envio/g)||[]).length,1);
})

test('real chart tooltip follows hovered and tapped day, arrow controls are keyboard-native, unknown remains unknown',()=>{
 const values=[],hooks={...React,useState:v=>{let i=index++;if(!(i in values))values[i]=typeof v==='function'?v():v;return [values[i],n=>{values[i]=typeof n==='function'?n(values[i]):n}]},useId:()=>':chart:'};let index=0
 const chart=load('src/components/reto/RetoNegocioDashboard.tsx',{...deps,react:hooks}).GraficoVentasReto
 const render=()=>{index=0;return chart({dias})};const find=(tree,check)=>nodes(tree,check)[0]
 let tree=render();const prev=find(tree,n=>n.props['aria-label']==='Día anterior'),next=find(tree,n=>n.props['aria-label']==='Día siguiente');assert.ok(prev);assert.equal(next.props.disabled,true);assert.equal(prev.props.type,'button');
 prev.props.onClick();tree=render();const selected=find(tree,n=>n.props.className==='chartDayNav');assert.match(renderToStaticMarkup(selected),/2 dic/);
 const hit=find(tree,n=>n.props['data-dia']==='2026-12-01');hit.props.onPointerEnter({pointerType:'mouse'});tree=render();assert.match(renderToStaticMarkup(find(tree,n=>n.props.className==='chartTooltip')),/1 dic/);assert.match(renderToStaticMarkup(find(tree,n=>n.props.className==='chartTooltip')),/100/);
 find(tree,n=>n.type==='svg'&&n.props.role==='img').props.onPointerLeave({pointerType:'mouse'});tree=render();assert.equal(find(tree,n=>n.props.className==='chartTooltip'),undefined);
 find(tree,n=>n.props['data-dia']==='2026-12-03').props.onPointerDown();tree=render();assert.match(renderToStaticMarkup(find(tree,n=>n.props.className==='chartTooltip')),/Comisión por verificar/);assert.match(renderToStaticMarkup(find(tree,n=>n.props.className==='chartDayValues')),/Por verificar/);
 const css=read('src/components/reto/RetoNegocioDashboard.module.css');assert.match(css,/@keyframes chartBarIn\{from\{transform:scaleY\(0\)\}to\{transform:scaleY\(1\)\}/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.chartBar,\.chartTooltip,\.ringProgress\{animation:none/);assert.match(css,/\.chartDayArrow\{[^}]*min-width:44px;min-height:44px/);
})

test('hover/tap replays exact selected bar, goal ring and prize without changing real values',()=>{
 const values=[],hooks={...React,useState:v=>{let i=index++;if(!(i in values))values[i]=typeof v==='function'?v():v;return [values[i],n=>{values[i]=typeof n==='function'?n(values[i]):n}]},useId:()=>':chart:'};let index=0
 const graph=load('src/components/reto/RetoNegocioDashboard.tsx',{...deps,react:hooks}).GraficoVentasReto
 const render=()=>{index=0;return graph({dias})};let tree=render()
 const bar=date=>nodes(tree,n=>n.type==='rect'&&String(n.key).startsWith(date+':'))[0]
 const b=bar('2026-12-01'),zero=bar('2026-12-02');assert.ok(b.props.height>0);assert.equal(zero.props.height,0);const key=b.key,height=b.props.height
 nodes(tree,n=>n.props['data-dia']==='2026-12-01')[0].props.onPointerEnter({pointerType:'mouse'});tree=render()
 assert.notEqual(bar('2026-12-01').key,key);assert.equal(bar('2026-12-01').props.height,height);assert.equal(bar('2026-12-02').key,zero.key)
 const ring=load('src/components/reto/RetoNegocioDashboard.tsx',{...deps,react:hooks}).AnilloMeta
 values.length=0;index=0;let r=ring({porcentaje:75}),circle=nodes(r,n=>n.props.className==='ringProgress')[0];assert.equal(circle.props.strokeDashoffset,circle.props.strokeDasharray*.25);r.props.onClick();index=0;r=ring({porcentaje:75});assert.notEqual(nodes(r,n=>n.props.className==='ringProgress')[0].key,circle.key)
 const Prize=load('src/components/reto/RetoPrizeProgress.tsx',{'@/app/reto-diciembre/RetoClassroom.module.css':{default:styles},react:hooks}).default
 values.length=0;index=0;let p=Prize({puntos:120,meta:300}),fill=nodes(p,n=>n.props.className==='prizeProgressFill')[0];assert.equal(fill.props.style.width,'40%');p.props.onPointerEnter({pointerType:'mouse'});index=0;p=Prize({puntos:120,meta:300});assert.notEqual(nodes(p,n=>n.props.className==='prizeProgressFill')[0].key,fill.key);assert.equal(nodes(p,n=>n.type==='progress')[0].props.value,120)
 const css=read('src/app/reto-diciembre/RetoClassroom.module.css');assert.match(css,/@keyframes prizeDraw\{from\{transform:scaleX\(0\)\}to\{transform:scaleX\(1\)\}/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.prizeProgressFill\{animation:none/)
})
