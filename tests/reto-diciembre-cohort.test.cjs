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
 const module=load('src/lib/reto-diciembre-server.ts',{
  __env:flag?{RETO_DICIEMBRE_ENABLED:'true'}:{},
  '@/lib/supabase/server':{createClient:async()=>{calls.push('client');return{auth:{getUser:async()=>({data:{user}})},from:table=>({select:()=>({eq:()=>({maybeSingle:async()=>{calls.push(table);return {data:fuente[table],error:table==='reto_diciembre_membresias'&&error}}})})})}}},
  '@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:'pendiente'}}})}
 })
 return{module,calls}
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
  'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':domain,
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
  const route=load('src/app/api/reto-diciembre/[id]/video/route.ts',{
   'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':x.module,'@/lib/class-management':{esUuid:v=>v===id},
   '@/lib/supabase/admin':{createAdminClient:()=>({from:table=>{calls.push(table);return query}})},
   '@/lib/r2-upload':{firmarVideoReto:()=> 'https://example.invalid/video',r2Configurado:()=>true}
  })
  const response=await route.GET(new Request('https://example.invalid'),{params:Promise.resolve({id})})
  if(estado==='aprobada'){assert.deepEqual(await response.json(),{url:'https://example.invalid/video',expiresIn:300});assert.deepEqual(calls,['reto_diciembre_clases'])}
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
  './SolicitarReto':{default:({inicial})=>React.createElement('div',null,inicial)}
 }
 for(const [estado,expect] of [['sin_sesion','FORMULARIO NORMAL'],['pendiente','pendiente'],['deshabilitado','deshabilitado']]){
  const page=load('src/app/registro/reto-diciembre/page.tsx',{...common,'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado})}})
  assert.match(renderToStaticMarkup(await page.default()),new RegExp(expect))
 }
 for(const [estado,destino] of [['encuesta','/bienvenida?despues=reto-diciembre'],['aprobada','/reto-diciembre']]){
  const page=load('src/app/registro/reto-diciembre/page.tsx',{...common,'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado})}})
  await assert.rejects(page.default(),err=>err.message==='redirect:'+destino)
 }
 const state={estado:'pendiente'},tables=[]
 const query={select(){return this},eq(){return this},order(){return this},then(resolve){return resolve({data:[{id,titulo:'Clase de muestra',descripcion:'',orden:0,activo:true}]})},maybeSingle:async()=>({data:{tipo_usuario:'gratuito'}})}
 const classroom=load('src/app/reto-diciembre/page.tsx',{
  'next/navigation':common['next/navigation'],'@/lib/farmasi-registration':flow,
  '@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({...state,usuariaId:id})},
  '@/lib/supabase/server':{createClient:async()=>({from:table=>{tables.push(table);return query}})},
  '../registro/reto-diciembre/SolicitarReto':common['./SolicitarReto'],
  './RetoClassroom':{default:({clases})=>React.createElement('div',null,clases[0].titulo)}
 })
 assert.match(renderToStaticMarkup(await classroom.default()),/pendiente/)
 assert.deepEqual(tables,[])
 state.estado='aprobada'
 assert.match(renderToStaticMarkup(await classroom.default()),/Clase de muestra/)
 assert.deepEqual(tables,['reto_diciembre_clases','perfiles'])
})
test('Flor drafts a class then explicitly publishes, without touching the general library',async()=>{
 const changes=[],tables=[],domain=entrada().module
 const key='reto-diciembre/'+id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4'
 let activo=false
 const query={select(){return this},eq(){return this},insert(v){changes.push(v);return this},single:async()=>({data:{id}}),
   update(v){changes.push(v);activo=v.activo;return this},maybeSingle:async()=>({data:{id,video_key:key,activo}})}
 const route=load('src/app/api/admin/reto-diciembre/route.ts',{
  'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':domain,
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
