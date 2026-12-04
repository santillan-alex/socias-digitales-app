const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){
 const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env});return m.exports
}
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),session=id(2),itemId=id(3),other=id(4)
const rules=load('src/lib/reto-agenda-personal.ts')
const item={id:itemId,tipo:'tarea',fecha:'2026-12-04',titulo:'Planificar',detalle:'Nota\npropia',hora:'10:00',completada:false,revision:1}
const input={accion:'crear',requestId:itemId,tipo:item.tipo,fecha:item.fecha,titulo:item.titulo,detalle:item.detalle,hora:item.hora}
const url='https://fixture.invalid/api/reto-diciembre/agenda',range='?desde=2026-11-29&hasta=2027-01-09'
const get=(suffix=range)=>new Request(url+suffix)
const post=(body=input,opts={})=>new Request(url+(opts.suffix??''),{method:'POST',headers:{origin:opts.origin??new URL(url).origin,'content-type':opts.mime??'application/json'},body:opts.raw??JSON.stringify(body)})
function fixture(opts={}){
 const calls=[];let authCount=0
 const u={id:actor,is_anonymous:false,email:'fixture@example.invalid',email_confirmed_at:'2026-12-01',...opts.u}
 const c={auth:{getUser:async()=>({error:opts.authError??null,data:{user:opts.noUser?null:opts.changed&&++authCount>1?{...u,id:other}:u}}),getClaims:async()=>({error:opts.claimError??null,data:{claims:{sub:opts.claimSub??actor,session_id:opts.sessionId??session}}})},from(table){assert.equal(table,'perfiles');const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:{id:actor,rol:opts.admin?'admin':'alumna',estado:opts.inactive?'inactiva':'activa'},error:opts.profileError??null})};return q}}
 const db={rpc:async(name,args)=>{
  calls.push({name,args})
  return {error:opts.rpcError??null,data:name==='leer_reto_agenda_personal'?(opts.list??{status:'ok',items:[item]}):(opts.saved??{status:'ok',item})}
 }}
 const server=load('src/lib/reto-agenda-personal-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>c},'./supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>!opts.noConfig},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>({estado:opts.affiliation??'verificada'})},'./test-accounts':{esCuentaPrueba:()=>!!opts.test},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>!!opts.pilot},'./reto-catalogo':{idReto:x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)},'./reto-experience':{retoExperienciaNuevaPara:()=>!opts.noRollout},'./reto-agenda-personal':rules},{RETO_DICIEMBRE_ENABLED:opts.disabled?'false':'true',SOCIAS_RETO_AGENDA_PERSONAL_ENABLED:opts.kill?'false':undefined})
 class ImagenDemasiadoGrande extends Error{}
 const route=load('src/app/api/reto-diciembre/agenda/route.ts',{'@/lib/reto-agenda-personal-server':server,'@/lib/reto-agenda-personal':rules,'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{ImagenDemasiadoGrande,leerImagenAcotada:async(req,max)=>{const bytes=new Uint8Array(await req.arrayBuffer());if(bytes.length>max)throw new ImagenDemasiadoGrande();return bytes}}})
 return {route,server,calls}
}
test('exact valid dates, calendar month/week across boundaries, typed input and no owner field',()=>{
 assert.deepEqual(rules.rangoAgendaPersonal(new URL(url+range)),{desde:'2026-11-29',hasta:'2027-01-09'})
 for(const suffix of ['', '?desde=2026-12-01&hasta=2027-01-12','?desde=2026-11-31&hasta=2026-12-04','?desde=2026-12-01&hasta=2026-11-30','?desde=2026-12-01&hasta=2026-12-30&owner='+other,'?desde=2026-12-01&desde=2026-12-02&hasta=2026-12-03'])assert.equal(rules.rangoAgendaPersonal(new URL(url+suffix)),null)
 assert.deepEqual(rules.validarAgendaPersonal(input),input)
 const edit={accion:'editar',id:itemId,revision:1,fecha:'2026-12-31',titulo:'Cambio',detalle:null,hora:null};assert.deepEqual(rules.validarAgendaPersonal(edit),edit)
 for(const invalid of [{...input,ownerId:actor},{...input,fecha:'2027-01-01'},{...input,fecha:'2026-12-00'},{...input,titulo:' '},{...input,titulo:'x'.repeat(121)},{...input,titulo:'a\nb'},{...input,detalle:'x'.repeat(1001)},{...input,detalle:'a\u202Eb'},{...input,hora:'9:00'},{...input,hora:'24:00'},{...input,tipo:'otro'},{...edit,revision:0},{...edit,revision:1.25},{...edit,tipo:'nota'},{...edit,revision:999999999},{accion:'completar',id:itemId,revision:1,completada:'true'},{accion:'eliminar',id:itemId,revision:'1'}])assert.equal(rules.validarAgendaPersonal(invalid),null)
 assert.deepEqual(rules.validarAgendaPersonal({accion:'completar',id:itemId,revision:1,completada:true}),{accion:'completar',id:itemId,revision:1,completada:true})
})
test('private exact current session; list only validated own DTO, no finance or public agenda calls',async()=>{
 const f=fixture(),r=await f.route.GET(get())
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{estado:'lista',items:[item]});assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(r.headers.get('Vary'),'Cookie')
 assert.deepEqual(f.calls,[{name:'leer_reto_agenda_personal',args:{p_actor:actor,p_session:session,p_test:false,p_desde:'2026-11-29',p_hasta:'2027-01-09'}}])
 for(const opts of [{disabled:true},{kill:true},{noUser:true},{authError:{}},{u:{email_confirmed_at:null}},{u:{is_anonymous:true}},{admin:true},{inactive:true},{noRollout:true},{profileError:{}},{test:true},{affiliation:'pendiente'},{claimSub:other},{sessionId:'notuuid'},{noConfig:true}]){
  const d=fixture(opts);assert.notEqual((await d.route.GET(get())).status,200);assert.equal(d.calls.length,0)
 }
 const d=fixture({changed:true});assert.equal((await d.route.GET(get())).status,403)
 const pilot=fixture({test:true,pilot:true});assert.equal((await pilot.route.GET(get())).status,200);assert.equal(pilot.calls[0].args.p_test,true)
})
test('post exact same-origin bounded JSON, request ID and CAS, validates result; no guessed success on stale',async()=>{
 const f=fixture(),r=await f.route.POST(post())
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{estado:'lista',item})
 assert.deepEqual(f.calls,[{name:'guardar_reto_agenda_personal',args:{p_actor:actor,p_session:session,p_test:false,p_input:input}}])
 for(const [opts,status] of [[{origin:'https://other.invalid'},403],[{suffix:'?owner='+other},403],[{mime:'text/plain'},415],[{raw:'{'},400],[{raw:'x'.repeat(8200)},413]]){
  const x=fixture();assert.equal((await x.route.POST(post(input,opts))).status,status);assert.equal(x.calls.length,0)
 }
 for(const [state,status] of [['denied',403],['invalid',400],['stale',409],['limit',429],['unknown',503]]){
  const x=fixture({saved:{status:state}});assert.equal((await x.route.POST(post())).status,status)
 }
 const del={accion:'eliminar',id:itemId,revision:1},deleted=fixture({saved:{status:'ok',id:itemId}});const d=await deleted.route.POST(post(del));assert.equal(d.status,200);assert.deepEqual(await d.json(),{estado:'lista',id:itemId})
 const complete={accion:'completar',id:itemId,revision:1,completada:true}
 const done=fixture({saved:{status:'ok',item:{...item,completada:true,revision:2}}});assert.equal((await done.route.POST(post(complete))).status,200)
 for(const wrong of [{status:'ok',item:{...item,id:other}},{status:'ok',item:{...item,revision:2}},{status:'ok',item:{...item,titulo:'Different'}},{status:'ok',item:{...item,owner_id:actor}},{status:'ok',item:{...item,completada:true}}])assert.equal((await fixture({saved:wrong}).route.POST(post())).status,503)
 const bad=fixture({changed:true});assert.equal((await bad.route.POST(post())).status,403)
})
test('list fails closed on extra fields, duplicate ID, out-of-range, invalid task state, unknown or RPC failure',async()=>{
 for(const list of [{status:'ok',items:[item,item]},{status:'ok',items:[{...item,owner_id:actor}]},{status:'ok',items:[{...item,tipo:'evento',completada:true}]},{status:'ok',items:[{...item,fecha:'2027-01-01'}]},{status:'ok',items:[item],total:1},{status:'unknown'}])assert.equal((await fixture({list}).route.GET(get())).status,503)
 assert.equal((await fixture({rpcError:{message:'private information'}}).route.GET(get())).status,503)
 const rangeRead=await fixture().route.GET(get('?desde=2026-12-05&hasta=2026-12-12'));assert.equal(rangeRead.status,503)
})
