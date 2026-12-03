/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},env={},extra=''){const mod={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file)+extra,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports,{env});return mod.exports}
const profile=load('src/lib/perfil-preguntas.ts'),pure=load('src/lib/reto-encuesta.ts',{'./perfil-preguntas':profile}),accounts=load('src/lib/test-accounts.ts')
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1),vid=id(2),date='2026-12-02T20:00:00Z',edition=pure.EDICION_ENCUESTA_RETO
const definition=pure.PLANTILLA_ENCUESTA_RETO
const version={id:vid,edicion:edition,version:1,revision:1,estado:'publicada',activa:true,definicion:definition}
const flags={RETO_DICIEMBRE_ENABLED:'true',RETO_ENCUESTA_ENABLED:'true',RETO_ENCUESTA_SCHEMA_READY:'true',NEXT_PUBLIC_SUPABASE_URL:'https://fixture.invalid'}
const rawResponse=(patch={})=>({usuaria_id:owner,edicion:edition,version_id:vid,version:1,revision:1,respuestas:{nombre:'María Prueba'},respondidas:['nombre'],omitidas:[],completado_at:null,actualizado_at:date,...patch})
function fixture(options={}){
 const calls=[];let stored=options.actual??null,versions=options.versions??[structuredClone(version)]
 const user=options.user===undefined?{id:owner,email_confirmed_at:date,is_anonymous:false}:options.user
 function query(table){const filters={};let atRange=false
  const q={select(fields,opts){calls.push(['select',table,fields,opts]);return q},eq(key,value){filters[key]=value;return q},not(key,op,value){calls.push(['exclude',table,key,op,value]);return q},order(){return q},limit(){return q},range(){atRange=true;return Promise.resolve({data:options.rows??[],error:options.adminReadError?{}:null})},
   maybeSingle:async()=>{
    if(table==='perfiles')return{data:{id:user?.id??owner,rol:options.admin?'admin':'alumna',estado:options.inactive?'pausada':'activa',nombre:'Nombre Del Registro',pais:'VALOR GENERAL ANTERIOR'},error:null}
    if(table==='reto_diciembre_membresias')return{data:options.memberMissing?null:{usuaria_id:options.foreignMember?id(99):user.id,estado:options.revoked?'revocada':'pendiente'},error:options.memberError?{}:null}
    if(table==='reto_encuesta_respuestas')return{data:options.responseError?null:stored,error:options.responseError?{}:null}
    if(table==='reto_encuesta_versiones')return{data:versions.find(v=>(!filters.id||v.id===filters.id)&&(!filters.estado||v.estado===filters.estado)&&(!filters.activa||v.activa)),error:null}
    throw Error('Unexpected table '+table)
   },then(resolve){assert.equal(atRange,false);if(table==='reto_encuesta_versiones')return resolve({data:versions,error:null});throw Error('Unexpected list '+table)}};return q
 }
 const db={auth:{getUser:async()=>{calls.push(['auth']);return{data:{user},error:null}}},from:query}
 const admin={rpc:async(name,p)=>{calls.push(['rpc',name,p]);if(options.conflict)return{data:'conflicto',error:null};if(options.rpcError)return{data:null,error:{}};if(name==='guardar_encuesta_reto'){stored=rawResponse({usuaria_id:user.id,version_id:p.p_version_id,revision:options.wrongRevision?99:(stored?.revision??0)+1,respuestas:p.p_respuestas,respondidas:p.p_respondidas,omitidas:p.p_omitidas,completado_at:p.p_completa?date:null});return{data:'guardado',error:null}}if(name==='crear_version_encuesta_reto'){const v={...version,id:id(3),version:2,estado:'borrador',activa:false,definicion:p.p_definicion};versions=[v,...versions];return{data:v.id,error:null}}if(name==='editar_version_encuesta_reto'){versions=versions.map(v=>v.id===p.p_id?{...v,revision:v.revision+1,definicion:p.p_definicion??v.definicion,estado:p.p_publicar?'publicada':v.estado,activa:p.p_publicar}:v);return{data:'guardado',error:null}}throw Error(name)}}
 const access=load('src/lib/reto-encuesta-access.ts',{'./reto-encuesta':pure,'./reto-experience':{retoExperienciaNuevaPara:()=>options.pilot!==false}},options.enabled===false?{}:flags)
 const server=load('src/lib/reto-encuesta-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>admin,isAdminSupabaseConfigured:()=>true},'./reto-encuesta-access':access,'./reto-encuesta':pure,'./test-accounts':accounts},options.enabled===false?{}:flags)
 return{...server,calls,db,access,getStored:()=>stored}
}
test('v1 keeps every approved question, choices and optional status; no extra demographic guesses',()=>{
 assert.deepEqual(definition.preguntas.map(p=>[p.id,p.pregunta,p.opcional]),profile.PASOS_PERFIL.map(p=>[p.campo,p.pregunta,p.opcional===true]))
 assert.deepEqual(definition.preguntas.find(p=>p.id==='ocupacion').opciones,profile.OCUPACIONES)
 assert.deepEqual(definition.preguntas.find(p=>p.id==='ingresos_actuales').opciones,profile.INGRESOS)
 assert.equal(pure.definicionEncuestaReto(definition).preguntas.length,10)
 assert.equal(pure.preguntasVisiblesReto(definition,{ocupacion:'Estudiante'}).some(p=>p.id==='titulo_profesional'),false)
 assert.equal(pure.preguntasVisiblesReto(definition,{ocupacion:'Profesional'}).some(p=>p.id==='titulo_profesional'),true)
})
test('definitions are bounded, IDs unique, dependencies prior and custom fields versioned',()=>{
 for(const preguntas of [[],[definition.preguntas[0],definition.preguntas[0]],[{...definition.preguntas[0],mostrarSi:{preguntaId:'futura',igual:true}}],[{...definition.preguntas[0],id:'../unsafe'}],[{...definition.preguntas[3],opciones:['Una']}],[{...definition.preguntas[0],owner_id:owner}]])assert.equal(pure.definicionEncuestaReto({...definition,preguntas}),null)
 assert.ok(pure.definicionEncuestaReto({...definition,preguntas:[...definition.preguntas,{id:'proxima_pregunta',pregunta:'Una pregunta futura',tipo:'texto',opcional:false}]}))
 assert.equal(pure.versionEncuestaReto({...version,activa:true,estado:'borrador'}),null)
})
test('required replies cannot be skipped; optional null requires an explicit choice',()=>{
 const ctx={userId:owner,supabaseUrl:flags.NEXT_PUBLIC_SUPABASE_URL},name=definition.preguntas[0],birth=definition.preguntas[2]
 assert.equal(pure.normalizarRespuestaReto(name,'  mARÍA pRUEBA ',false,ctx),'María Prueba')
 assert.throws(()=>pure.normalizarRespuestaReto(name,null,true,ctx))
 assert.throws(()=>pure.normalizarRespuestaReto(birth,null,false,ctx))
 assert.equal(pure.normalizarRespuestaReto(birth,null,true,ctx),null)
 assert.throws(()=>pure.normalizarRespuestaReto(definition.preguntas[9],'https://evil.invalid/photo.jpg',false,ctx))
 assert.throws(()=>pure.normalizarRespuestaReto(definition.preguntas[9],flags.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1/object/public/avatars/'+id(99)+'/reto-fixture.jpg',false,ctx))
})
test('fresh own survey does not import general answers or mark the general welcome complete',async()=>{
 const s=fixture(),r=await s.leerMiEncuestaReto();assert.equal(r.status,200);assert.equal(r.respuesta,null);assert.equal(r.nombreInicial,'Nombre Del Registro')
 assert.ok(s.calls.every(c=>c[1]!=='bienvenida_perfiles'))
 const saved=await s.guardarMiEncuestaReto({versionId:vid,expected:null,preguntaId:'nombre',valor:'ANA ejemplo',omitir:false})
 assert.equal(saved.status,200);assert.equal(saved.completa,false);assert.equal(saved.siguiente,'whatsapp')
 const rpc=s.calls.find(c=>c[0]==='rpc');assert.equal(rpc[1],'guardar_encuesta_reto');assert.equal(rpc[2].p_actor,owner);assert.deepEqual(rpc[2].p_respuestas,{nombre:'Ana Ejemplo'})
 assert.ok(s.calls.every(c=>c[1]!=='bienvenida_perfiles'));assert.equal(s.getStored().completado_at,null)
})
test('session, sequence, revision and version checks deny writes before the RPC',async()=>{
 const input={versionId:vid,expected:null,preguntaId:'nombre',valor:'Ana Ejemplo',omitir:false}
 for(const options of [{user:null},{user:{id:owner,is_anonymous:true,email_confirmed_at:date}},{user:{id:owner}},{inactive:true},{admin:true},{enabled:false},{pilot:false}]){const s=fixture(options);assert.notEqual((await s.guardarMiEncuestaReto(input)).status,200);assert.ok(!s.calls.some(c=>c[0]==='rpc'))}
 for(const patch of [{preguntaId:'pais'},{versionId:id(99)},{expected:2},{owner_id:id(99)},{omitir:true}]){const s=fixture();assert.notEqual((await s.guardarMiEncuestaReto({...input,...patch})).status,200);assert.ok(!s.calls.some(c=>c[0]==='rpc'))}
})
test('optional explicit omission is saved and a class completion is not fabricated from partial data',async()=>{
 const s=fixture({actual:rawResponse({revision:2,respuestas:{nombre:'Ana Ejemplo',whatsapp:'+549111111111'},respondidas:['nombre','whatsapp']})})
 const r=await s.guardarMiEncuestaReto({versionId:vid,expected:2,preguntaId:'fecha_nacimiento',valor:null,omitir:true})
 assert.equal(r.status,200);assert.equal(r.siguiente,'ocupacion');assert.equal(r.completa,false);assert.deepEqual(r.respuesta.omitidas,['fecha_nacimiento'])
})
test('a complete response must cover every visible required answer and every explicit omission',async()=>{
 const respuestas={nombre:'Ana Ejemplo',whatsapp:'+549111111111',fecha_nacimiento:null,ocupacion:'Estudiante',es_mama:null,ingresos_actuales:null,pais:'Argentina',provincia:'Córdoba'}
 const s=fixture({actual:rawResponse({respuestas,respondidas:Object.keys(respuestas),omitidas:['fecha_nacimiento','es_mama','ingresos_actuales']})})
 const r=await s.guardarMiEncuestaReto({versionId:vid,expected:1,preguntaId:'avatar_url',valor:null,omitir:true})
 assert.equal(r.status,200);assert.equal(r.completa,true);assert.equal(r.siguiente,null);assert.equal(r.respuesta.completadoAt,date);assert.equal(r.inscripcionConfirmada,true);assert.ok(s.calls.some(c=>c[1]==='reto_diciembre_membresias'))
 for(const flag of ['memberMissing','foreignMember','revoked','memberError']){const f=fixture({[flag]:true,actual:rawResponse({respuestas,respondidas:Object.keys(respuestas),omitidas:['fecha_nacimiento','es_mama','ingresos_actuales']})}),saved=await f.guardarMiEncuestaReto({versionId:vid,expected:1,preguntaId:'avatar_url',valor:null,omitir:true});assert.equal(saved.status,200);assert.equal(saved.inscripcionConfirmada,false,flag)}
 assert.ok(!s.calls.some(c=>c[1]==='bienvenida_perfiles'))
})
test('ambiguous writes, lost revision and malformed stored state never become success',async()=>{
 for(const options of [{conflict:true},{rpcError:true},{wrongRevision:true},{actual:rawResponse({edicion:'farmasi'})},{responseError:true}]){
  const s=fixture(options);assert.notEqual((await s.guardarMiEncuestaReto({versionId:vid,expected:null,preguntaId:'nombre',valor:'Ana Ejemplo',omitir:false})).status,200)
 }
 assert.equal(pure.respuestaEncuestaReto(rawResponse(),id(99)),null)
 assert.equal(pure.respuestaEncuestaReto(rawResponse({omitidas:['not_answered']}),owner),null)
})
test('started surveys keep their published version even after a new version becomes active',async()=>{
 const s=fixture({actual:rawResponse(),versions:[{...version,activa:false},{...version,id:id(3),version:2,activa:true}]})
 assert.equal((await s.leerMiEncuestaReto()).version.id,vid)
 const fresh=fixture({versions:[{...version,activa:false},{...version,id:id(3),version:2,activa:true}]});assert.equal((await fresh.leerMiEncuestaReto()).version.id,id(3))
})
test('completion gate is own-edition, bounded and closed on errors; gate off performs no reads',async()=>{
 for(const [options,expected]of [[{},'pendiente'],[{actual:rawResponse({completado_at:date})},'completa'],[{actual:rawResponse({usuaria_id:id(99),completado_at:date})},'error'],[{responseError:true},'error'],[{enabled:false},'deshabilitada']]){const s=fixture(options);assert.equal(await s.access.leerCompletitudEncuestaReto(s.db,owner),expected);if(options.enabled===false)assert.equal(s.calls.length,0)}
})
test('Reto entry uses the own survey only after rollout, preserves revocation and chooses the new request RPC',async()=>{
 for(const ownComplete of [false,true]){
  const calls=[]
  const db={auth:{getUser:async()=>({data:{user:{id:owner,email_confirmed_at:date}},error:null})},from(table){calls.push(table);const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:table==='perfiles'?{rol:'alumna',estado:'activa'}:table==='reto_diciembre_membresias'?{estado:'aprobada'}:table==='reto_encuesta_respuestas'?ownComplete?{...rawResponse(),completado_at:date}:null:table==='bienvenida_perfiles'?{completado_at:date}:null,error:null})};return q}}
  const access=load('src/lib/reto-encuesta-access.ts',{'./reto-encuesta':pure,'./reto-experience':{retoExperienciaNuevaPara:()=>true}},flags)
  const domain=load('src/lib/reto-diciembre-server.ts',{'server-only':{},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name,args)=>{calls.push([name,args]);return{data:'pendiente'}}})},'./reto-encuesta-access':access},flags)
  assert.equal((await domain.estadoRetoDiciembre()).estado,ownComplete?'aprobada':'encuesta');assert.ok(!calls.includes('bienvenida_perfiles'))
  await domain.solicitarReto(owner);assert.deepEqual(calls.at(-1),['solicitar_reto_diciembre_con_encuesta_reto',{p_usuaria_id:owner}])
 }
 const calls=[],db={auth:{getUser:async()=>({data:{user:{id:owner,email_confirmed_at:date}},error:null})},from(table){calls.push(table);const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:table==='perfiles'?{rol:'alumna',estado:'activa'}:{estado:'revocada'},error:null})};return q}}
 const domain=load('src/lib/reto-diciembre-server.ts',{'server-only':{},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/supabase/admin':{},'./reto-encuesta-access':{encuestaRetoPara:()=>true}},flags)
 assert.equal((await domain.estadoRetoDiciembre()).estado,'revocada');assert.ok(!calls.includes('reto_encuesta_respuestas'))
})
test('enabled survey flags do not change nonpilot intake, writes or completion source',async()=>{
 const s=fixture({pilot:false});assert.equal((await s.leerMiEncuestaReto()).status,404);assert.equal(await s.access.leerCompletitudEncuestaReto(s.db,owner),'deshabilitada')
 const calls=[],db={auth:{getUser:async()=>({data:{user:{id:owner,email_confirmed_at:date}},error:null})},from(table){calls.push(table);const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:table==='perfiles'?{rol:'alumna',estado:'activa'}:table==='bienvenida_perfiles'?{completado_at:date}:{estado:'aprobada'},error:null})};return q}}
 const domain=load('src/lib/reto-diciembre-server.ts',{'server-only':{},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name)=>{calls.push(name);return{data:'pendiente'}}})},'./reto-encuesta-access':{encuestaRetoPara:()=>false}},flags)
 assert.equal((await domain.estadoRetoDiciembre()).estado,'aprobada');assert.ok(calls.includes('bienvenida_perfiles'));assert.ok(!calls.includes('reto_encuesta_respuestas'))
 await domain.solicitarReto(owner);assert.equal(calls.at(-1),'solicitar_reto_diciembre')
 const admin=fixture({admin:true,pilot:false});assert.equal((await admin.guardarVersionEncuestaReto({action:'crear',baseId:null})).status,200)
})
test('explicit test accounts retain own reading but are excluded from admin totals and exports',async()=>{
 for(const qa of accounts.CUENTAS_PRUEBA_IDS){
  const own=fixture({user:{id:qa,email_confirmed_at:date},actual:rawResponse({usuaria_id:qa})})
  assert.equal((await own.leerMiEncuestaReto()).status,200)
 }
 // own Auth/profile proof must agree; QA is excluded only from reports.
 assert.doesNotMatch(read('src/lib/reto-encuesta-server.ts').split('export async function leerAdminEncuestaReto')[0],/esCuentaPrueba\(/)
 const s=fixture({admin:true,rows:[...accounts.CUENTAS_PRUEBA_IDS.map(qa=>rawResponse({usuaria_id:qa,perfiles:{nombre:'QA'}})),rawResponse({perfiles:{nombre:'Ana Ejemplo'}})]}),r=await s.leerAdminEncuestaReto()
 assert.equal(r.status,200);assert.equal(r.filas.length,1);assert.equal(r.filas[0].usuariaId,owner);assert.ok(s.calls.some(c=>c[0]==='exclude'&&c[2]==='usuaria_id'))
})
test('admin version publication is separate, CAS protected and never rewrites started response versions',async()=>{
 const draft={...version,id:id(3),version:2,estado:'borrador',activa:false}
 const s=fixture({admin:true,versions:[draft,version]})
 assert.equal((await s.guardarVersionEncuestaReto({action:'guardar',id:draft.id,expected:1,definicion:{...definition,titulo:'Nueva bienvenida del Reto'}})).status,200)
 assert.equal((await s.guardarVersionEncuestaReto({action:'publicar',id:draft.id,expected:1})).status,409)
 const published=await s.guardarVersionEncuestaReto({action:'publicar',id:draft.id,expected:2});assert.equal(published.status,200);assert.equal(published.version.activa,true)
 const noAdmin=fixture();assert.equal((await noAdmin.guardarVersionEncuestaReto({action:'crear',baseId:null})).status,403)
 const already=fixture({admin:true});assert.equal((await already.guardarVersionEncuestaReto({action:'publicar',id:vid,expected:1})).status,409)
})
test('CSV neutralizes formulas and preserves quotations without crossing cohort sources',()=>{
 assert.equal(pure.csvEncuestaReto(['=1+1','+54911','Texto "citado"']),`"'=1+1","'+54911","Texto ""citado"""`)
 const api=read('src/app/api/admin/reto-diciembre/encuesta/route.ts');assert.match(api,/leerAdminEncuestaReto/);assert.doesNotMatch(api,/leerEncuesta\(|bienvenida_perfiles|survey-server/)
})
test('proposed SQL is additive, owner/admin read-only, service-only atomic CAS, no answer backfill',()=>{
 const sql=read('supabase/migrations/20261202215743_reto_encuesta_versionada.sql')
 assert.match(sql,/enable row level security/g);assert.match(sql,/usuaria_id=\(select auth\.uid\(\)\) or \(select public\.es_admin\(\)\)/)
 assert.doesNotMatch(sql,/security definer|grant (?:insert|update|delete).*to authenticated/i)
 assert.match(sql,/actual\.revision<>p_esperado/);assert.match(sql,/A published survey definition is immutable/)
 assert.doesNotMatch(sql,/create or replace function public\.(?:solicitar_reto_diciembre|revisar_reto_diciembre|guardar_muestra_catalogo_personal)\(/)
 assert.doesNotMatch(sql,/insert into public\.reto_encuesta_respuestas[^;]*select[^;]*(?:perfiles|bienvenida_perfiles)/is)
 const seed=JSON.parse(sql.match(/\$def\$(.*?)\$def\$/s)[1]);assert.deepEqual(seed,definition)
})
