/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},env={}){const mod={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports,{env});return mod.exports}
const uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',stamp='2026-01-01T00:00:00Z',key='reto-diciembre/'+id+'/33333333-3333-4333-8333-333333333333.mp4'
const esUuid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
function learning(options={}){
 const calls=[],state={status:'pendiente',valid:true,pilot:true,tipo:'bienvenida',...options},clase={id,activo:state.active!==false,tipo:state.tipo,video_key:key};let authReads=0
 const auth=async()=>({estado:++authReads>1&&state.revoke?'revocada':state.status,usuariaId:uid})
 const db={from(table){calls.push(table);const q={select(){return q},eq(){return q},in(){return q},limit:async()=>table==='reto_diciembre_clases'?{data:[clase],count:1,error:null}:{data:[{usuaria_id:uid,clase_id:id,completada_at:stamp}],count:1,error:null},maybeSingle:async()=>({data:clase,error:null})};return q},rpc:async(name,args)=>{calls.push([name,args]);return{data:{clase_id:id,completada_at:stamp},error:null}}}
 const gate={leerMiAfiliacionReto:async()=>({estado:state.affiliation??'sin_conectar'}),soyInscriptaRetoDiciembreValida:async()=>state.valid}
 const domain={estadoRetoDiciembre:auth,retoAprendizajeHabilitado:()=>state.learning!==false,claveVideoReto:(value,k)=>value===id&&k===key}
 // Load the real new gate and sequence checker, not a permissive mock.
 // Pending welcome and legacy playback must remain unchanged with either flag.
 const sequence=load('src/lib/reto-class-sequence.ts',{}, {SOCIAS_RETO_LESSON_SEQUENCE_ENABLED:state.sequence?'true':'false'})
 const sequenceServer=load('src/lib/reto-class-sequence-server.ts',{'server-only':{},'./class-management':{esUuid},'./reto-class-sequence':sequence})
 const base={'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/admin':{createAdminClient:()=>db},'./reto-diciembre-server':domain,'./reto-affiliate-gate-server':gate,'./class-management':{esUuid},'./reto-experience':{retoExperienciaNuevaPara:()=>state.pilot},'./reto-class-sequence':sequence,'./reto-class-sequence-server':sequenceServer}
 const server=load('src/lib/reto-learning-server.ts',base)
 const video=load('src/app/api/reto-diciembre/[id]/video/route.ts',{'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':domain,'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/class-management':{esUuid},'@/lib/r2-upload':{firmarVideoReto:()=>{calls.push('signed');return'https://fixture.invalid/private'},r2Configurado:()=>true},'@/lib/reto-affiliate-gate-server':gate,'@/lib/reto-experience':{retoExperienciaNuevaPara:()=>state.pilot},'@/lib/reto-class-sequence':sequence,'@/lib/reto-class-sequence-server':sequenceServer})
 return{calls,state,server,video}
}
test('pending valid pilot can watch and complete only the explicitly published welcome',async()=>{
 for(const sequence of [false,true]){
  const video=learning({sequence});assert.equal((await video.video.GET(new Request('https://fixture.invalid'),{params:Promise.resolve({id})})).status,200);assert.ok(video.calls.includes('signed'))
  const progress=learning({sequence});assert.equal((await progress.server.registrarProgresoReto(id)).status,200);assert.equal(progress.calls.find(Array.isArray)[0],'registrar_progreso_reto_diciembre_inscripta')
  const reader=learning({sequence});assert.deepEqual(await reader.server.leerProgresoReto([id]),{estado:'lista',completadas:[id]})
 }
})
test('pending normal lessons, nonpilot, missing own survey, revoked and unpublished welcome stay closed',async()=>{
 for(const config of [{tipo:'clase'},{pilot:false},{valid:false},{status:'revocada'},{status:'admin'},{active:false},{learning:false}]){
  const v=learning({...config,sequence:true}),response=await v.video.GET(new Request('https://fixture.invalid'),{params:Promise.resolve({id})});assert.notEqual(response.status,200,JSON.stringify(config));assert.ok(!v.calls.includes('signed'))
  const p=learning({...config,sequence:true});assert.notEqual((await p.server.registrarProgresoReto(id)).status,200);assert.ok(!p.calls.some(Array.isArray))
 }
})
test('pending progress reader never returns normal lesson completion and revocation prevents signatures/writes',async()=>{
 assert.equal((await learning({tipo:'clase',sequence:true}).server.leerProgresoReto([id])).estado,'sin_acceso')
 const v=learning({revoke:true,sequence:true});assert.equal((await v.video.GET(new Request('https://fixture.invalid'),{params:Promise.resolve({id})})).status,403);assert.ok(!v.calls.includes('signed'))
 const p=learning({revoke:true,sequence:true});assert.equal((await p.server.registrarProgresoReto(id)).status,403);assert.ok(!p.calls.some(Array.isArray))
})
test('legacy approved welcome playback and normal class affiliation gate remain unchanged',async()=>{
 const legacy=learning({status:'aprobada',pilot:false,tipo:'clase',sequence:true});assert.equal((await legacy.video.GET(new Request('https://fixture.invalid'),{params:Promise.resolve({id})})).status,200)
 const normal=learning({status:'aprobada',tipo:'clase',affiliation:'sin_conectar',sequence:true});assert.equal((await normal.video.GET(new Request('https://fixture.invalid'),{params:Promise.resolve({id})})).status,403)
})
const rules=load('src/lib/reto-catalogo.ts'),personal=load('src/lib/catalogo-personal.ts',{'./reto-catalogo':rules,'./test-accounts':load('src/lib/test-accounts.ts')})
function catalog(options={}){
 const calls=[],state={member:'pendiente',valid:true,scope:true,...options};const initial=slug=>({owner_id:uid,slug,consentimiento_publico:false,revision:1,muestra_publica:false,revision_muestra:1,version_consentimiento_muestra:null});let row=options.alias?initial(typeof options.alias==='string'?options.alias:'tienda-bridge'):null
 const db={auth:{getUser:async()=>({data:{user:{id:uid,email:'fixture@example.invalid',email_confirmed_at:state.confirmed===false?null:stamp}},error:null}),admin:{getUserById:async()=>({data:{user:{id:uid,email:'fixture@example.invalid',email_confirmed_at:stamp}},error:null})}},from(table){calls.push(table);const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:table==='perfiles'?{id:uid,rol:'alumna',estado:state.active===false?'pausada':'activa',tipo_usuario:'gratuito'}:table==='accesos_afiliadas'?null:table==='reto_diciembre_membresias'?{usuaria_id:uid,estado:state.member}:table==='catalogo_personal_aliases'?row:null,error:null})};return q},rpc:async(name,args)=>{calls.push([name,args]);if(name.startsWith('guardar_alias_')){if(state.reserveError)return{data:null,error:{}};if(state.collisions>0){state.collisions--;return{data:'no_disponible',error:null}}if(state.raceAlias){row=initial(state.raceAlias);return{data:'conflicto',error:null}}row=initial(args.p_alias)}else if(name.startsWith('guardar_muestra_')){if(state.muestraError)return{data:null,error:{}};if(args.p_revision!==row.revision_muestra)return{data:'conflicto',error:null};row={...row,muestra_publica:args.p_publica,revision_muestra:row.revision_muestra+1,version_consentimiento_muestra:3}}else throw Error(name);return{data:'guardado',error:null}}}
 const env={RETO_DICIEMBRE_ENABLED:'true',RETO_ENCUESTA_ENABLED:'true',RETO_ENCUESTA_SCHEMA_READY:'true',SOCIAS_CATALOGO_PERSONAL_HABILITADO:'true',SOCIAS_CATALOGO_PERSONAL_MUESTRA_SCHEMA_READY:'true',SOCIAS_CATALOGO_PERSONAL_MUESTRA_HABILITADO:'true'}
 const server=load('src/lib/catalogo-personal-server.ts',{'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>db},'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>false},'./catalogo-personal':personal,'./catalogo-personal-provider-server':{proveedorCatalogoPersonalDisponible:()=>false},'./reto-catalogo-server':{pilotoRetoHabilitado:()=>true},'./reto-catalogo':rules,'./reto-encuesta-access':{encuestaRetoPara:()=>state.scope,leerCompletitudEncuestaReto:async()=>state.valid?'completa':'pendiente'},'./reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>state.valid&&state.scope&&['pendiente','aprobada'].includes(state.member)}},env)
 return{server,calls,state}
}
const consentir={publica:true,consentVersion:3}
test('own pending preparation assigns private opaque alias and stores actual V3 consent without publishing a commercial catalog',async()=>{
 const c=catalog();assert.equal((await c.server.leerMiCatalogoPersonal()).elegible,true)
 assert.equal((await c.server.guardarMiAliasPersonal({alias:'tienda-bridge',consentimiento:false,esperado:null})).status,403)
 const r=await c.server.prepararMiCatalogoAutomatico(consentir);assert.equal(r.status,200);assert.match(r.muestra.alias,/^socia-[a-p]{24}$/);assert.equal(r.muestra.publica,true)
 assert.equal(c.calls.find(Array.isArray)[0],'guardar_alias_catalogo_personal_reto_inscripta')
 assert.deepEqual(c.calls.find(Array.isArray)[1],{p_actor:uid,p_alias:r.muestra.alias,p_consentimiento:false,p_esperado:null})
 assert.equal((await c.server.leerMiMuestra()).elegible,true)
 assert.equal(c.calls.filter(Array.isArray).at(-1)[0],'guardar_muestra_catalogo_personal_reto_inscripta')
 assert.equal(await c.server.leerMuestraPersonalPublica(r.muestra.alias),null)
 assert.ok(c.calls.every(call=>!Array.isArray(call)||!String(call[0]).includes('aprobar')))
})
test('existing aliases, approved enrollment and concurrent reads stay idempotent with no renaming or extra authorization',async()=>{
 for(const options of [{alias:'alex-santillan'},{member:'aprobada',alias:'alex-santillan'},{raceAlias:'alex-santillan'}]){
  const c=catalog(options),first=await c.server.prepararMiCatalogoAutomatico(consentir);assert.equal(first.status,200);assert.equal(first.muestra.alias,'alex-santillan');assert.equal(first.muestra.revision,2)
  const writes=c.calls.filter(Array.isArray).length;assert.deepEqual(await c.server.prepararMiCatalogoAutomatico(consentir),first);assert.equal(c.calls.filter(Array.isArray).length,writes)
  assert.equal((await c.server.leerMiCatalogoPersonal()).alias.alias,'alex-santillan');assert.equal((await c.server.guardarMiMuestra({publica:false,revision:2,consentVersion:3})).status,200)
  const afterWithdrawal=c.calls.filter(Array.isArray).length;assert.equal((await c.server.prepararMiCatalogoAutomatico(consentir)).status,409);assert.equal(c.calls.filter(Array.isArray).length,afterWithdrawal)
 }
})
test('automatic reservation retries only explicit slug collisions, not failures or absent consent',async()=>{
 const c=catalog({collisions:1});assert.equal((await c.server.prepararMiCatalogoAutomatico(consentir)).status,200);const writes=c.calls.filter(Array.isArray);assert.equal(writes.length,3);assert.notEqual(writes[0][1].p_alias,writes[1][1].p_alias)
 const error=catalog({reserveError:true});assert.notEqual((await error.server.prepararMiCatalogoAutomatico(consentir)).status,200);assert.equal(error.calls.filter(Array.isArray).length,1)
 const many=catalog({collisions:100});assert.equal((await many.server.prepararMiCatalogoAutomatico(consentir)).status,409);assert.equal(many.calls.filter(Array.isArray).length,4)
 for(const input of [null,{...consentir,alias:'chosen'},{...consentir,publica:false},{...consentir,consentVersion:2},{...consentir,owner_id:uid}]){const invalid=catalog();assert.equal((await invalid.server.prepararMiCatalogoAutomatico(input)).status,400);assert.equal(invalid.calls.length,0)}
})
test('an ambiguous consent write leaves the real alias reserved and recovers via the existing consent flow',async()=>{
 const c=catalog({muestraError:true});assert.notEqual((await c.server.prepararMiCatalogoAutomatico(consentir)).status,200);const {alias}=await c.server.leerMiCatalogoPersonal();assert.match(alias.alias,/^socia-[a-p]{24}$/);assert.equal((await c.server.leerMiMuestra()).muestra.publica,false)
 c.state.muestraError=false;const r=await c.server.guardarMiMuestra({publica:true,revision:1,consentVersion:3});assert.equal(r.status,200);assert.equal(r.muestra.alias,alias.alias);assert.equal(c.calls.filter(call=>Array.isArray(call)&&call[0].startsWith('guardar_alias_')).length,1)
})
test('pending preparation remains unavailable outside pilot, without survey or when revoked',async()=>{
 for(const opts of [{scope:false},{valid:false},{member:'revocada'},{active:false},{confirmed:false}]){
  const c=catalog(opts);assert.notEqual((await c.server.leerMiCatalogoPersonal()).elegible,true)
  assert.equal((await c.server.guardarMiAliasPersonal({alias:'tienda-bridge',consentimiento:false,esperado:null})).status,403);assert.ok(!c.calls.some(Array.isArray))
  assert.equal((await c.server.prepararMiCatalogoAutomatico(consentir)).status,403);assert.ok(!c.calls.some(Array.isArray))
 }
})
test('pending bridge migration is additive, consented/CAS service-only and never approves a cohort or financial result',()=>{
 const sql=read('supabase/migrations/20261202225541_reto_inscripta_welcome_and_catalog_consent.sql')
 assert.match(sql,/p_consentimiento is distinct from false/);assert.match(sql,/p_consent_version is distinct from 3/);assert.match(sql,/revision_muestra=p_revision/);assert.match(sql,/completado_at is not null/)
 assert.match(sql,/membership='pendiente' and \(p_tipo<>'bienvenida'/)
 assert.doesNotMatch(sql,/create or replace|security definer|update public\.(?:reto_diciembre_membresias|perfiles)|insert into.*(?:ranking|venta|comision)|grant[^;]+to (?:anon|authenticated)/i)
})
