/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},env={},extra=''){const mod={exports:{}};new Function('require','module','exports','process','fetch','window','requestAnimationFrame',ts.transpileModule(read(file)+extra,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports,{env:env.vars??{}},env.fetch,env.window,callback=>callback());return mod.exports}
const profile=load('src/lib/perfil-preguntas.ts'),pure=load('src/lib/reto-encuesta.ts',{'./perfil-preguntas':profile}),flow=load('src/lib/farmasi-registration.ts'),segment=load('src/lib/reto-diciembre-segment.ts')
const owner='00000000-0000-4000-8000-000000000001',vid='00000000-0000-4000-8000-000000000002',date='2026-12-02T20:00:00Z',flags={RETO_DICIEMBRE_ENABLED:'true',RETO_ENCUESTA_ENABLED:'true',RETO_ENCUESTA_SCHEMA_READY:'true',NEXT_PUBLIC_SUPABASE_URL:'https://fixture.invalid'}
const version={id:vid,version:1,revision:1,estado:'publicada',activa:true,definicion:pure.PLANTILLA_ENCUESTA_RETO}
function all(node){if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(all)]}
function text(node){if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return'';return React.Children.toArray(node.props?.children).map(text).join('')}
function control(tree,label){const node=all(tree).find(n=>n.type==='button'&&text(n)===label);assert.ok(node,'Control '+label);return node}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
function form(env={},initial=null){
 const cells=[],refs=[];let i=0,j=0
 const hooks={useState(initial){const n=i++;if(!(n in cells))cells[n]=typeof initial==='function'?initial():initial;return[cells[n],v=>{cells[n]=typeof v==='function'?v(cells[n]):v}]},useRef(initial){const n=j++;return refs[n]??={current:initial}}}
 const Component=load('src/app/reto-diciembre/encuesta/EncuestaRetoForm.tsx',{react:hooks,'next/image':{default:()=>null},'@/lib/supabase/client':{createClient:()=>{throw Error('No storage requests in this test')}},'@/lib/reto-encuesta':pure},{vars:flags,...env}).default
 return{render(){i=0;j=0;return Component({version,inicial:initial,userId:owner,nombreInicial:'Nombre Del Registro'})}}
}
const saved=(patch={})=>({usuariaId:owner,versionId:vid,version:1,revision:1,respuestas:{nombre:'Ana Ejemplo'},respondidas:['nombre'],omitidas:[],completadoAt:null,actualizadoAt:date,...patch})
test('Reto form advances immediately, keeps next typed answer and serializes confirmed revisions',async()=>{
 const calls=[];let finish
 const ui=form({fetch:(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return new Promise(resolve=>{finish=body=>resolve({ok:true,json:async()=>body})})},window:{location:{assign(){throw Error('partial does not navigate')}}}})
 let tree=ui.render();all(tree).find(n=>n.type==='input').props.onChange({target:{value:'ANA EJEMPLO'}})
 all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}})
 tree=ui.render();assert.match(text(tree),/¿Cuál es tu WhatsApp\?/);assert.equal(calls.length,1)
 all(tree).find(n=>n.type==='input').props.onChange({target:{value:'+54911111111'}})
 all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.equal(calls.length,1)
 finish({respuesta:saved(),completa:false,siguiente:'whatsapp'});await settle()
 tree=ui.render();assert.equal(all(tree).find(n=>n.type==='input').props.value,'+54911111111')
 all(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.equal(calls.length,2);assert.equal(calls[1].body.expected,1);assert.equal(calls[1].body.preguntaId,'whatsapp')
})
test('uncertain form save keeps the answers, blocks another write and requires read-only reload',async()=>{
 let calls=0,reloads=0
 const ui=form({fetch:async()=>{calls++;return{ok:true,json:async()=>({respuesta:saved({revision:99}),completa:false,siguiente:'whatsapp'})}},window:{location:{reload(){reloads++}}}})
 all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});await settle()
 assert.match(text(ui.render()),/No pudimos confirmar el guardado/);assert.equal(control(ui.render(),'Continuar').props.disabled,true)
 all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.equal(calls,1)
 control(ui.render(),'Actualizar y comprobar').props.onClick();assert.equal(reloads,1)
 assert.equal(all(ui.render()).find(n=>n.type==='input').props.value,'Nombre Del Registro')
})
test('forged completion or wrong owner never redirects the survey into the platform',async()=>{
 for(const response of [{respuesta:saved(),completa:true,siguiente:null},{respuesta:saved({usuariaId:'00000000-0000-4000-8000-000000000099'}),completa:false,siguiente:'whatsapp'}]){
  const assigned=[],ui=form({fetch:async()=>({ok:true,json:async()=>response}),window:{location:{assign:x=>assigned.push(x)}}})
  all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});await settle();assert.deepEqual(assigned,[]);assert.ok(control(ui.render(),'Actualizar y comprobar'))
 }
})
test('the last confirmed survey answer enters the Reto directly, without requesting membership or waiting for Flor',async()=>{
 const previo={nombre:'Ana Ejemplo',whatsapp:'+549111111111',fecha_nacimiento:null,ocupacion:'Estudiante',es_mama:null,ingresos_actuales:null,pais:'Argentina',provincia:'Córdoba'}
 const initial=saved({respuestas:previo,respondidas:Object.keys(previo),omitidas:['fecha_nacimiento','es_mama','ingresos_actuales'],revision:8})
 const respuestas={...previo,avatar_url:null},final=saved({respuestas,respondidas:Object.keys(respuestas),omitidas:[...initial.omitidas,'avatar_url'],revision:9,completadoAt:date})
 for(const [verified,destination]of [[true,'/reto-diciembre'],[false,'/registro/reto-diciembre']]){
  const assigned=[],calls=[],ui=form({fetch:async(path,request)=>{calls.push([path,JSON.parse(request.body)]);return{ok:true,json:async()=>({respuesta:final,completa:true,siguiente:null,inscripcionConfirmada:verified})}},window:{location:{assign:p=>assigned.push(p)}}},initial)
  const tree=ui.render();assert.ok(control(tree,'Usar mi inicial como foto'));control(tree,'Usar mi inicial como foto').props.onClick();await settle()
  assert.deepEqual(assigned,[destination]);assert.deepEqual(calls,[['/api/reto-diciembre/encuesta',{versionId:vid,expected:8,preguntaId:'avatar_url',valor:null,omitir:true}]])
 }
})
test('the required form has mobile-sized controls and no complete-later escape',()=>{
 const tree=form().render(),input=all(tree).find(n=>n.type==='input')
 assert.match(input.props.className,/text-base/);assert.match(control(tree,'Continuar').props.className,/min-h-12/)
 assert.doesNotMatch(text(tree),/Completar después|Omitir encuesta|Prefiero no responder/)
})

async function proxyScenario({pathname='/registro/reto-diciembre',member=null,complete=false,globalComplete=false,profilePatch={},metadata={},enabled=true,pilot=true,dbError=false}={}){
 const calls=[],url=new URL('https://fixture.invalid'+pathname),perfil={rol:'alumna',estado:'activa',tipo_usuario:'gratuito',desafio_socias_habilitada:false,socias_farmaci_habilitada:false,...profilePatch}
 const row=complete?{usuaria_id:owner,edicion:pure.EDICION_ENCUESTA_RETO,version_id:vid,version:1,revision:1,completado_at:date}:null
 const db={auth:{getClaims:async()=>({data:{claims:{sub:owner,user_metadata:metadata}}})},from(table){calls.push(table);const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:table==='perfiles'?perfil:table==='reto_diciembre_membresias'?member?{usuaria_id:owner,estado:member}:null:table==='reto_encuesta_respuestas'?row:table==='bienvenida_perfiles'?globalComplete?{completado_at:date}:null:table==='accesos_afiliadas'?null:null,error:dbError&&table==='reto_encuesta_respuestas'?{}:null})};return q}}
 class NR extends Response{constructor(body,init){super(body,init);this.cookies={getAll:()=>[],set(){}}}static next(){return new NR(null,{status:200})}static redirect(target){const r=new NR(null,{status:307});r.headers.set('location',String(target));return r}}
 const env=enabled?flags:{RETO_DICIEMBRE_ENABLED:'true'},access=load('src/lib/reto-encuesta-access.ts',{'./reto-encuesta':pure,'./reto-experience':{retoExperienciaNuevaPara:id=>pilot&&id===owner}},{vars:env})
 const mod=load('src/proxy.ts',{'@supabase/ssr':{createServerClient:()=>db},'next/server':{NextResponse:NR},'@/lib/access':{obtenerRutaInicio:()=>'/inicio'},'@/lib/perfil-preguntas':profile,'@/lib/farmasi-registration':flow,'@/lib/class-access':{puedeVerClasesPrivadas:()=>true},'@/lib/reto-diciembre-segment':segment,'@/lib/reto-encuesta-access':access},{vars:env})
 const response=await mod.proxy({url:url.href,nextUrl:url,cookies:{getAll:()=>[],set(){}}})
 return{response,calls,destino:response.headers.get('location')}
}
test('new Reto registration routes to its own survey without querying the general survey',async()=>{
 const r=await proxyScenario();assert.equal(r.destino,'https://fixture.invalid/reto-diciembre/encuesta');assert.ok(!r.calls.includes('bienvenida_perfiles'))
 const own=await proxyScenario({pathname:'/reto-diciembre/encuesta'});assert.equal(own.response.status,200);assert.ok(!own.calls.includes('bienvenida_perfiles'))
})
test('real cohort plus complete Reto survey avoids a second general form on shared Reto routes',async()=>{
 const r=await proxyScenario({pathname:'/inicio',member:'aprobada',complete:true});assert.equal(r.response.status,200);assert.ok(!r.calls.includes('bienvenida_perfiles'))
 const pending=await proxyScenario({pathname:'/perfil',member:'pendiente'});assert.equal(pending.destino,'https://fixture.invalid/reto-diciembre/encuesta')
 const error=await proxyScenario({pathname:'/inicio',member:'aprobada',dbError:true});assert.equal(error.response.status,503)
})
test('a revoked cohort reaches its real status without a survey redirect loop',async()=>{
 const status=await proxyScenario({pathname:'/reto-diciembre',member:'revocada'});assert.equal(status.response.status,200)
 for(const pathname of ['/perfil','/reto-diciembre/encuesta','/registro/reto-diciembre']){
  const r=await proxyScenario({pathname,member:'revocada'});assert.equal(r.destino,'https://fixture.invalid/reto-diciembre');assert.ok(!r.calls.includes('bienvenida_perfiles'))
 }
})
test('editable metadata never chooses cohort, and Farmasi/general Socias retain their survey gate',async()=>{
 const noCohort=await proxyScenario({pathname:'/inicio',metadata:{flujo:'reto-diciembre',reto_diciembre:true},complete:true});assert.equal(noCohort.destino,'https://fixture.invalid/bienvenida')
 const farmasi=await proxyScenario({pathname:'/classroom?espacio=farmasi',member:'aprobada',complete:true,profilePatch:{socias_farmaci_habilitada:true}});assert.equal(farmasi.destino,'https://fixture.invalid/bienvenida?despues=farmasi')
 const socia=await proxyScenario({pathname:'/inicio',member:'aprobada',complete:true,profilePatch:{tipo_usuario:'socia'}});assert.equal(socia.destino,'https://fixture.invalid/bienvenida')
 const legacy=await proxyScenario({enabled:false});assert.equal(legacy.destino,'https://fixture.invalid/bienvenida?despues=reto-diciembre')
})
test('with flags enabled, cohorts outside the pilot retain the global welcome and no own-form query',async()=>{
 const pending=await proxyScenario({pilot:false,member:'aprobada',complete:true});assert.equal(pending.destino,'https://fixture.invalid/bienvenida?despues=reto-diciembre');assert.ok(!pending.calls.includes('reto_encuesta_respuestas'))
 const current=await proxyScenario({pathname:'/inicio',pilot:false,member:'aprobada',globalComplete:true});assert.equal(current.response.status,200);assert.ok(current.calls.includes('bienvenida_perfiles'));assert.ok(!current.calls.includes('reto_encuesta_respuestas'))
})
test('survey APIs reject foreign origins and oversized payloads before invoking any writer',async()=>{
 for(const file of ['src/app/api/reto-diciembre/encuesta/route.ts','src/app/api/admin/reto-diciembre/encuesta/route.ts']){
  let calls=0
  const mod=load(file,{'next/server':{NextResponse:Response},'@/lib/reto-encuesta-server':{guardarMiEncuestaReto:async()=>{calls++;return{status:200}},guardarVersionEncuestaReto:async()=>{calls++;return{status:200}}},'@/lib/reto-encuesta':pure})
  const foreign=await mod.POST(new Request('https://fixture.invalid/api',{method:'POST',headers:{origin:'https://foreign.invalid'},body:'{}'}));assert.equal(foreign.status,403)
  const large=await mod.POST(new Request('https://fixture.invalid/api',{method:'POST',headers:{origin:'https://fixture.invalid'},body:'x'.repeat(64001)}));assert.equal(large.status,413);assert.equal(calls,0)
 }
})
