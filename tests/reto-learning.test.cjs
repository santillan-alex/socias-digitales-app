/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:html}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,...Object.values(globals));return m.exports}
const uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333',key='reto-diciembre/'+id+'/44444444-4444-4444-8444-444444444444.mp4',stamp='2026-01-01T00:00:00Z'
const esUuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x)
function fixture(opts={}){
 const calls=[],state={enabled:true,status:'aprobada',whop:'verificada',...opts};let reads=0,authReads=0
 const cls={id,activo:true,tipo:'clase',video_key:key,...opts.clase}
 const rows=opts.rows??[{usuaria_id:uid,clase_id:id,completada_at:stamp}]
 const db={from(table){const filters=[];calls.push({table,filters});return {select(){return this},eq(k,v){filters.push([k,v]);return this},in(k,v){filters.push([k,v]);return this},limit(n){assert.equal(table,'reto_diciembre_progreso');assert.equal(n,2);return Promise.resolve({data:rows,count:opts.count??rows.length,error:opts.readError??null})},maybeSingle:async()=>{assert.equal(table,'reto_diciembre_clases');reads++;return {data:opts.missing?null:reads>1&&opts.changed?{...cls,video_key:key+'changed'}:cls,error:opts.classError??null}}}},rpc:async(name,args)=>{calls.push({rpc:name,args});assert.equal(name,opts.sequence&&cls.tipo==='clase'?'registrar_progreso_reto_diciembre_secuencial':'registrar_progreso_reto_diciembre');assert.equal(args.p_usuaria_id,uid);assert.equal(args.p_clase_id,id);return {data:opts.rpcDenied?null:{clase_id:id,completada_at:stamp},error:opts.rpcError??null}}}
 const server=load('src/lib/reto-learning-server.ts',{'./reto-experience':{retoExperienciaNuevaPara:()=>opts.nonPilot!==true},'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/admin':{createAdminClient:()=>db},'./reto-diciembre-server':{retoAprendizajeHabilitado:()=>state.enabled,estadoRetoDiciembre:async()=>{authReads++;return {estado:authReads>1&&opts.revoke?'revocada':state.status,usuariaId:uid}},claveVideoReto:(i,k)=>i===id&&k===key},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>{calls.push('whop');return {estado:state.whop}}},'./class-management':{esUuid},'./reto-class-sequence':{secuenciaRetoHabilitada:()=>state.sequence===true},'./reto-class-sequence-server':{comprobarSecuenciaClaseReto:async(d,u,c)=>{assert.equal(d,db);assert.equal(u,uid);assert.equal(c,id);calls.push('sequence');return opts.sequenceState??'abierta'}}})
 return {server,calls,state}
}
test('welcome permits own approved cohort before Whop; regular lessons require verified current affiliation',async()=>{
 const welcome=fixture({clase:{tipo:'bienvenida'},whop:'sin_conectar'});assert.deepEqual(await welcome.server.registrarProgresoReto(id),{status:200,claseId:id,completada:true});assert.equal(welcome.calls.includes('whop'),false)
 for(const whop of ['sin_conectar','pendiente','sin_acceso','error']){const f=fixture({whop});assert.equal((await f.server.registrarProgresoReto(id)).status,403);assert.equal(f.calls.some(x=>x.rpc),false)}
 const regular=fixture();assert.equal((await regular.server.registrarProgresoReto(id)).status,200);assert.equal(regular.calls.includes('whop'),true)
})
test('disabled schema, invalid class, hidden/foreign video and non-approved cohort never write learning or financial rows',async()=>{
 for(const opts of [{enabled:false},{status:'pendiente'},{status:'revocada'},{status:'admin'},{missing:true},{clase:{activo:false}},{clase:{tipo:'other'}},{clase:{id:other}},{clase:{video_key:'clases/'+id+'.mp4'}}]){const f=fixture(opts);assert.notEqual((await f.server.registrarProgresoReto(id)).status,200);assert.equal(f.calls.some(x=>x.rpc),false)}
 const f=fixture();assert.equal((await f.server.registrarProgresoReto('bad')).status,400);assert.deepEqual(f.calls,[])
})
test('revocation/replacement and a failed atomic backend readback do not confirm completion',async()=>{
 for(const opts of [{revoke:true},{changed:true},{rpcDenied:true},{rpcError:{}},{classError:{}}]){const f=fixture(opts);assert.notEqual((await f.server.registrarProgresoReto(id)).status,200);if(opts.revoke||opts.changed)assert.equal(f.calls.some(x=>x.rpc),false)}
 const f=fixture();assert.deepEqual(await f.server.registrarProgresoReto(id),await f.server.registrarProgresoReto(id));assert.ok(f.calls.filter(x=>x.table).every(x=>x.table==='reto_diciembre_clases'));assert.ok(!JSON.stringify(f.calls).match(/ranking|puntos|ventas|comision/))
})
test('sequence flag enforces regular completion before writes and leaves welcome and legacy RPC behavior intact',async()=>{
 for(const [sequenceState,status] of [['bloqueada',403],['error',503]]){const f=fixture({sequence:true,sequenceState});assert.equal((await f.server.registrarProgresoReto(id)).status,status);assert.ok(f.calls.includes('sequence'));assert.equal(f.calls.some(x=>x.rpc),false)}
 const first=fixture({sequence:true});assert.equal((await first.server.registrarProgresoReto(id)).status,200);assert.ok(first.calls.includes('sequence'));assert.deepEqual(first.calls.find(x=>x.rpc).args,{p_usuaria_id:uid,p_clase_id:id,p_video_key:key})
 const welcome=fixture({sequence:true,sequenceState:'bloqueada',clase:{tipo:'bienvenida'},whop:'sin_conectar'});assert.equal((await welcome.server.registrarProgresoReto(id)).status,200);assert.equal(welcome.calls.includes('sequence'),false)
 const disabled=fixture({sequence:false,sequenceState:'bloqueada'});assert.equal((await disabled.server.registrarProgresoReto(id)).status,200);assert.equal(disabled.calls.includes('sequence'),false)
})
test('reader preserves exact own completion after reload and distinguishes unavailable reads from no progress',async()=>{
 const f=fixture();assert.deepEqual(await f.server.leerProgresoReto([id]),{estado:'lista',completadas:[id]});assert.deepEqual(f.calls[0].filters,[['usuaria_id',uid],['clase_id',[id]]])
 const empty=fixture({rows:[]});assert.deepEqual(await empty.server.leerProgresoReto([id]),{estado:'lista',completadas:[]})
 for(const opts of [{rows:[{usuaria_id:other,clase_id:id,completada_at:stamp}]},{rows:[{usuaria_id:uid,clase_id:other,completada_at:stamp}]},{rows:[{usuaria_id:uid,clase_id:id,completada_at:'bad'}]},{count:2},{readError:{}},{revoke:true}]){const f=fixture(opts);assert.notEqual((await f.server.leerProgresoReto([id])).estado,'lista')}
 const off=fixture({enabled:false});assert.equal((await off.server.leerProgresoReto([id])).estado,'deshabilitado');assert.deepEqual(off.calls,[])
})
test('learning read tolerates minor database clock drift without accepting implausibly future completion',async()=>{
 const near=fixture({rows:[{usuaria_id:uid,clase_id:id,completada_at:new Date(Date.now()+30000).toISOString()}]});assert.equal((await near.server.leerProgresoReto([id])).estado,'lista')
 const future=fixture({rows:[{usuaria_id:uid,clase_id:id,completada_at:new Date(Date.now()+120000).toISOString()}]});assert.equal((await future.server.leerProgresoReto([id])).estado,'error')
})
test('progress API accepts only one class ID from same origin; no owner, totals or points from client',async()=>{
 const calls=[],route=load('src/app/api/reto-diciembre/progreso/route.ts',{'@/lib/reto-learning-server':{registrarProgresoReto:async id=>{calls.push(id);return {status:200,claseId:id,completada:true}}}})
 const url='https://example.invalid/api/reto-diciembre/progreso',request=(body,headers={},query='')=>new Request(url+query,{method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json',...headers},body})
 for(const [body,headers,query] of [[JSON.stringify({claseId:id,owner:other}),{},''],[JSON.stringify({claseId:id,puntos:999}),{},''],['{}',{},''],[JSON.stringify({claseId:id}),{origin:'https://evil.invalid'},''],[JSON.stringify({claseId:id}),{},'?owner=other'],[JSON.stringify({claseId:id}),{'content-type':'text/plain'},''],['x'.repeat(129),{},'']])assert.ok([400,403,413].includes((await route.POST(request(body,headers,query))).status))
 assert.deepEqual(calls,[]);const ok=await route.POST(request(JSON.stringify({claseId:id})));assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{claseId:id,completada:true});assert.deepEqual(calls,[id]);assert.equal(route.GET,undefined)
})
function player(props,responses=[true],videoResponses=[true]){
 const slots=[],calls=[],refreshes=[],timers=new Map(),listeners=new Map();let cursor=0,now=1000000,timerId=0
 const fakeDocument={hidden:false,addEventListener(type,fn){listeners.set(type,fn)},removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type)}}
 const fakeTimers={setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,at:now+ms});return id},clearTimeout(id){timers.delete(id)}}
 const hooks={useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||JSON.stringify(old.deps)!==JSON.stringify(deps)){old?.cleanup?.();slots[i]={deps,cleanup:fn()}}},useState(value){const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value}]},useRef(value){const i=cursor++;if(!(i in slots))slots[i]={current:value};return slots[i]}}
 const Comp=load('src/app/reto-diciembre/RetoVideo.tsx',{'react':hooks,'./RetoClassroom.module.css':{default:new Proxy({},{get:(_,k)=>String(k)})},'next/navigation':{useRouter:()=>({refresh:()=>refreshes.push(true)})}},{...fakeTimers,document:fakeDocument,Date:{now:()=>now},fetch:async(url,options)=>{calls.push({url,options});if(url.endsWith('/video')){const ok=videoResponses.shift()??true;return {ok,json:async()=>ok?{url:'https://example.invalid/private.mp4',expiresIn:300}:{error:'Tu acceso cambió. Volvé a ingresar.'}}};const ok=responses.shift()??true;return {ok,json:async()=>ok?{claseId:props.id??id,completada:true}:{error:'unavailable'}}}}).default
 const render=()=>{cursor=0;return Comp({id,...props})}
 function find(tree,type,label){if(!tree||typeof tree!=='object')return null;if(tree.type===type&&(label===undefined||tree.props.children===label))return tree;for(const child of React.Children.toArray(tree.props?.children)){const got=find(child,type,label);if(got)return got}return null}
 const settle=()=>new Promise(r=>setImmediate(r))
 const attach=media=>{const v=find(render(),'video');v.props.ref.current=media;return v}
 function advance(ms){const end=now+ms;for(;;){const due=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;now=due[1].at;timers.delete(due[0]);due[1].fn()}now=end}
 const hidden=value=>{fakeDocument.hidden=value;listeners.get('visibilitychange')?.()}
 const unmount=()=>{for(const state of slots)state?.cleanup?.()}
 return {render,find,calls,refreshes,settle,attach,advance,hidden,unmount,timers}
}
test('player records only at ended, confirms congratulations after backend success and avoids duplicate events',async()=>{
 const f=player({registro:true});let tree=f.render();assert.doesNotMatch(html(tree),/Clase completada/);await f.find(tree,'button','Ver clase').props.onClick();tree=f.render();const v=f.find(tree,'video');assert.ok(v);assert.equal(f.calls.length,1);v.props.onEnded();v.props.onEnded();await f.settle();tree=f.render();assert.equal(f.calls.length,2);assert.deepEqual(JSON.parse(f.calls[1].options.body),{claseId:id});assert.match(html(tree),/¡Clase completada! Seguís avanzando/);assert.equal(f.refreshes.length,1);f.find(tree,'video').props.onEnded();await f.settle();assert.equal(f.calls.length,2)
})
test('player permits retry after failure and completed prop survives reload; legacy playback does not register',async()=>{
 const f=player({registro:true},[false,true]);await f.find(f.render(),'button','Ver clase').props.onClick();f.find(f.render(),'video').props.onEnded();await f.settle();let tree=f.render();assert.match(html(tree),/no pudimos guardar tu avance/);assert.doesNotMatch(html(tree),/¡Clase completada!/);f.find(tree,'button','Reintentar guardar avance').props.onClick();await f.settle();tree=f.render();assert.match(html(tree),/¡Clase completada!/)
 const complete=player({registro:true,completada:true});assert.match(html(complete.render()),/¡Clase completada!/);assert.equal(complete.calls.length,0)
 const legacy=player({});await legacy.find(legacy.render(),'button','Ver clase').props.onClick();legacy.find(legacy.render(),'video').props.onEnded();await legacy.settle();assert.equal(legacy.calls.length,1)
})
test('welcome player has distinct accessible wording and advances through the same confirmed progress mechanism',async()=>{
 const f=player({registro:true,bienvenida:true});let tree=f.render();const play=f.find(tree,'button');assert.equal(play.props['aria-label'],'Reproducir video de bienvenida');assert.equal(f.find(tree,'button','Ver clase'),null)
 assert.match(html(tree),/BIENVENIDA/);assert.match(html(tree),/RETO DICIEMBRE/);assert.match(play.props.style.backgroundImage,/bienvenida-video\.webp/);assert.equal(f.find(tree,'video'),null);assert.equal(f.calls.length,0)
 await play.props.onClick();tree=f.render();const video=f.find(tree,'video');assert.equal(video.props['aria-label'],'Video de bienvenida');assert.equal(video.props.poster,'/reto-diciembre/bienvenida-video.webp');assert.equal(video.props.controls,true);assert.equal(video.props.playsInline,true);assert.equal(video.props.preload,'metadata');assert.equal(video.props.autoPlay,true);assert.equal(f.calls.length,1);assert.equal(f.refreshes.length,0)
 video.props.onEnded();await f.settle();assert.equal(f.refreshes.length,1);assert.deepEqual(JSON.parse(f.calls[1].options.body),{claseId:id});assert.match(html(f.render()),/¡Bienvenida completada!/)
})
test('one authenticated automatic media retry keeps the playback position after an expired range, never reports completion early',async()=>{
 const f=player({registro:true,bienvenida:true});await f.find(f.render(),'button').props.onClick();let video=f.find(f.render(),'video')
 const firstKey=video.key;assert.equal(video.props.autoPlay,true)
 const active={currentTime:306.5,paused:false,error:null,duration:321.85};video.props.onPlay();video.props.onTimeUpdate({currentTarget:active})
 // A reset on the failing browser exposes currentTime 0; the saved position remains exact.
 active.currentTime=0;active.error={code:2};active.paused=true;video.props.onPause({currentTarget:active})
 video.props.onError({currentTarget:active});video.props.onError({currentTarget:active});await f.settle()
 const restored=f.find(f.render(),'video');assert.notEqual(restored.key,firstKey);assert.equal(restored.props.autoPlay,undefined);assert.equal(restored.props.playsInline,true);assert.equal(restored.props.controls,true)
 assert.equal(f.calls.length,2);assert.ok(f.calls.every(c=>c.url==='/api/reto-diciembre/'+id+'/video'&&c.options.credentials==='same-origin'&&c.options.cache==='no-store'))
 let plays=0;const resumed={currentTime:0,paused:true,error:null,duration:321.85,play(){plays++;return Promise.resolve()}}
 restored.props.onLoadedMetadata({currentTarget:resumed});assert.equal(resumed.currentTime,306.5);assert.equal(plays,1);assert.equal(f.calls.length,2)
 restored.props.onEnded();await f.settle();assert.equal(f.calls.length,3);assert.match(html(f.render()),/Bienvenida completada/)
})
test('paused video stays paused and repeated failures stop at one automatic renewal; explicit retry preserves position',async()=>{
 const f=player({registro:true});await f.find(f.render(),'button','Ver clase').props.onClick();let video=f.find(f.render(),'video');const paused={currentTime:125,paused:true,error:null,duration:180}
 video.props.onPause({currentTarget:paused});paused.error={code:2};video.props.onError({currentTarget:paused});await f.settle()
 video=f.find(f.render(),'video');let plays=0;const resumed={currentTime:0,paused:true,error:null,duration:180,play(){plays++;return Promise.resolve()}}
 video.props.onLoadedMetadata({currentTarget:resumed});assert.equal(resumed.currentTime,125);assert.equal(plays,0);assert.equal(f.calls.length,2)
 resumed.error={code:2};video.props.onError({currentTarget:resumed});await f.settle();assert.equal(f.calls.length,2);assert.match(html(f.render()),/Volvé a cargarlo/);assert.equal(f.find(f.render(),'video'),null)
 await f.find(f.render(),'button','Ver clase').props.onClick();video=f.find(f.render(),'video');const third={currentTime:0,paused:true,error:null,duration:100,play(){plays++;return Promise.resolve()}};video.props.onLoadedMetadata({currentTarget:third});assert.equal(third.currentTime,99.75);assert.equal(plays,0);assert.equal(f.calls.length,3)
})
test('revoked playback recheck never reuses an expired URL, and a mobile autoplay refusal keeps native controls',async()=>{
 const denied=player({registro:true},[true],[true,false]);await denied.find(denied.render(),'button','Ver clase').props.onClick();const before=denied.find(denied.render(),'video');before.props.onError({currentTarget:{currentTime:20,paused:false,error:{code:2}}});await denied.settle()
 assert.equal(denied.calls.length,2);assert.equal(denied.find(denied.render(),'video'),null);assert.match(html(denied.render()),/Tu acceso cambió/);assert.doesNotMatch(html(denied.render()),/Clase completada/)
 const mobile=player({registro:true,bienvenida:true});await mobile.find(mobile.render(),'button').props.onClick();let video=mobile.find(mobile.render(),'video');video.props.onError({currentTarget:{currentTime:3,paused:false,error:{code:2}}});await mobile.settle();video=mobile.find(mobile.render(),'video');const resumed={currentTime:0,paused:true,error:null,duration:320,play(){return Promise.reject(Error('Autoplay refused'))}};video.props.onLoadedMetadata({currentTarget:resumed});await mobile.settle();assert.equal(resumed.currentTime,3);assert.equal(video.props.controls,true);assert.equal(video.props.playsInline,true);assert.equal(mobile.calls.length,2)
})
test('Flor can select welcome and reuse the existing private upload; empty class list contains no invented class/video',()=>{
 const Comp=load('src/app/admin/reto-diciembre/RetoAdmin.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})},'./RetoUpload':{default:({claseId})=>React.createElement('div',{'data-upload-class':claseId})},'./RetoRegistroLink':{default:()=>null},'./RetoMensajeDiarioAdmin':{default:()=>null},'./RetoModulosAdmin':{default:()=>null},'@/components/reto/RetoPremios':{RetoPremiosBadge:()=>null},'./RetoWorkflowNav':load('src/app/admin/reto-diciembre/RetoWorkflowNav.tsx')}).default
 const empty=html(React.createElement(Comp,{miembros:[],clases:[],aprendizajeHabilitado:true}));assert.match(empty,/Bienvenida al Reto/);assert.match(empty,/Todavía no hay videos/);assert.doesNotMatch(empty,/data-upload-class/)
 const filled=html(React.createElement(Comp,{miembros:[],clases:[{id,titulo:'Video real',descripcion:'',orden:0,activo:false,tieneVideo:false,tipo:'bienvenida'}],aprendizajeHabilitado:true,encuestaRetoActiva:true}));assert.match(filled,/data-upload-class=/);assert.match(filled,/Bienvenida · Borrador/);assert.match(filled,/href="\/admin\/reto-diciembre\/encuesta"/)
 const legacy=html(React.createElement(Comp,{miembros:[],clases:[]}));assert.doesNotMatch(legacy,/Bienvenida al Reto/)
})
test('admin validates welcome type, keeps drafts and reports the unique published welcome conflict',async()=>{
 const domain=load('src/lib/reto-diciembre-server.ts',{'server-only':{},'@/lib/supabase/server':{},'@/lib/supabase/admin':{}})
 assert.deepEqual(domain.fichaReto({titulo:'Bienvenida',descripcion:'',orden:0,tipo:'bienvenida'}),{titulo:'Bienvenida',descripcion:'',orden:0,tipo:'bienvenida'});assert.equal(domain.fichaReto({titulo:'Clase',orden:0,tipo:'otro'}),null)
 const writes=[],setting={enabled:true,duplicate:false};let action
 const db={from(table){assert.equal(table,'reto_diciembre_clases');return {insert(v){writes.push(v);action='insert';return this},update(v){writes.push(v);action='update';return this},eq(){return this},select(){return this},single:async()=>({data:{id}}),maybeSingle:async()=>action==='update'?{data:null,error:setting.duplicate?{code:'23505'}:null}:{data:{id,video_key:key,tipo:'bienvenida'}}}}}
 const route=load('src/app/api/admin/reto-diciembre/route.ts',{'next/server':{NextResponse:Response},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:other}})},'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/reto-diciembre-server':{...domain,retoDiciembreHabilitado:()=>true,retoAprendizajeHabilitado:()=>setting.enabled},'@/lib/class-management':{esUuid},'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false,encuestaRetoPara:()=>false}})
 const send=body=>route.POST(new Request('https://example.invalid/api/admin/reto-diciembre',{method:'POST',body:JSON.stringify(body)}))
 assert.equal((await send({action:'crear',titulo:'Bienvenida',descripcion:'',orden:0,tipo:'bienvenida'})).status,200);assert.deepEqual(writes[0],{titulo:'Bienvenida',descripcion:'',orden:0,tipo:'bienvenida',activo:false})
 assert.equal((await send({action:'crear',titulo:'Clase',orden:0,tipo:'otro'})).status,400)
 setting.enabled=false;assert.equal((await send({action:'crear',titulo:'Bienvenida',orden:0,tipo:'bienvenida'})).status,503);setting.enabled=true;setting.duplicate=true;action=null
 const duplicate=await send({action:'publicar',id});assert.equal(duplicate.status,409);assert.match((await duplicate.json()).error,/Ya hay una bienvenida publicada/)
})
test('migration separates learning from sales, keeps one active welcome and uses idempotent service-only cohort/class locks',()=>{
 const sql=read('supabase/migrations/20261202212306_reto_welcome_and_learning_progress.sql')
 assert.match(sql,/tipo text not null default 'clase'/);assert.match(sql,/unique index[\s\S]*where tipo='bienvenida' and activo/);assert.match(sql,/primary key\(usuaria_id,clase_id\)/);assert.match(sql,/enable row level security/);assert.match(sql,/estado='aprobada' for share/);assert.match(sql,/tipo=p_tipo and video_key=p_video_key/);assert.match(sql,/on conflict \(usuaria_id,clase_id\) do nothing/);assert.match(sql,/security invoker set search_path=''/);assert.doesNotMatch(sql,/grant[^;]+to (?:anon|authenticated).*progreso|update public\.perfiles|insert into.*ranking/i)
})

test('learning endpoints do not read or write progress for a nonpilot owner',async()=>{
 const f=fixture({nonPilot:true});assert.equal((await f.server.leerProgresoReto([id])).estado,'sin_acceso');assert.equal((await f.server.registrarProgresoReto(id)).status,403);assert.equal(f.calls.length,0)
})

test('regular audio reload obtains new authorized URL and preserves exact playing or paused position; no early progress',async()=>{
 for(const paused of [false,true]){
  const f=player({registro:true});await f.find(f.render(),'button','Ver clase').props.onClick()
  const initial={currentTime:198.25,paused,error:null,duration:398.524,ended:false,seeking:false};const v=f.attach(initial)
  if(!paused)v.props.onPlay();v.props.onTimeUpdate({currentTarget:initial})
  const action=f.find(f.render(),'button','¿Sin sonido? Recargar desde donde estaba');assert.ok(action)
  action.props.onClick();action.props.onClick();await f.settle()
  assert.equal(f.calls.length,2);assert.equal(f.calls[1].url,'/api/reto-diciembre/'+id+'/video');assert.equal(f.calls[1].options.credentials,'same-origin')
  let plays=0;const resumed={currentTime:0,paused:true,error:null,duration:398.524,play(){plays++;return Promise.resolve()}}
  f.attach(resumed).props.onLoadedMetadata({currentTarget:resumed});assert.equal(resumed.currentTime,198.25);assert.equal(plays,paused?0:1)
  assert.doesNotMatch(html(f.render()),/Clase completada/);assert.equal(f.calls.length,2)
 }
 const denied=player({registro:true},[true],[true,false]);await denied.find(denied.render(),'button','Ver clase').props.onClick()
 denied.attach({currentTime:201,paused:false,ended:false,error:null,duration:398.524});denied.find(denied.render(),'button','¿Sin sonido? Recargar desde donde estaba').props.onClick();await denied.settle()
 assert.equal(denied.find(denied.render(),'video'),null);assert.match(html(denied.render()),/Tu acceso cambió/);assert.doesNotMatch(html(denied.render()),/Clase completada/);assert.equal(denied.calls.length,2)
})
test('regular stalled and waiting recovery requires near-expiry signature and genuinely stopped playhead, once only',async()=>{
 const f=player({registro:true});await f.find(f.render(),'button','Ver clase').props.onClick()
 const media={currentTime:260,paused:false,error:null,duration:398.524,ended:false,seeking:false};let v=f.attach(media);v.props.onPlay()
 // Young signature: network jitter isn't a reason to reauthorize or swap.
 v.props.onWaiting({currentTarget:media});f.advance(8000);await f.settle();assert.equal(f.calls.length,1)
 f.advance(263000)
 // Healthy progress despite stalled event: cancel watchdog.
 v.props.onStalled({currentTarget:media});media.currentTime+=1;v.props.onTimeUpdate({currentTarget:media});f.advance(9000);await f.settle();assert.equal(f.calls.length,1)
 // Waiting + stalled are one watchdog, not two concurrent requests.
 v.props.onWaiting({currentTarget:media});v.props.onStalled({currentTarget:media});assert.equal(f.timers.size,1)
 f.advance(7999);await f.settle();assert.equal(f.calls.length,1)
 f.advance(1);await f.settle();assert.equal(f.calls.length,2)
 let plays=0;const resumed={currentTime:0,paused:false,error:null,duration:398.524,ended:false,seeking:false,play(){plays++;return Promise.resolve()}}
 v=f.attach(resumed);v.props.onLoadedMetadata({currentTarget:resumed});assert.equal(resumed.currentTime,261);assert.equal(plays,1)
 v.props.onPlay();f.advance(300000);v.props.onStalled({currentTarget:resumed});v.props.onWaiting({currentTarget:resumed});f.advance(9000);await f.settle();assert.equal(f.calls.length,2);assert.doesNotMatch(html(f.render()),/Clase completada/)
})
test('stall cancellation on playing, seeking, pause, background, unmount and welcome never forces healthy playback',async()=>{
 for(const stop of ['playing','seeking','pause','hidden','unmount']){
  const f=player({registro:true});await f.find(f.render(),'button','Ver clase').props.onClick()
  const media={currentTime:100,paused:false,error:null,duration:398.524,ended:false,seeking:false};const v=f.attach(media);v.props.onPlay();f.advance(280000)
  v.props.onWaiting({currentTarget:media});assert.equal(f.timers.size,1)
  if(stop==='playing')v.props.onPlaying()
  if(stop==='seeking'){media.seeking=true;v.props.onSeeking({currentTarget:media})}
  if(stop==='pause'){media.paused=true;v.props.onPause({currentTarget:media})}
  if(stop==='hidden'){f.hidden(true);f.hidden(false)}
  if(stop==='unmount')f.unmount()
  assert.equal(f.timers.size,0);f.advance(10000);await f.settle();assert.equal(f.calls.length,1,stop)
 }
 const welcome=player({registro:true,bienvenida:true});await welcome.find(welcome.render(),'button').props.onClick()
 const media={currentTime:290,paused:false,seeking:false,ended:false,error:null,duration:321};const video=welcome.attach(media);video.props.onPlay();welcome.advance(310000);video.props.onWaiting({currentTarget:media});welcome.advance(10000);await welcome.settle()
 assert.equal(welcome.calls.length,1);assert.equal(welcome.find(welcome.render(),'button','¿Sin sonido? Recargar desde donde estaba'),null)
})

test('exact published Envíos shows the lightweight poster before any request, keeps native controls and authenticated recovery/progress',async()=>{
 const envios='b849196f-1841-41b4-9adf-fb224f1fbbb1',poster='/reto-diciembre/envios-poster.webp';const f=player({id:envios,registro:true})
 let tree=f.render(),play=f.find(tree,'button');assert.equal(play.props['aria-label'],'Ver clase: Envíos');assert.equal(play.props['aria-busy'],false);assert.match(play.props.style.backgroundImage,/envios-poster\.webp/);assert.match(html(tree),/Ver clase/);assert.equal(f.find(tree,'video'),null);assert.equal(f.calls.length,0)
 const loading=play.props.onClick();play=f.find(f.render(),'button');assert.equal(play.props['aria-label'],'Cargando clase: Envíos');assert.equal(play.props['aria-busy'],true);assert.equal(play.props.disabled,true);await loading
 let video=f.find(f.render(),'video');assert.equal(video.props.poster,poster);assert.equal(video.props.controls,true);assert.equal(video.props.playsInline,true);assert.equal(video.props.autoPlay,undefined);assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,'/api/reto-diciembre/'+envios+'/video');assert.equal(f.calls[0].options.credentials,'same-origin')
 const media={currentTime:97.25,paused:true,error:null,duration:398.524,ended:false,seeking:false};f.attach(media);f.find(f.render(),'button','¿Sin sonido? Recargar desde donde estaba').props.onClick();await f.settle()
 assert.equal(f.calls.length,2);assert.equal(f.calls[1].url,f.calls[0].url);assert.equal(f.calls[1].options.cache,'no-store');video=f.find(f.render(),'video');assert.equal(video.props.poster,poster);const resumed={currentTime:0,paused:true,error:null,duration:398.524};video.props.onLoadedMetadata({currentTarget:resumed});assert.equal(resumed.currentTime,97.25);assert.equal(f.refreshes.length,0)
 video.props.onEnded();await f.settle();assert.equal(f.calls.length,3);assert.deepEqual(JSON.parse(f.calls[2].options.body),{claseId:envios});assert.equal(f.refreshes.length,1);assert.match(html(f.render()),/¡Clase completada!/)
 const css=read('src/app/reto-diciembre/RetoClassroom.module.css');assert.match(css,/\.classPosterButton\{[^}]*width:100%;min-width:0;aspect-ratio:16\/9/);assert.match(css,/\.classPosterButton:focus-visible\{[^}]*outline:/)
 const asset=fs.readFileSync(path.join(__dirname,'../public'+poster));assert.equal(asset.toString('ascii',0,4),'RIFF');assert.equal(asset.toString('ascii',8,12),'WEBP');assert.ok(asset.length<100000)
})
test('Envíos poster never bypasses access after a failed video request; other classes and bienvenida retain their distinct original behavior',async()=>{
 const envios='b849196f-1841-41b4-9adf-fb224f1fbbb1',denied=player({id:envios,registro:true},[true],[false]);await denied.find(denied.render(),'button').props.onClick();const d=denied.render();assert.equal(denied.find(d,'video'),null);assert.equal(denied.calls.length,1);assert.match(html(d),/Tu acceso cambió/);assert.equal(denied.find(d,'button').props['aria-label'],'Ver clase: Envíos');assert.equal(denied.refreshes.length,0)
 const normal=player({id:other});const n=normal.render();assert.equal(normal.find(n,'button','Ver clase').props.style,undefined);assert.doesNotMatch(html(n),/envios-poster\.webp/);await normal.find(n,'button','Ver clase').props.onClick();assert.equal(normal.find(normal.render(),'video').props.poster,undefined)
 const welcome=player({id:envios,bienvenida:true});const w=welcome.render();assert.equal(welcome.find(w,'button').props['aria-label'],'Reproducir video de bienvenida');assert.match(welcome.find(w,'button').props.style.backgroundImage,/bienvenida-video\.webp/);await welcome.find(w,'button').props.onClick();assert.equal(welcome.find(welcome.render(),'video').props.poster,'/reto-diciembre/bienvenida-video.webp')
})
