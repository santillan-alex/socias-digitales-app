/* eslint-disable @typescript-eslint/no-require-imports */
// Synthetic, normal flow only; no Supabase, R2, email, real students or writes.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path')
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8')
const load=(p,dependencies={})=>{
 const m={exports:{}}
 new Function('require','exports','module','process',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>Object.hasOwn(dependencies,name)?dependencies[name]:name==='server-only'?{}:require(name),m.exports,m,{env:dependencies.__env||{}})
 return m.exports
}
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const flow=load('src/lib/farmasi-registration.ts')
test('Reto Diciembre has fixed confirmation and onboarding destinations; older flows remain',()=>{
 assert.equal(flow.destinoConfirmacion('reto-diciembre'),'/registro/reto-diciembre')
 assert.equal(flow.destinoTrasBienvenida('reto-diciembre'),'/registro/reto-diciembre')
 assert.equal(flow.destinoConfirmacion('farmasi'),'/registro/farmasi')
 assert.equal(flow.destinoTrasBienvenida('farmasi'),'/classroom?espacio=farmasi')
 assert.equal(flow.destinoConfirmacion('recovery'),'/crear-contrasena')
 assert.equal(flow.destinoTrasBienvenida(['reto-diciembre']),'/inicio')
})
function entrada({flag=true,user={id,email_confirmed_at:'fixture'},perfil={rol:'alumna',estado:'activa'},encuesta=true,estado,error=false}={}){
 const calls=[]
 const fuente={perfiles:perfil,bienvenida_perfiles:encuesta?{completado_at:'fixture'}:null,reto_diciembre_membresias:estado?{estado}:null}
 const domain=load('src/lib/reto-diciembre-server.ts',{
  __env:flag?{RETO_DICIEMBRE_ENABLED:'true'}:{},
  '@/lib/supabase/server':{createClient:async()=>{calls.push('client');return{auth:{getUser:async()=>({data:{user}})},from:table=>({select:()=>({eq:()=>({maybeSingle:async()=>{calls.push(table);return {data:fuente[table],error:table==='reto_diciembre_membresias'&&error}}})})})}}},
  '@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:'pendiente'}}})}
 })
 return{module:domain,calls}
}
test('gated entry models the ordinary registration and review stages',async()=>{
 for(const [config,expected] of [[{flag:false},'deshabilitado'],[{user:null},'sin_sesion'],[{user:{id}},'sin_confirmar'],[{encuesta:false},'encuesta'],[{perfil:{rol:'alumna',estado:'pausada'}},'inactiva'],[{perfil:{rol:'admin',estado:'activa'}},'admin'],[{},'sin_solicitud'],[{estado:'pendiente'},'pendiente'],[{estado:'aprobada'},'aprobada'],[{estado:'revocada'},'revocada'],[{error:true},'error']]){
  const x=entrada(config)
  assert.equal((await x.module.estadoRetoDiciembre()).estado,expected)
  if(!config.flag&&expected==='deshabilitado')assert.equal(x.calls.length,0)
 }
})
test('completed survey followed by request and pending status; existing status is idempotent',async()=>{
 const x=entrada()
 const endpoint=load('src/app/api/reto-diciembre/solicitud/route.ts',{'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':x.module})
 const request=()=>new Request('https://example.invalid/api/reto-diciembre/solicitud',{method:'POST',headers:{origin:'https://example.invalid'}})
 assert.deepEqual(await (await endpoint.POST(request())).json(),{estado:'pendiente'})
 assert.deepEqual(x.calls.at(-1),['solicitar_reto_diciembre',{p_usuaria_id:id}])
 const pending=entrada({estado:'pendiente'}),p=load('src/app/api/reto-diciembre/solicitud/route.ts',{'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':pending.module})
 assert.deepEqual(await (await p.POST(request())).json(),{estado:'pendiente'})
 assert.equal(pending.calls.some(Array.isArray),false)
})
test('Flor reviews the verified member, separate cohort status only',async()=>{
 const calls=[],domain=entrada().module
 const route=load('src/app/api/admin/reto-diciembre/route.ts',{
  'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':domain,'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false,encuestaRetoPara:()=>false},
  '@/lib/class-management':{esUuid:v=>v===id},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:'flor'}})},
  '@/lib/supabase/admin':{createAdminClient:()=>({auth:{admin:{getUserById:async()=>({data:{user:{id,email_confirmed_at:'fixture'}}})}},rpc:async(name,args)=>{calls.push([name,args]);return {data:args.p_estado}}})}
 })
 const send=action=>route.POST(new Request('https://example.invalid/api/admin/reto-diciembre',{method:'POST',body:JSON.stringify({action,id})}))
 assert.deepEqual(await(await send('aprobar')).json(),{estado:'aprobada'})
 assert.deepEqual(await(await send('revocar')).json(),{estado:'revocada'})
 assert.deepEqual(calls,[['revisar_reto_diciembre',{p_usuaria_id:id,p_estado:'aprobada'}],['revisar_reto_diciembre',{p_usuaria_id:id,p_estado:'revocada'}]])
})
test('published class video is offered only to an approved cohort member',async()=>{
 const key='reto-diciembre/'+id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4'
 for(const estado of ['pendiente','aprobada','revocada']){
  const x=entrada({estado}),calls=[]
  const query={select(){return this},eq(){return this},maybeSingle:async()=>({data:{id,activo:true,video_key:key}})}
  const route=load('src/app/api/reto-diciembre/[id]/video/route.ts',{'@/lib/reto-experience':{retoExperienciaNuevaPara:()=>true},
   'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':x.module,'@/lib/class-management':{esUuid:v=>v===id},
   '@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{calls.push(table);return query}})},
   '@/lib/reto-class-sequence':{secuenciaRetoHabilitada:()=>false},'@/lib/reto-class-sequence-server':{comprobarSecuenciaClaseReto:async()=>{throw Error('sequence off')}},
   '@/lib/reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>false,leerMiAfiliacionReto:async()=>({estado:'verificada'})},
   '@/lib/r2-upload':{firmarVideoReto:()=> 'https://example.invalid/video',r2Configurado:()=>true}
  })
  const response=await route.GET(new Request('https://example.invalid'),{params:Promise.resolve({id})})
  if(estado==='aprobada'){assert.deepEqual(await response.json(),{url:'https://example.invalid/video',expiresIn:300});assert.deepEqual(calls,['reto_diciembre_clases','reto_diciembre_clases'])}
  else {assert.equal(response.status,403);assert.deepEqual(calls,[])}
 }
})
test('proposed migration preserves roles and separates cohort membership/class storage',()=>{
 const sql=read('supabase/reto-diciembre-proposed.sql')
 assert.match(sql,/alter table public.reto_diciembre_membresias enable row level security/)
 assert.match(sql,/alter table public.reto_diciembre_clases enable row level security/)
 assert.match(sql,/grant select \(id,titulo,descripcion,orden,activo\)/)
 assert.match(sql,/estado='pendiente'/)
 assert.doesNotMatch(sql,/update public\.perfiles/i)
 assert.match(read('src/app/api/admin/reto-diciembre/video/route.ts'),/activo:false/)
 assert.match(read('src/lib/r2-upload.ts'),/sd-reto-diciembre-upload-v1:/)
})
test('entry pages route normal users back to survey, review or approved classroom',async()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
 const common={
  'next/navigation':{redirect:x=>{throw new Error('redirect:'+x)}},
  '@/lib/farmasi-registration':flow,
  '../page':{default:()=>React.createElement('div',null,'FORMULARIO NORMAL')},
  './SolicitarReto':{default:({inicial,autoSolicitar})=>React.createElement('div',{'data-auto':String(autoSolicitar===true)},inicial)}
 }
 for(const [estado,expect] of [['sin_sesion','FORMULARIO NORMAL'],['deshabilitado','deshabilitado']]){
  const page=load('src/app/registro/reto-diciembre/page.tsx',{...common,'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado})}})
  assert.match(renderToStaticMarkup(await page.default()),new RegExp(expect))
  assert.doesNotMatch(renderToStaticMarkup(await page.default()),/data-auto="true"/)
 }
 const auto=load('src/app/registro/reto-diciembre/page.tsx',{...common,'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado:'sin_solicitud'})}})
 assert.match(renderToStaticMarkup(await auto.default()),/data-auto="true"/)
 for(const [estado,destino] of [['encuesta','/bienvenida?despues=reto-diciembre'],['pendiente','/reto-diciembre'],['aprobada','/reto-diciembre']]){
  const page=load('src/app/registro/reto-diciembre/page.tsx',{...common,'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado})}})
  await assert.rejects(page.default(),err=>err.message==='redirect:'+destino)
 }
 const state={estado:'pendiente'},tables=[]
 const query={select(){return this},eq(){return this},order(){return this},limit(){return this},then(resolve){return resolve({data:[{id,titulo:'Clase de muestra',descripcion:'',orden:0,activo:true}],count:1})},maybeSingle:async()=>({data:{id,rol:'alumna',estado:'activa',tipo_usuario:'gratuito'}})}
 const classroom=load('src/app/reto-diciembre/page.tsx',{'@/lib/reto-avatar':load('src/lib/reto-avatar.ts'),'@/lib/reto-modulos-server':{leerModulosReto:async()=>{throw Error('legacy no module reads')}},'@/lib/reto-mensaje-diario-server':{leerMensajeDiarioReto:async()=>undefined},'@/lib/reto-envios-demo-server':{esCuentaDemoEnviosFlor:()=>false},'@/lib/reto-envios-demo-alex-server':{esCuentaDemoEnviosAlex:()=>false},'@/lib/reto-envio-cliente-link-server':{envioClienteLinkHabilitado:()=>false},'@/lib/reto-whatsapp-group-server':{leerGrupoWhatsAppReto:()=>null},'@/lib/reto-support-server':{soporteRetoHabilitado:()=>false},'@/lib/reto-experience':{retoExperienciaNuevaPara:()=>true},'./LegacyRetoClassroom':{default:()=>null},
  'next/navigation':common['next/navigation'],'@/lib/farmasi-registration':flow,
  '@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({...state,usuariaId:id}),retoAprendizajeHabilitado:()=>false},
  '@/lib/supabase/server':{createClient:async()=>({from:table=>{tables.push(table);return query}})},
  '@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{tables.push(table);return query}})},
  '@/lib/class-management':{esUuid:v=>v===id},
  '@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false,encuestaRetoPara:()=>false},
  '@/lib/reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>false,leerMiAfiliacionReto:async()=>({estado:'verificada'})},
  '@/lib/reto-learning-server':{leerProgresoReto:async()=>({estado:'deshabilitado',completadas:[]})},
  '@/lib/reto-business-server':{leerMiNegocioReto:async()=>({estado:'deshabilitado',negocio:{facturacionUSD:null,comisionUSD:null,puntos:null}}),leerRankingNegocioReto:async()=>({estado:'deshabilitado',filas:[]})},
  '@/lib/reto-business':{negocioRetoDesconocido:()=>({facturacionUSD:null,comisionUSD:null,puntos:null})},
  '@/lib/catalogo-personal-server':{leerMiMuestra:async()=>({elegible:false,muestra:null})},
  '@/lib/catalogo-personal':{aliasCatalogoPersonal:()=>false},
  '@/lib/community-server':{autorizarComunidad:async()=>({error:{status:403}})},
  '@/components/pedidos/MisPedidos':{default:'Pedidos'}, '@/components/reto/RetoVentasCliente':{default:()=>null},
  '@/components/reto/RetoRanking':{default:()=>null},'@/components/reto/RetoPremios':{default:()=>null},
  './RetoVideo':{default:()=>null},
  '@/lib/agenda-access-server':{leerAgendaParaPerfil:async()=>({habilitada:false,hitos:[]})},
  '@/components/AgendaSegmento':{default:()=>null},
  '@/lib/reto-diciembre-segment':{esPerfilBaseReto:p=>p?.tipo_usuario==='gratuito'},
  '@/lib/affiliate-access-server':{leerAccesoAfiliadas:async()=>({habilitada:false,error:false})},
  '../registro/reto-diciembre/SolicitarReto':common['./SolicitarReto'],
  './RetoPendingDashboard':{default:()=>React.createElement('div',null,'dashboard pendiente')},
  './RetoClassroom':{default:({clases})=>React.createElement('div',null,clases[0].titulo)}
 })
 assert.match(renderToStaticMarkup(await classroom.default()),/pendiente/)
 assert.deepEqual(tables,[])
 state.estado='sin_solicitud';assert.match(renderToStaticMarkup(await classroom.default()),/data-auto="false"/)
 state.estado='aprobada'
 assert.match(renderToStaticMarkup(await classroom.default()),/Clase de muestra/)
 assert.deepEqual(tables,['perfiles','reto_diciembre_clases'])
})
test('Flor drafts a class then explicitly publishes, without touching the general library',async()=>{
 const changes=[],tables=[],domain=entrada().module
 const key='reto-diciembre/'+id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4'
 let activo=false
 const query={select(){return this},eq(){return this},insert(v){changes.push(v);return this},single:async()=>({data:{id}}),
   update(v){changes.push(v);activo=v.activo;return this},maybeSingle:async()=>({data:{id,video_key:key,activo}})}
 const route=load('src/app/api/admin/reto-diciembre/route.ts',{
  'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':domain,'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false,encuestaRetoPara:()=>false},
  '@/lib/class-management':{esUuid:v=>v===id},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:'flor'}})},
  '@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{tables.push(table);return query}})}
 })
 const send=body=>route.POST(new Request('https://example.invalid/api/admin/reto-diciembre',{method:'POST',body:JSON.stringify(body)}))
 assert.deepEqual(await(await send({action:'crear',titulo:'Clase de muestra',descripcion:'Ejemplo',orden:0})).json(),{id})
 assert.deepEqual(changes[0],{titulo:'Clase de muestra',descripcion:'Ejemplo',orden:0,activo:false})
 assert.deepEqual(await(await send({action:'publicar',id})).json(),{activo:true})
 assert.deepEqual(changes[1],{activo:true})
 assert.deepEqual(await(await send({action:'retirar',id})).json(),{activo:false})
 assert.ok(tables.every(t=>t==='reto_diciembre_clases'))
})

function solicitudUi(props,responses=[{estado:'pendiente'}]){
 const React=require('react'),renderToStaticMarkup=require('react-dom/server').renderToStaticMarkup
 const slots=[],effects=[],calls=[],redirects=[];let cursor=0
 const mockReact={
  useState(value){const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next}]},
  useRef(value){const i=cursor++;if(!(i in slots))slots[i]={current:value};return slots[i]},
  useCallback(fn){const i=cursor++;if(!(i in slots))slots[i]=fn;return slots[i]},
  useEffect(fn){cursor++;effects.push(fn)}
 }
 const mod={exports:{}}
 const code=ts.transpileModule(read('src/app/registro/reto-diciembre/SolicitarReto.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 const mocks={react:mockReact,'next/link':{default:props=>React.createElement('a',props)},'next/image':{default:({src,alt})=>React.createElement('img',{src,alt})},'@/lib/farmasi-registration':flow}
 const fakeFetch=async(url,opts)=>{calls.push({url,method:opts.method,credentials:opts.credentials});const response=responses.shift()||{estado:'pendiente'};return{ok:!response.error,json:async()=>response}}
 new Function('require','module','exports','fetch','window',code)(name=>mocks[name]??require(name),mod,mod.exports,fakeFetch,{location:{replace:to=>redirects.push(to),reload(){}}})
 function render(){cursor=0;effects.length=0;return mod.exports.default(props)}
 const settle=()=>new Promise(resolve=>setImmediate(resolve))
 function button(tree,label){if(!tree||typeof tree!=='object')return null;if(tree.type==='button'&&tree.props.children===label)return tree;for(const child of React.Children.toArray(tree.props?.children)){const found=button(child,label);if(found)return found}return null}
 return {calls,redirects,effects,render,settle,html:tree=>renderToStaticMarkup(tree),button}
}
test('explicit authenticated intake submits automatically once, including duplicate effect; no second mandatory click',async()=>{
 const fixture=solicitudUi({inicial:'sin_solicitud',autoSolicitar:true})
 const first=fixture.render();assert.match(fixture.html(first),/Confirmando tu inscripción/)
 assert.doesNotMatch(fixture.html(first),/Solicitar acceso|Volver a comprobar mi inscripción/)
 fixture.effects[0]();fixture.effects[0]();await fixture.settle()
 assert.deepEqual(fixture.calls,[{url:'/api/reto-diciembre/solicitud',method:'POST',credentials:'same-origin'}])
 const pending=fixture.render();fixture.effects[0]();await fixture.settle()
 assert.equal(fixture.calls.length,1);assert.deepEqual(fixture.redirects,['/reto-diciembre']);assert.doesNotMatch(fixture.html(pending),/href="\/inicio"/)
})
test('classroom status never auto-enrolls, pending/revoked/survey/confirmation never write',async()=>{
 const aula=solicitudUi({inicial:'sin_solicitud'});const tree=aula.render();aula.effects[0]();await aula.settle()
 assert.equal(aula.calls.length,0);assert.match(aula.html(tree),/href="\/registro\/reto-diciembre"/);assert.match(aula.html(tree),/Inscribirme al Reto Diciembre/)
 for(const estado of ['pendiente','revocada','encuesta','sin_confirmar','admin','inactiva','error','deshabilitado']){
  const f=solicitudUi({inicial:estado,autoSolicitar:true});f.render();f.effects[0]();await f.settle();assert.equal(f.calls.length,0,estado)
 }
})
test('temporary automatic enrollment error retains explicit idempotent retry and displays real state only',async()=>{
 const f=solicitudUi({inicial:'sin_solicitud',autoSolicitar:true},[{error:'No pudimos comprobar tu solicitud.'},{estado:'pendiente'}])
 f.render();f.effects[0]();await f.settle()
 const failed=f.render(),html=f.html(failed);assert.match(html,/role="alert"/);assert.match(html,/Volver a comprobar mi inscripción/);assert.doesNotMatch(html,/Tu solicitud está pendiente/)
 const retry=f.button(failed,'Volver a comprobar mi inscripción');assert.ok(retry);await retry.props.onClick();await f.settle()
 assert.equal(f.calls.length,2);assert.deepEqual(f.redirects,['/reto-diciembre'])
})

test('approved Reto classroom welcomes the cohort and retains the normal survey and registration routing',()=>{
 const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx'),page=read('src/app/reto-diciembre/page.tsx')
 assert.match(classroom,/¡Bienvenida al[\s\S]*?Reto Diciembre!/)
 assert.doesNotMatch(classroom,/RankingGeneralAlumna/)
 assert.match(page,/<RetoRanking/)
 assert.match(page,/usuariaId&&encuestaRetoPara\(usuariaId\)\?'\/reto-diciembre\/encuesta':'\/bienvenida'/)
 assert.match(page,/estado==='sin_sesion'\)redirect\(DESTINO_INGRESO_RETO_DICIEMBRE\)/)
})

test('pending membership renders read-only dashboard preview with no module links or media',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
 const mod=load('src/app/reto-diciembre/RetoPendingDashboard.tsx',{
  'next/link':{default:({children,...props})=>React.createElement('a',props,children)},
  '@/components/NavigationIcon':{default:()=>React.createElement('svg')},
  '@/lib/modules':load('src/lib/modules.ts')
 })
 const html=renderToStaticMarkup(React.createElement(mod.default))
 assert.match(html,/¡Bienvenida al Reto Diciembre!/);assert.match(html,/Solicitud recibida · Pendiente/)
 for(const label of ['Clases del Reto','Calendario','Materiales','Estrategia','Afiliadas','Ranking','Socias Digitales Academy'])assert.match(html,new RegExp(label))
 const targets=[...html.matchAll(/<a[^>]*href="([^"]+)"/g)].map(x=>x[1]);assert.deepEqual(targets,['/perfil','/reto-diciembre'])
 assert.equal((html.match(/>Bloqueado</g)||[]).length,0)
 assert.equal((html.match(/Clases del Reto/g)||[]).length,1)
 assert.doesNotMatch(html,/Vista previa del menú/)
 assert.equal((html.match(/Solicitud recibida · Pendiente/g)||[]).length,1)
 assert.doesNotMatch(html,/<video|<iframe|\.mp4|https:\/\//i)
})
