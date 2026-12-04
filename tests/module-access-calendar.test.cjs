/* eslint-disable @typescript-eslint/no-require-imports */
// Ordinary isolated synthetic module and calendar scenarios; no real accounts.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n==='server-only'?{}:Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const logic=load('src/lib/module-access-settings.ts'),dto=load('src/lib/admin-module-access.ts'),agendaLogic=load('src/lib/agenda-management.ts');
const base={rol:'alumna',estado:'activa',tipo_usuario:'gratuito'},uid='00000000-0000-4000-8000-000000000001',user={id:uid,email_confirmed_at:'2026-12-01T00:00:00Z'};
const eventos=[...['socia','desafio','farmasi','reto_diciembre','gratuito','afiliadas'].map((a,i)=>({id:String(i),titulo:a,fecha:'2026-12-02T20:00:00-03:00',enlace:'https://meet.example.invalid/'+a,accion:'Entrar',publicado:true,audiencias:[a]})),{id:'draft',titulo:'Borrador',publicado:false,audiencias:['gratuito','reto_diciembre']}];
const full={version:2,calendario:{academy:true,desafio:true,farmasi:true,reto_diciembre:true,gratuito:true,afiliadas:true}};
function fixture({config=full,enabled=true,v2=true,reto='aprobada',survey=true,afiliada=false,error=false,flagReto=true,farmasiSolicitud=null,farmasiError=false,flagAfiliadas=false}={}){const calls=[];const db={from(table){calls.push(table);return {select:()=>({eq:(column,id)=>{assert.equal(column,'usuaria_id');assert.equal(id,uid);return {maybeSingle:async()=>({error:error||(table==='solicitudes_socias_farmasi'&&farmasiError)?{}:null,data:table==='reto_diciembre_membresias'?(reto?{usuaria_id:uid,estado:reto}:null):table==='bienvenida_perfiles'?{completado_at:survey?'2026-12-01':null}:table==='accesos_afiliadas'?{usuaria_id:uid,habilitada:afiliada}:table==='solicitudes_socias_farmasi'?farmasiSolicitud:null})}}})}}};const access=load('src/lib/agenda-access-server.ts',{'./agenda-store':{agendaV2Enabled:()=>v2,leerAgendaVisible:async()=>{calls.push('R2');return {hitos:eventos}}},'./agenda-management':agendaLogic,'./module-access-settings':logic,'./module-access-settings-server':{modulosAccesoHabilitado:()=>enabled,agendaAfiliadasHabilitada:()=>flagAfiliadas,leerConfiguracionModulos:async()=>{calls.push('matrix');return config}}});return {calls,async read(perfil=base,u=user,soloGratis=false,soloReto=false){const before=process.env.RETO_DICIEMBRE_ENABLED;process.env.RETO_DICIEMBRE_ENABLED=flagReto?'true':'false';try{return await access.leerAgendaParaPerfil(db,u,perfil,soloGratis,soloReto)}finally{if(before===undefined)delete process.env.RETO_DICIEMBRE_ENABLED;else process.env.RETO_DICIEMBRE_ENABLED=before}}}}
test('effective matrix only has genuinely controlled calendar cells; unknown individual grants remain null',()=>{const d={version:0,calendario:logic.CALENDARIO_POR_DEFECTO};for(const [flag,v2,reto] of [[false,false,false],[true,false,true],[true,true,false],[true,true,true]]){const m=logic.matrizModulos(d,flag,v2,reto);assert.equal(dto.isModuleAccessMatrix(m),true);const cal=m.modules.find(x=>x.id==='calendar');assert.equal(cal.audiences.reto_diciembre,false);assert.equal(cal.audiences.gratuito,false);assert.ok(!cal.editableAudiences.includes('afiliadas'));assert.equal(m.modules.some(x=>x.id!=='calendar'&&x.editableAudiences.length),false)}assert.equal(logic.validarCambioModulo({version:0,moduleId:'calendar',audience:'reto_diciembre',enabled:true}).audience,'reto_diciembre');assert.equal(logic.validarCambioModulo({version:0,moduleId:'results',audience:'gratuito',enabled:true}),null)});
test('approved Reto and ordinary free show only explicit respective event audience, no legacy or draft',async()=>{assert.deepEqual((await fixture().read()).hitos.map(h=>h.titulo),['reto_diciembre']);assert.deepEqual((await fixture({reto:null}).read()).hitos.map(h=>h.titulo),['gratuito']);assert.deepEqual((await fixture({reto:'revocada'}).read()).hitos,[]);assert.deepEqual((await fixture({reto:'pendiente'}).read()).hitos,[]);assert.deepEqual((await fixture({survey:false}).read()).hitos,[]);assert.deepEqual((await fixture({reto:null,afiliada:true}).read()).hitos,[]);assert.deepEqual((await fixture().read(base,{...user,email_confirmed_at:null})).hitos,[])});
test('default new audiences deny and existing old audience filters are independent',async()=>{const defaults={version:0,calendario:logic.CALENDARIO_POR_DEFECTO};assert.deepEqual((await fixture({config:defaults}).read()).hitos,[]);assert.deepEqual((await fixture({config:defaults,reto:null}).read()).hitos,[]);assert.deepEqual((await fixture({config:defaults}).read({...base,tipo_usuario:'socia'})).hitos.map(h=>h.titulo),['socia']);assert.deepEqual((await fixture().read({...base,tipo_usuario:'socia'})).hitos.map(h=>h.titulo),['socia','reto_diciembre']);assert.deepEqual((await fixture({v2:false}).read({...base,socias_farmaci_habilitada:true})).hitos,[])});
test('disabling Academy hides own links before R2 access and remains enforced after edit flag off',async()=>{const config={version:4,calendario:{...logic.CALENDARIO_POR_DEFECTO,academy:false}};for(const enabled of [true,false]){const f=fixture({config,enabled,flagReto:false});assert.deepEqual(await f.read({...base,tipo_usuario:'socia'}),{habilitada:false,hitos:[]});assert.ok(!f.calls.includes('R2'))}const mixed=fixture({config});assert.deepEqual((await mixed.read({...base,tipo_usuario:'socia',desafio_socias_habilitada:true})).hitos.map(h=>h.titulo),['desafio'])});
test('provider membership read errors surface before any R2 read',async()=>{const f=fixture({error:true});await assert.rejects(f.read(),/No pudimos comprobar/);assert.ok(!f.calls.includes('R2'))});
test('admin API uses revision CAS and authoritative readback; uneditable module rejected',async()=>{let current=null,rpcs=0;const next={NextResponse:{json:(body,o={})=>({body,status:o.status??200,headers:o.headers})}},db={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:current,error:null})})})}),rpc:async(_name,args)=>{rpcs++;current={version:args.p_version+1,calendar_academy:true,calendar_desafio:true,calendar_farmasi:true,calendar_reto_diciembre:args.p_habilitado,calendar_gratuito:false};return {data:'saved',error:null}}};const savedEnv=[process.env.SOCIAS_MODULE_ACCESS_ENABLED,process.env.RETO_DICIEMBRE_ENABLED];process.env.SOCIAS_MODULE_ACCESS_ENABLED='true';process.env.RETO_DICIEMBRE_ENABLED='true';try{const server=load('src/lib/module-access-settings-server.ts',{'./supabase/admin':{createAdminClient:()=>db},'./module-access-settings':logic,'./agenda-store':{agendaV2Enabled:()=>true}});const route=load('src/app/api/admin/modulos-accesos/route.ts',{'next/server':next,'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:uid}})},'@/lib/module-access-settings':logic,'@/lib/module-access-settings-server':server});const req=(body)=>new Request('https://example.invalid/api/admin/modulos-accesos',{method:'PUT',headers:{origin:'https://example.invalid'},body:JSON.stringify(body)});const initial=await route.GET();assert.equal(initial.body.version,0);const response=await route.PUT(req({version:0,moduleId:'calendar',audience:'reto_diciembre',enabled:true}));assert.equal(response.status,200);assert.equal(response.body.version,1);assert.equal(response.body.modules.find(x=>x.id==='calendar').audiences.reto_diciembre,true);assert.equal((await route.PUT(req({version:0,moduleId:'calendar',audience:'reto_diciembre',enabled:false}))).status,409);assert.equal((await route.PUT(req({version:1,moduleId:'results',audience:'gratuito',enabled:true}))).status,400);assert.equal(rpcs,1)}finally{for(const [key,v] of [['SOCIAS_MODULE_ACCESS_ENABLED',savedEnv[0]],['RETO_DICIEMBRE_ENABLED',savedEnv[1]]])if(v===undefined)delete process.env[key];else process.env[key]=v}});

test('pending or unverified Farmasi cannot inherit Gratis events; independently approved cohorts remain intact',async()=>{
  const pending=fixture({reto:null,farmasiSolicitud:{usuaria_id:uid}});
  assert.deepEqual(await pending.read(),{habilitada:false,hitos:[]});assert.ok(!pending.calls.includes('R2'));
  for(const options of [{farmasiError:true},{farmasiSolicitud:{usuaria_id:'ajena'}}]){
    const f=fixture({reto:null,...options});await assert.rejects(f.read(),/No pudimos comprobar/);assert.ok(!f.calls.includes('R2'));
  }
  const approved=fixture({reto:null,farmasiSolicitud:{usuaria_id:uid}});
  assert.deepEqual((await approved.read({...base,socias_farmaci_habilitada:true})).hitos.map(h=>h.titulo),['farmasi']);
  for(const perfil of [{...base,tipo_usuario:'socia'},{...base,desafio_socias_habilitada:true}]){
    const f=fixture({reto:null,farmasiError:true});assert.equal((await f.read(perfil)).habilitada,true);assert.ok(!f.calls.includes('solicitudes_socias_farmasi'));
  }
});
test('Gratis-only navigation projection never wraps an approved Reto and requires both existing flags',async()=>{
  assert.deepEqual(await fixture().read(base,user,true),{habilitada:false,hitos:[]});
  assert.deepEqual((await fixture({reto:null}).read(base,user,true)).hitos.map(h=>h.titulo),['gratuito']);
  for(const opts of [{enabled:false},{v2:false}]){
    const f=fixture({reto:null,...opts});assert.deepEqual(await f.read(base,user,true),{habilitada:false,hitos:[]});assert.deepEqual(f.calls,[]);
  }
});

test('Afiliadas calendar requires own explicit account grant, event tag, switch and flags; no overlap with Gratis',async()=>{
 const f=fixture({reto:null,afiliada:true,flagAfiliadas:true});
 assert.deepEqual((await f.read()).hitos.map(h=>h.titulo),['afiliadas']);
 assert.deepEqual((await fixture({reto:null,afiliada:true,flagAfiliadas:false}).read()).hitos,[]);
 assert.deepEqual((await fixture({reto:null,afiliada:true,flagAfiliadas:true,enabled:false}).read()).hitos,[]);
 assert.deepEqual((await fixture({reto:null,afiliada:true,flagAfiliadas:true,v2:false}).read()).hitos,[]);
 assert.deepEqual((await fixture({reto:null,afiliada:true,flagAfiliadas:true,config:{...full,calendario:{...full.calendario,afiliadas:false}}}).read()).hitos,[]);
 assert.deepEqual((await fixture({reto:null,flagAfiliadas:true}).read()).hitos.map(h=>h.titulo),['gratuito']);
 assert.deepEqual((await fixture({reto:'pendiente',afiliada:true,flagAfiliadas:true}).read()).hitos.map(h=>h.titulo),['afiliadas']);
 assert.deepEqual((await fixture({afiliada:true,flagAfiliadas:true}).read({...base,tipo_usuario:'socia',desafio_socias_habilitada:true,socias_farmaci_habilitada:true})).hitos.map(h=>h.titulo),['socia','desafio','farmasi','reto_diciembre','afiliadas']);
 const cal=logic.matrizModulos(full,true,true,true,true).modules.find(x=>x.id==='calendar');
 assert.equal(cal.audiences.afiliadas,true);assert.ok(cal.editableAudiences.includes('afiliadas'));assert.equal(dto.isModuleAccessMatrix(logic.matrizModulos(full,true,true,true,true)),true);
});

test('ranking matrix reflects independent general flag, active approved contexts only, never editable',()=>{
 const expected={academy:true,desafio:true,reto_diciembre:true,farmasi:true,gratuito:false,afiliadas:true};
 for(const enabled of [false,true])for(const v2 of [false,true])for(const reto of [false,true])for(const afiliadas of [false,true])for(const ranking of [false,true]){
  const m=logic.matrizModulos(full,enabled,v2,reto,afiliadas,ranking),row=m.modules.find(x=>x.id==='ranking');
  assert.equal(dto.isModuleAccessMatrix(m),true);
  assert.equal(row.estado,ranking?'solo_lectura':'pendiente');
  assert.deepEqual(row.audiences,ranking?expected:Object.fromEntries(Object.keys(expected).map(k=>[k,false])));
  assert.deepEqual(row.editableAudiences,[]);
  assert.match(row.label,/activos y aprobados/);
 }
 for(const audience of Object.keys(expected))assert.equal(logic.validarCambioModulo({version:2,moduleId:'ranking',audience,enabled:true}),null);
});
test('snapshot, calendar no-op and CAS readback share ranking flag independently of USD and calendar settings',async()=>{
 const keys=['SOCIAS_MODULE_ACCESS_ENABLED','RETO_DICIEMBRE_ENABLED','SOCIAS_AGENDA_AFILIADAS_ENABLED','SOCIAS_RANKING_GENERAL_ENABLED','SOCIAS_RANKING_USD_ENABLED'];
 const prev=keys.map(k=>process.env[k]);let current=null,reads=0,rpcs=0;
 const db={from:(name)=>{assert.equal(name,'module_access_settings');reads++;return {select:()=>({eq:()=>({maybeSingle:async()=>({data:current,error:null})})})}},rpc:async(name,args)=>{assert.equal(name,'guardar_acceso_modulo_calendario');rpcs++;current={version:args.p_version+1,calendar_academy:args.p_habilitado,calendar_desafio:true,calendar_farmasi:true,calendar_reto_diciembre:false,calendar_gratuito:false};return {data:'saved',error:null}}};
 const row=m=>m.modules.find(x=>x.id==='ranking');
 try{
  process.env.SOCIAS_MODULE_ACCESS_ENABLED='true';process.env.RETO_DICIEMBRE_ENABLED='false';process.env.SOCIAS_AGENDA_AFILIADAS_ENABLED='false';
  const server=load('src/lib/module-access-settings-server.ts',{'./supabase/admin':{createAdminClient:()=>db},'./module-access-settings':logic,'./agenda-store':{agendaV2Enabled:()=>false}});
  for(const ranking of [false,true])for(const usd of [false,true]){
   process.env.SOCIAS_RANKING_GENERAL_ENABLED=String(ranking);process.env.SOCIAS_RANKING_USD_ENABLED=String(usd);
   const initial=await server.snapshotModulos();const version=initial.version,enabled=initial.modules.find(x=>x.id==='calendar').audiences.academy;
   const beforeReads=reads,beforeRpcs=rpcs;
   const noop=await server.guardarCambioModulo(uid,{version,moduleId:'calendar',audience:'academy',enabled});
   assert.deepEqual(row(noop),row(initial));assert.equal(reads,beforeReads+1);assert.equal(rpcs,beforeRpcs);
   const changed=await server.guardarCambioModulo(uid,{version,moduleId:'calendar',audience:'academy',enabled:!enabled});
   assert.deepEqual(row(changed),row(initial));assert.equal(row(changed).estado,ranking?'solo_lectura':'pendiente');assert.equal(row(changed).audiences.gratuito,false);
   assert.equal(reads,beforeReads+3);assert.equal(rpcs,beforeRpcs+1);
   await assert.rejects(server.guardarCambioModulo(uid,{version:changed.version,moduleId:'ranking',audience:'academy',enabled:false}),server.ModuloNoEditable);
   assert.equal(reads,beforeReads+3);assert.equal(rpcs,beforeRpcs+1);
  }
 }finally{for(let i=0;i<keys.length;i++){if(prev[i]===undefined)delete process.env[keys[i]];else process.env[keys[i]]=prev[i]}}
});

test('Reto-only dashboard projection uses the existing explicit membership and survey gates, never other program events',async()=>{
 const perfil={...base,tipo_usuario:'socia',desafio_socias_habilitada:true,socias_farmaci_habilitada:true}
 const f=fixture({afiliada:true,flagAfiliadas:true})
 assert.deepEqual((await f.read(perfil,user,false,true)).hitos.map(h=>h.titulo),['reto_diciembre'])
 assert.ok(!f.calls.includes('accesos_afiliadas'));assert.ok(!f.calls.includes('solicitudes_socias_farmasi'))
 for(const opts of [{reto:null},{reto:'pendiente'},{reto:'revocada'},{survey:false},{enabled:false},{v2:false},{flagReto:false}]){
  const f=fixture(opts)
  assert.deepEqual(await f.read(perfil,user,false,true),{habilitada:false,hitos:[]})
  assert.ok(!f.calls.includes('R2'))
 }
 assert.deepEqual(await fixture().read(base,user,true,true),{habilitada:false,hitos:[]})
})
