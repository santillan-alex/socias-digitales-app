const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),session=id(2),other=id(3),welcome=id(4),lesson=id(5),bootId=id(6),toolsId=id(7)
const rules=load('src/lib/reto-modulos.ts')
const boot={id:bootId,titulo:'Bootcamp',descripcion:'Clases de la mañana.',orden:1,acceso:'secuencial',revision:1,accesoFijo:true},tools={id:toolsId,titulo:'Herramientas para el negocio',descripcion:'Clases y recursos para tu negocio.',orden:2,acceso:'libre',revision:1,accesoFijo:true}
const w={id:welcome,titulo:'Bienvenida',orden:0,tipo:'bienvenida',activo:true,moduloId:null,revision:1},c={id:lesson,titulo:'Envios',orden:0,tipo:'clase',activo:true,moduloId:toolsId,revision:1}
const list={status:'ok',modulos:[boot,tools],clases:[w,c]},assign={accion:'asignar',id:lesson,revision:1,moduloId:toolsId,orden:3}
const url='https://app.example.invalid/api/admin/reto-diciembre/modulos',get=()=>new Request(url),post=(body=assign,o='https://app.example.invalid')=>new Request(url,{method:'POST',headers:{origin:o,'content-type':'application/json'},body:JSON.stringify(body)})
function fixture(opts={}){
 const calls=[];let authCount=0
 const u={id:actor,email:'fixture@example.invalid',email_confirmed_at:'2026-12-01',is_anonymous:false,...opts.user}
 const c={auth:{getUser:async()=>({error:opts.authError??null,data:{user:opts.changed&&++authCount>1?{...u,id:other}:u}}),getClaims:async()=>({error:null,data:{claims:{sub:opts.subject??actor,session_id:opts.session??session}}})},from(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({error:null,data:{id:actor,rol:opts.role??'admin',estado:opts.inactive?'inactiva':'activa'}})};return q}}
 const db={rpc:async(name,args)=>{calls.push({name,args});return{error:opts.rpcError??null,data:name==='leer_reto_modulos_admin'?opts.list??list:opts.saved??{status:'ok',clase:{id:lesson,titulo:'Envios',orden:3,tipo:'clase',activo:true,moduloId:toolsId,revision:2}}}}}
 const server=load('src/lib/reto-modulos-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>c},'./supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>true},'./reto-diciembre-server':{retoDiciembreHabilitado:()=>!opts.disabled,retoAprendizajeHabilitado:()=>!opts.disabled},'./reto-modulos':rules})
 const route=load('src/app/api/admin/reto-diciembre/modulos/route.ts',{'@/lib/reto-modulos-server':server,'@/lib/reto-modulos':rules,'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{ImagenDemasiadoGrande:class extends Error{},leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}})
 return {calls,route,server}
}
test('module list projects exact published organization, welcome outside and seed access enforced',()=>{
 const raw=[{...boot,codigo:'bootcamp'},{...tools,codigo:'herramientas'}].map(({accesoFijo,...x})=>x)
 assert.equal(rules.modulosRetoPublicos(raw).length,2)
 assert.equal(rules.modulosRetoPublicos(raw.map((m,i)=>i===1?{...m,acceso:'secuencial'}:m)),null)
 assert.equal(rules.modulosRetoPublicos([raw[0]]),null)
 assert.equal(rules.leerModulosAdminReto({...list,clases:[{...w,moduloId:bootId},c]}),null)
 assert.equal(rules.leerModulosAdminReto({...list,clases:[w,{...c,moduloId:other}]}),null)
 assert.deepEqual(rules.validarInputModuloReto(assign),assign)
 for(const bad of [{...assign,video_key:'different'},{...assign,activo:false},{...assign,revision:0},{...assign,orden:1.1},{...assign,owner:other},{...assign,moduloId:'bad'}])assert.equal(rules.validarInputModuloReto(bad),null)
})
test('admin route same-origin current confirmed role and session, exact bounded DTO and CAS - no file keys',async()=>{
 const f=fixture(),r=await f.route.GET(get());assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(await r.json(),{estado:'lista',modulos:[boot,tools],clases:[w,c]})
 const saved=await f.route.POST(post());assert.equal(saved.status,200);assert.deepEqual((await saved.json()).clase,{...c,orden:3,revision:2});assert.deepEqual(f.calls[1],{name:'guardar_reto_modulos_admin',args:{p_actor:actor,p_session:session,p_input:assign}})
 for(const opts of [{disabled:true},{authError:{}},{user:{email_confirmed_at:null}},{role:'alumna'},{inactive:true},{subject:other},{session:'bad'}]){const x=fixture(opts);assert.notEqual((await x.route.GET(get())).status,200);assert.equal(x.calls.length,0)}
 const x=fixture();assert.equal((await x.route.POST(post(assign,'https://foreign.invalid'))).status,403);assert.equal((await x.route.POST(post({...assign,video_key:'wrong'}))).status,400);assert.equal(x.calls.length,0)
 assert.equal((await fixture({saved:{status:'stale'}}).route.POST(post())).status,409);assert.equal((await fixture({saved:{status:'denied'}}).route.POST(post())).status,403)
 assert.equal((await fixture({saved:{status:'ok',clase:{...c,orden:3,revision:2,video_key:'hidden'}}}).route.POST(post())).status,503)
 assert.equal((await fixture({changed:true}).route.GET(get())).status,403)
})
