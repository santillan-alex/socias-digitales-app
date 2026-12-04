/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',welcomeId='00000000-0000-4000-8000-000000000003',classId='00000000-0000-4000-8000-000000000004'
const uuid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
const moduleId='00000000-0000-4000-8000-000000000005',toolsId='00000000-0000-4000-8000-000000000006'
const moduleFixtures=[{id:moduleId,titulo:'Bootcamp',descripcion:'',orden:1,acceso:'secuencial'},{id:toolsId,titulo:'Herramientas para el negocio',descripcion:'',orden:2,acceso:'libre'}]
const classes=[{id:welcomeId,titulo:'Flor',descripcion:'Presentación',orden:1,activo:true,tipo:'bienvenida',modulo_id:null,video_key:'private-key-never-serialize'},{id:classId,titulo:'Primera clase',descripcion:'Empezamos',orden:2,activo:true,tipo:'clase',modulo_id:moduleId}]
const unknown=()=>({facturacionUSD:null,comisionUSD:null,puntos:null})
const experience=load('src/lib/reto-experience.ts',{'server-only':{}}),rollout={SOCIAS_RETO_REVOLUTION_ENABLED:'true'}
function pageFixture(opts={}){
 let states=0,affiliations=0,serviceReads=0,legacyReads=0,businessReads=0,progressReads=0,groupReads=0,requestedIds
 const state=()=>({estado:opts.state??(opts.revoked&&states>1?'revocada':'aprobada'),usuariaId:owner})
 const wait=async label=>{if(opts.wait)await opts.wait(label)}
 const session={auth:{getUser:async()=>({data:{user:{id:owner}},error:null})},from(table){if(table==='reto_diciembre_clases'){legacyReads++;let columns=[];const q={select(fields){columns=fields.split(',');assert.doesNotMatch(fields,/tipo|video_key/);return q},eq(){return q},order(){return q},then(resolve){return wait('legacy-classes').then(()=>resolve({data:(opts.classes??classes).map(c=>Object.fromEntries(columns.map(k=>[k,c[k]]))),error:opts.classError?{}:null}))}};return q}assert.equal(table,'perfiles');const q={select(){return q},eq(_k,v){assert.equal(v,owner);return q},async maybeSingle(){await wait('profile');return {data:{id:opts.foreignProfile?other:owner,rol:'alumna',tipo_usuario:'gratuito',estado:'activa',socias_farmaci_habilitada:false,avatar_url:opts.avatar},error:null}}};return q}}
 const service={from(table){assert.equal(table,'reto_diciembre_clases');serviceReads++;const q={select(fields){assert.doesNotMatch(fields,/video_key/);return q},eq(){return q},order(){return q},async limit(){await wait('classes');const data=opts.classes??classes;return {data,error:opts.classError?{}:null,count:opts.partial?data.length+1:data.length}}};return q}}
 const deps={'@/lib/reto-avatar':load('src/lib/reto-avatar.ts'),'@/lib/reto-modulos-server':{leerModulosReto:async()=>opts.moduleError?null:moduleFixtures},'@/lib/reto-mensaje-diario-server':{leerMensajeDiarioReto:async nombre=>({fecha:'2026-12-04',saludo:'Buenos días, '+nombre,mensaje:'Otro día más para romperla.',accion:'tareas'})},'@/lib/reto-envios-demo-server':{esCuentaDemoEnviosFlor:()=>false},'@/lib/reto-envios-demo-alex-server':{esCuentaDemoEnviosAlex:()=>false},'@/lib/reto-envio-cliente-link-server':{envioClienteLinkHabilitado:()=>false},'@/lib/reto-whatsapp-group-server':{leerGrupoWhatsAppReto:()=>{groupReads++;return opts.group??null}},'@/lib/reto-support-server':{soporteRetoHabilitado:()=>opts.support===true},'@/lib/reto-experience':{retoExperienciaNuevaPara:id=>experience.retoExperienciaNuevaPara(id,opts.rollout??rollout)},'./LegacyRetoClassroom':{default:'LegacyAula'},'next/navigation':{redirect:url=>{throw Object.assign(Error('redirect'),{url})},unstable_rethrow:()=>{}},'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>{states++;await wait('state-'+states);return state()},retoAprendizajeHabilitado:()=>opts.learning!==false},'@/lib/supabase/server':{createClient:async()=>session},'@/lib/supabase/admin':{createAdminClient:()=>service},'@/lib/class-management':{esUuid:uuid},'@/lib/reto-diciembre-segment':{esPerfilBaseReto:()=>true},'@/lib/affiliate-access-server':{leerAccesoAfiliadas:async()=>{await wait('module');return {habilitada:false,error:false}}},'@/lib/farmasi-registration':{DESTINO_INGRESO_RETO_DICIEMBRE:'/login?reto'},'../registro/reto-diciembre/SolicitarReto':{default:'Solicitud'},'./RetoClassroom':{default:'Aula'},'./RetoPendingDashboard':{default:'Pendiente'},'@/lib/agenda-access-server':{leerAgendaParaPerfil:async()=>{await wait('agenda');return {habilitada:false,hitos:[]}}},'@/components/AgendaSegmento':{default:'Agenda'},'@/lib/reto-encuesta-access':{encuestaRetoPara:id=>opts.newSurvey===true&&experience.retoExperienciaNuevaPara(id,opts.rollout??rollout)},'@/lib/reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>opts.inscripta===true,leerMiAfiliacionReto:async()=>{affiliations++;await wait('affiliation-'+affiliations);return {estado:opts.affiliation??(opts.withdrawn&&affiliations>1?'pendiente':'verificada')}}},'@/lib/reto-learning-server':{leerProgresoReto:async ids=>{progressReads++;requestedIds=ids;await wait('progress');return {estado:opts.progressError?'error':'lista',completadas:opts.progressError?[]:[welcomeId]}}},'@/lib/reto-business-server':{leerMiNegocioReto:async()=>{businessReads++;await wait('business');return {estado:'listo',negocio:{facturacionUSD:100,comisionUSD:null,puntos:100}}},leerRankingNegocioReto:async()=>{await wait('ranking');return {estado:'listo',filas:[{nombre:'Ana',puntos:100,posicion:1,esMiCuenta:true}]}}},'@/lib/reto-business':{negocioRetoDesconocido:unknown},'@/lib/catalogo-personal-server':{leerMiMuestra:async()=>{await wait('sample');return {elegible:true,muestra:{publica:!opts.noConsent,alias:'ana'}}}},'@/lib/catalogo-personal':{aliasCatalogoPersonal:x=>x==='ana'},'@/lib/community-server':{autorizarComunidad:async()=>{await wait('community');return opts.community?{userId:owner,admin:false}:{error:{status:403}}}},'@/components/pedidos/MisPedidos':{default:'Pedidos'}, '@/components/reto/RetoVentasCliente':{default:'Ventas'},'@/components/reto/RetoRanking':{default:'Ranking'},'@/components/reto/RetoPremios':{default:'Premios'},'./RetoVideo':{default:'Video'}}
 const m=load('src/app/reto-diciembre/page.tsx',deps)
 return {m,get groupReads(){return groupReads},get serviceReads(){return serviceReads},get businessReads(){return businessReads},get progressReads(){return progressReads},get requestedIds(){return requestedIds},get affiliations(){return affiliations},get legacyReads(){return legacyReads}}
}
test('entry keeps the new own Reto survey separate from legacy and does not read private classes before approval',async()=>{
 process.env.SOCIAS_MODULE_ACCESS_ENABLED='false'
 for(const [opts,url]of [[{state:'sin_sesion'},'/login?reto'],[{state:'encuesta',newSurvey:true},'/reto-diciembre/encuesta'],[{state:'encuesta',newSurvey:false},'/bienvenida'],[{state:'encuesta',newSurvey:true,rollout:{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:other}},'/bienvenida']]){const f=pageFixture(opts);await assert.rejects(f.m.default(),e=>e.url===url);assert.equal(f.serviceReads,0)}
 const pending=pageFixture({state:'pendiente'});assert.equal((await pending.m.default()).type,'Pendiente');assert.equal(pending.serviceReads,0)
 const revoked=pageFixture({state:'revocada'});assert.equal((await revoked.m.default()).type,'Solicitud');assert.equal(revoked.serviceReads,0)
})
test('a valid pending pilot sees the welcome and one-link setup, with regular lessons and business closed',async()=>{
 const f=pageFixture({state:'pendiente',inscripta:true,affiliation:'sin_conectar'}),v=await f.m.default(),p=v.props
 assert.equal(v.type,'Aula');assert.equal(p.onboarding.estado,'sin_conectar');assert.equal(p.onboarding.catalogoUrl,undefined)
 assert.equal(p.bienvenida.id,welcomeId);assert.equal(p.videoBienvenida.props.id,welcomeId);assert.equal(p.bienvenida.completada,true)
 assert.equal(p.clases[1].completada,undefined);assert.deepEqual(f.requestedIds,[welcomeId]);assert.equal(f.businessReads,0);assert.deepEqual(p.negocio,unknown());assert.equal(p.ranking,undefined)
 const nonpilot=pageFixture({state:'pendiente',inscripta:true,rollout:{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:other}});assert.equal((await nonpilot.m.default()).type,'Pendiente');assert.equal(nonpilot.serviceReads,0)
})
test('a completely new real-profile UUID in general rollout enters the welcome without being merchant-approved',async()=>{
 const general={VERCEL_ENV:'production',SOCIAS_RETO_REVOLUTION_ENABLED:'true',SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED:'true',SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:other}
 const f=pageFixture({state:'pendiente',newSurvey:true,inscripta:true,affiliation:'sin_conectar',rollout:general,classes:[]})
 const result=await f.m.default();assert.equal(result.type,'Aula');assert.equal(result.props.bienvenida,null);assert.equal(result.props.onboarding.estado,'sin_conectar');assert.equal(result.props.onboarding.catalogoUrl,undefined);assert.equal(result.props.ventas,undefined);assert.equal(result.props.ranking,undefined);assert.equal(f.businessReads,0)
})
test('root composes real typed welcome, consented own catalog, known progress and gross-only business/ranking',async()=>{
 const f=pageFixture({community:true}),v=await f.m.default(),p=v.props
 assert.equal(v.type,'Aula');assert.equal(p.onboarding.estado,'activa');assert.equal(p.onboarding.catalogoUrl,'/catalogo/ana');assert.equal(p.bienvenida.id,welcomeId);assert.equal(p.videoBienvenida.type,'Video');assert.equal(p.videoBienvenida.props.id,welcomeId);assert.equal(p.videoBienvenida.props.completada,true)
 assert.deepEqual(p.modulos,moduleFixtures);assert.equal(p.clases[1].moduloId,moduleId);assert.equal(p.clases[1].moduloAcceso,'secuencial');assert.equal(p.registroProgreso,true);assert.equal(p.clases[0].completada,true);assert.equal(p.clases[1].completada,false);assert.deepEqual(f.requestedIds,[welcomeId,classId]);assert.deepEqual(p.negocio,{facturacionUSD:100,comisionUSD:null,puntos:100});assert.equal(p.comunidad.habilitada,true)
 assert.equal(p.premios.type,'Premios');assert.equal(p.ventas.type,'Ventas');assert.equal(p.ventas.props.mostrarResumen,false);assert.equal(p.ranking.type,'Ranking');assert.doesNotMatch(JSON.stringify(p),/private-key-never-serialize|video_key|RankingGeneral/)
})
test('unknown progress stays unknown and no welcome is inferred from a title or position',async()=>{
 const f=pageFixture({progressError:true,noConsent:true}),p=(await f.m.default()).props
 assert.equal(p.registroProgreso,false);assert.equal(p.clases[0].completada,undefined);assert.equal(p.onboarding.catalogoUrl,undefined)
 const legacy=pageFixture({learning:false,classes:classes.map(c=>({...c,titulo:'Bienvenida',tipo:undefined}))}),l=(await legacy.m.default()).props
 assert.equal(l.bienvenida,null);assert.equal(l.videoBienvenida,undefined);assert.equal(l.registroProgreso,false);assert.equal(legacy.progressReads,0)
 for(const opts of [{partial:true},{classError:true},{classes:[classes[0],classes[0]]},{classes:[{...classes[0],tipo:'guess'}]}]){const p=(await pageFixture(opts).m.default()).props;assert.equal(p.error,true);assert.equal(p.clases,null)}
})
test('lesson sequence is opted-in only alongside the learning feature and remains enabled if progress read fails',async()=>{
 const old=process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED
 try{
  process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED='true'
  assert.equal((await pageFixture().m.default()).props.secuencia,true)
  const unknown=(await pageFixture({progressError:true}).m.default()).props;assert.equal(unknown.secuencia,true);assert.equal(unknown.registroProgreso,false)
  const disabled=(await pageFixture({learning:false,classes:classes.map(c=>({...c,tipo:undefined}))}).m.default()).props;assert.equal(disabled.secuencia,false)
  process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED='false';assert.equal((await pageFixture().m.default()).props.secuencia,false)
 }finally{if(old===undefined)delete process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED;else process.env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED=old}
})
test('pending or withdrawn affiliation never fakes an unlocked classroom, income, or sales intake',async()=>{
 const pending=pageFixture({affiliation:'pendiente'}),p=(await pending.m.default()).props;assert.equal(p.onboarding.estado,'pendiente');assert.deepEqual(p.negocio,unknown());assert.equal(p.ranking,undefined);assert.equal(pending.businessReads,0);assert.equal(p.bienvenida.id,welcomeId)
 const withdrawn=(await pageFixture({withdrawn:true}).m.default()).props;assert.equal(withdrawn.onboarding.estado,'pendiente');assert.deepEqual(withdrawn.negocio,unknown());assert.equal(withdrawn.ranking,undefined)
 assert.equal((await pageFixture({revoked:true}).m.default()).type,'Solicitud')
})
test('rollout is closed by default, validates owner and keeps an exact optional pilot boundary',()=>{
 assert.equal(experience.retoExperienciaNuevaPara(owner,{}),false)
 assert.equal(experience.retoExperienciaNuevaPara(owner,rollout),true)
 assert.equal(experience.retoExperienciaNuevaPara(owner,{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:owner}),true)
 for(const pilot of ['',other,'invalid',' '+owner])assert.equal(experience.retoExperienciaNuevaPara(owner,{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:pilot}),false)
 for(const id of [undefined,null,'invalid'])assert.equal(experience.retoExperienciaNuevaPara(id,rollout),false)
 assert.equal(experience.retoExperienciaNuevaPara(owner,{...rollout,SOCIAS_RETO_REVOLUTION_ENABLED:'false'}),false)
})
test('explicit multi-owner pilot admits both exact owners without opening other accounts or replacing the legacy owner',()=>{
 const third='00000000-0000-4000-8000-000000000005',variable='SOCIAS_RETO_REVOLUTION_PILOT_OWNER_IDS',legacy='SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID'
 const flags={...rollout,[legacy]:owner,[variable]:`${owner},${other}`}
 assert.equal(experience.retoExperienciaNuevaPara(owner,flags),true)
 assert.equal(experience.retoExperienciaNuevaPara(other,flags),true)
 assert.equal(experience.retoExperienciaNuevaPara(third,flags),false)
 assert.equal(experience.retoExperienciaNuevaPara(other,{...flags,[legacy]:undefined}),true)
 for(const malformed of ['',other,`${owner},`,`${owner}, ${other}`,`${owner},${owner}`,`${owner},invalid`,Array.from({length:17},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`).join(',')]){
  assert.equal(experience.retoExperienciaNuevaPara(owner,{...flags,[variable]:malformed}),false)
  assert.equal(experience.retoExperienciaNuevaPara(other,{...flags,[variable]:malformed}),false)
 }
 assert.equal(experience.retoExperienciaNuevaPara(owner,{...flags,[legacy]:'invalid'}),false)
 assert.equal(experience.retoExperienciaNuevaPara(third,{...flags,[legacy]:undefined,[variable]:undefined}),true)
})
test('explicit production Reto general rollout can be reversed without changing QA allowlists or UUID validation',()=>{
 const third='00000000-0000-4000-8000-000000000005'
 const scoped={...rollout,VERCEL_ENV:'production',SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:owner,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_IDS:`${owner},${other}`,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:owner,SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS:`${owner},${other}`}
 const general={...scoped,SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED:'true'}
 for(const fn of [experience.retoExperienciaNuevaPara,experience.whopOAuthPropietarioPermitido]){
  assert.equal(fn(third,scoped),false);assert.equal(fn(third,general),true)
  assert.equal(fn(third,{...general,VERCEL_ENV:'preview'}),false)
  assert.equal(fn(third,{...general,SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED:'false'}),false)
  assert.equal(fn(third,{...general,SOCIAS_RETO_REVOLUTION_ENABLED:'false'}),false)
  assert.equal(fn('not-a-uuid',general),false)
  assert.equal(fn(owner,scoped),true)
 }
 assert.equal(experience.propietarioPermitidoEnPiloto(third,owner,`${owner},${other}`),false)
})
test('real members outside the pilot keep the current classroom without any new affiliate, business or progress reads',async()=>{
 for(const flags of [{},{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:other},{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:''}]){
  const f=pageFixture({rollout:flags,affiliation:'pendiente'}),v=await f.m.default()
  assert.equal(v.type,'LegacyAula');assert.equal(v.props.clases.length,2);assert.equal(v.props.onboarding,undefined);assert.equal(f.legacyReads,1);assert.equal(f.serviceReads,0);assert.equal(f.affiliations,0);assert.equal(f.businessReads,0);assert.equal(f.progressReads,0);assert.doesNotMatch(JSON.stringify(v.props),/video_key|private-key-never-serialize/)
 }
 const pilot=pageFixture({rollout:{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:owner},affiliation:'pendiente'}),v=await pilot.m.default()
 assert.equal(v.type,'Aula');assert.equal(v.props.onboarding.estado,'pendiente');assert.equal(pilot.legacyReads,0);assert.equal(v.props.brochureUrl,'/socias/reto-diciembre')
})
function videoFixture(opts={}){
 let reads=0,states=0,affiliations=0,signs=0,flags=0,experienceReads=0,sequenceReads=0
 const key=`reto-diciembre/${classId}/${welcomeId}.mp4`,row={id:classId,activo:true,video_key:key,tipo:opts.kind??'clase',...opts.row}
 const m=load('src/app/api/reto-diciembre/[id]/video/route.ts',{'@/lib/reto-class-sequence':{secuenciaRetoHabilitada:()=>opts.sequence===true},'@/lib/reto-class-sequence-server':{comprobarSecuenciaClaseReto:async(_db,who,clase)=>{assert.equal(who,owner);assert.equal(clase,classId);sequenceReads++;return opts.sequenceState??'abierta'}}, '@/lib/reto-experience':{retoExperienciaNuevaPara:id=>{experienceReads++;return !(opts.experienceChanged&&experienceReads>1)&&experience.retoExperienciaNuevaPara(id,opts.rollout??rollout)}},'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>{states++;return {estado:opts.state??(opts.revoked&&states>1?'revocada':'aprobada'),usuariaId:opts.ownerChanged&&states>1?other:owner}},retoAprendizajeHabilitado:()=>{flags++;return opts.learning!==false&&!(opts.flagChanged&&flags>1)},claveVideoReto:(id,k)=>id===classId&&k===key},'@/lib/supabase/admin':{createAdminClient:()=>({from(){const q={select(){return q},eq(){return q},async maybeSingle(){reads++;return {data:opts.missing?null:opts.withdrawDuringProvider&&affiliations>1?{...row,activo:false}:opts.changed&&reads>1?{...row,video_key:'changed'}:row,error:opts.dbError?{}:null}}};return q}})},'@/lib/class-management':{esUuid:uuid},'@/lib/r2-upload':{r2Configurado:()=>!opts.noStorage,firmarVideoReto:()=>{signs++;return 'https://signed.invalid/video'}},'@/lib/reto-affiliate-gate-server':{soyInscriptaRetoDiciembreValida:async()=>opts.inscripta===true,leerMiAfiliacionReto:async()=>{affiliations++;return {estado:opts.withdrawn&&affiliations>1?'pendiente':opts.affiliation??'verificada'}}}})
 return {m,get signs(){return signs},get affiliations(){return affiliations},get reads(){return reads},get sequenceReads(){return sequenceReads}}
}
const videoRequest=(query='')=>new Request('https://app.sociasdigitales.com/api/reto-diciembre/'+classId+'/video'+query),context={params:Promise.resolve({id:classId})}
test('video authorization allows only an explicit published welcome before Whop, requires real affiliation for every class',async()=>{
 const welcome=videoFixture({kind:'bienvenida',affiliation:'pendiente'}),r=await welcome.m.GET(videoRequest(),context);assert.equal(r.status,200);assert.equal(welcome.affiliations,0);assert.equal(welcome.signs,1);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff')
 for(const opts of [{kind:'clase',affiliation:'pendiente'},{kind:'bienvenida',learning:false,affiliation:'pendiente'},{state:'pendiente',kind:'bienvenida'},{state:'revocada',kind:'bienvenida'},{row:{activo:false}},{missing:true},{kind:'inferred-by-title'}]){const f=videoFixture(opts);assert.notEqual((await f.m.GET(videoRequest(),context)).status,200);assert.equal(f.signs,0)}
 const active=videoFixture();assert.equal((await active.m.GET(videoRequest(),context)).status,200);assert.equal(active.affiliations,2)
})
test('sequential video access denies a locked or unavailable regular class before signing, while welcome and off flag retain the prior route',async()=>{
 for(const [sequenceState,status] of [['bloqueada',403],['error',503]]){const f=videoFixture({sequence:true,sequenceState});const r=await f.m.GET(videoRequest(),context);assert.equal(r.status,status);assert.equal(f.signs,0);assert.equal(f.sequenceReads,1)}
 const active=videoFixture({sequence:true});assert.equal((await active.m.GET(videoRequest(),context)).status,200);assert.equal(active.sequenceReads,1);assert.equal(active.signs,1)
 const welcome=videoFixture({sequence:true,sequenceState:'bloqueada',kind:'bienvenida',affiliation:'pendiente'});assert.equal((await welcome.m.GET(videoRequest(),context)).status,200);assert.equal(welcome.sequenceReads,0)
 const off=videoFixture({sequence:false,sequenceState:'bloqueada'});assert.equal((await off.m.GET(videoRequest(),context)).status,200);assert.equal(off.sequenceReads,0)
})
test('withdrawn cohort, changed class/key/owner, disabled gate or foreign request parameters never produce a signed URL',async()=>{
 for(const opts of [{revoked:true},{ownerChanged:true},{changed:true},{flagChanged:true},{dbError:true},{noStorage:true},{affiliation:'error'},{withdrawn:true},{withdrawDuringProvider:true}]){const f=videoFixture(opts);assert.notEqual((await f.m.GET(videoRequest(),context)).status,200);assert.equal(f.signs,0)}
 const f=videoFixture({kind:'bienvenida'});assert.equal((await f.m.GET(videoRequest('?verified=true&owner='+other),context)).status,404);assert.equal(f.reads,0);assert.equal(f.signs,0)
 assert.match(read('src/app/reto-diciembre/page.tsx'),/export const dynamic='force-dynamic'/)
})
test('legacy class playback remains independent of Whop while the pilot retains its server-side gate',async()=>{
 for(const flags of [{},{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:other}]){
  const f=videoFixture({rollout:flags,affiliation:'pendiente'});assert.equal((await f.m.GET(videoRequest(),context)).status,200);assert.equal(f.affiliations,0);assert.equal(f.signs,1)
  const denied=videoFixture({rollout:flags,state:'revocada'});assert.equal((await denied.m.GET(videoRequest(),context)).status,403);assert.equal(denied.signs,0)
 }
 const pilot=videoFixture({rollout:{...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:owner},affiliation:'pendiente'});assert.equal((await pilot.m.GET(videoRequest(),context)).status,403);assert.equal(pilot.signs,0)
 const changed=videoFixture({experienceChanged:true});assert.equal((await changed.m.GET(videoRequest(),context)).status,403);assert.equal(changed.signs,0)
})


function independentReads(holds){
 const events=[],pending=new Map(holds.map(name=>{let release;const promise=new Promise(r=>{release=r});return[name,{promise,release}]}))
 return {events,wait:async name=>{events.push(name);await pending.get(name)?.promise},release:name=>pending.get(name)?.release(),releaseAll:()=>{for(const p of pending.values())p.release()}}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
test('verified profile starts independent reads without delaying progress and financial branches or the final identity recheck',async()=>{
 const old=process.env.SOCIAS_MODULE_ACCESS_ENABLED;process.env.SOCIAS_MODULE_ACCESS_ENABLED='true'
 const held=independentReads(['profile','classes','affiliation-1','sample','community','module','agenda','progress','business','ranking'])
 const f=pageFixture({wait:held.wait,withdrawn:true}),response=f.m.default()
 try{
  await tick()
  assert.deepEqual(held.events,['state-1','profile'])
  held.release('profile');await tick()
  for(const event of ['classes','affiliation-1','sample','community','module','agenda'])assert.ok(held.events.includes(event),event)
  assert.equal(f.progressReads,0);assert.equal(f.businessReads,0)
  assert.equal(held.events.includes('state-2'),false)
  held.release('classes');await tick()
  assert.equal(f.progressReads,1);assert.equal(f.businessReads,0)
  assert.deepEqual(f.requestedIds,[welcomeId,classId])
  held.release('affiliation-1');await tick()
  assert.equal(f.businessReads,1);assert.ok(held.events.includes('ranking'))
  assert.equal(held.events.includes('state-2'),false)
  held.release('progress');held.release('business');held.release('ranking');await tick()
  assert.equal(held.events.includes('state-2'),false,'other independent reads remain pending')
  held.releaseAll();const p=(await response).props
  assert.ok(held.events.includes('state-2'));assert.ok(held.events.includes('affiliation-2'))
  assert.equal(p.onboarding.estado,'pendiente');assert.equal(p.ranking,undefined);assert.deepEqual(p.negocio,unknown())
 }finally{held.releaseAll();await response.catch(()=>{});if(old===undefined)delete process.env.SOCIAS_MODULE_ACCESS_ENABLED;else process.env.SOCIAS_MODULE_ACCESS_ENABLED=old}
})
test('legacy classroom class and profile reads overlap and never access the new commercial path',async()=>{
 const held=independentReads(['legacy-classes','profile']),f=pageFixture({wait:held.wait,rollout:{}}),response=f.m.default()
 try{
  await tick();assert.ok(held.events.includes('legacy-classes'));assert.ok(held.events.includes('profile'))
  assert.equal(f.businessReads,0);assert.equal(f.affiliations,0)
  held.releaseAll();assert.equal((await response).type,'LegacyAula')
 }finally{held.releaseAll();await response.catch(()=>{})}
})

test('the optional private help link is controlled by its server feature flag and never changes affiliation access',async()=>{
 const base={state:'pendiente',inscripta:true,affiliation:'sin_conectar'}
 const disabled=await pageFixture(base).m.default(),enabled=await pageFixture({...base,support:true}).m.default()
 assert.equal(disabled.props.ayudaHabilitada,false);assert.equal(enabled.props.ayudaHabilitada,true)
 assert.equal(enabled.props.onboarding.estado,'sin_conectar');assert.equal(enabled.props.onboarding.catalogoUrl,undefined)
 assert.deepEqual(disabled.props.negocio,enabled.props.negocio)
})

test('server supplies WhatsApp invitation only to authenticated enrolled Reto classroom without changing affiliation gates',async()=>{
 const group='https://chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV'
 const pending=pageFixture({state:'pendiente',inscripta:true,affiliation:'sin_conectar',group}),p=await pending.m.default();assert.equal(p.type,'Aula');assert.equal(p.props.grupoWhatsAppUrl,group);assert.equal(p.props.onboarding.estado,'sin_conectar');assert.equal(pending.groupReads,1);assert.equal(pending.businessReads,0)
 const active=pageFixture({group}),a=await active.m.default();assert.equal(a.props.grupoWhatsAppUrl,group);assert.equal(a.props.onboarding.estado,'activa');assert.equal(active.groupReads,1)
 for(const opts of [{state:'sin_sesion'}, {state:'encuesta'}, {state:'pendiente'}, {state:'revocada'}, {revoked:true}, {rollout:{}}]){const f=pageFixture({...opts,group});try{const v=await f.m.default();assert.notEqual(v.type,'Aula');assert.equal(v.props?.grupoWhatsAppUrl,undefined)}catch(e){assert.equal(e.message,'redirect')}assert.equal(f.groupReads,0)}
 const absent=pageFixture();assert.equal((await absent.m.default()).props.grupoWhatsAppUrl,null)
})


test('direct step URL is a presentation preference only, including reload and duplicate or forged query rejection',async()=>{
 for(const paso of ['bienvenida','afiliacion','whatsapp','clases','negocio']){const f=pageFixture({state:'pendiente',inscripta:true,affiliation:'sin_conectar'}),p=(await f.m.default({searchParams:Promise.resolve({paso})})).props;assert.equal(p.pasoInicial,paso);assert.equal(p.onboarding.estado,'sin_conectar');assert.equal(p.ventas,undefined);assert.equal(p.ranking,undefined);assert.equal(f.businessReads,0)}
 for(const paso of [['negocio','clases'],'../../admin','5','NEGOCIO','']){const f=pageFixture({state:'pendiente',inscripta:true,affiliation:'sin_conectar'}),p=(await f.m.default({searchParams:Promise.resolve({paso})})).props;assert.equal(p.pasoInicial,undefined);assert.equal(p.ventas,undefined);assert.equal(f.businessReads,0)}
})

test('the dashboard serializes only its verified active owner raster avatar',async()=>{
 const original=process.env.NEXT_PUBLIC_SUPABASE_URL,base='https://proyecto-avatar.example.test'
 try{
  process.env.NEXT_PUBLIC_SUPABASE_URL=base
  const flags={...rollout,SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID:owner},avatar=base+'/storage/v1/object/public/avatars/'+owner+'/avatar-12345.jpg'
  const visible=await pageFixture({rollout:flags,avatar}).m.default();assert.equal(visible.props.avatar,avatar)
  for(const opts of [{avatar:avatar.replace(owner,other)},{avatar:'https://outside.example.test/foto.jpg'},{avatar,affiliation:'pendiente'},{avatar,withdrawn:true}]){
   const v=await pageFixture({rollout:flags,...opts}).m.default();assert.equal(v.props.avatar,null)
  }
 }finally{if(original===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=original}
})
