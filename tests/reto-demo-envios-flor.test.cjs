/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const student='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726',admin='37cde110-6dc0-457f-adf2-aca62746788f',alex='4b07d2d8-c1e7-4663-8403-ff08c738fc55',session='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002'
const compile=(file,imports)=>{const out=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};new Function('require','module','exports',out)(n=>Object.hasOwn(imports,n)?imports[n]:require(n),m,m.exports);return m.exports}
function fixture(opts={}){
 let profileReads=0,rpcCalls=[]
 const id=opts.id??student,role=[admin,alex].includes(id)?'admin':'alumna'
 const user={id,email:id===student?'herramientas@mujerblack.com':'test-admin@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 const query={select(fields){assert.equal(fields,'id,rol,estado');return query},eq(k,v){assert.equal(k,'id');assert.equal(v,id);return query},async maybeSingle(){profileReads++;return{data:opts.missing?null:{id,rol:role,estado:'activa',...opts.perfil},error:opts.profileError?{}:null}}}
 const db={auth:{getUser:async()=>({data:{user:opts.noUser?null:user},error:opts.noUser?{}:null}),getClaims:async()=>({data:{claims:{sub:id,session_id:session,...opts.claims}},error:opts.claimError?{}:null})},from(t){assert.equal(t,'perfiles');return query}}
 const m=compile('src/lib/reto-envios-demo-server.ts',{'server-only':{},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/supabase/admin':{isAdminSupabaseConfigured:()=>!opts.unconfigured,createAdminClient:()=>({rpc:async(name,args)=>{rpcCalls.push({name,args});return {error:opts.rpcError?{}:null,data:opts.response??{status:'ready',role,estado:'recibido',revision:0}}}})}})
 return {m,reads:()=>profileReads,rpcCalls}
}
test('only the exact confirmed active student/admin and matching live portal claim may open the private demonstration', async()=>{
 const good=fixture();assert.equal(await good.m.accesoDemoEnviosFlor(),'permitida');assert.equal(good.reads(),1)
 assert.equal(await good.m.accesoDemoEnviosFlorAdmin(),'denegada')
 for(const id of [admin,alex]){const staff=fixture({id});assert.equal(await staff.m.accesoDemoEnviosFlorAdmin(),'permitida');assert.equal(await staff.m.accesoDemoEnviosFlor(),'denegada')}
 const foreignAdmin=fixture({id:other,perfil:{rol:'admin'}});assert.equal(await foreignAdmin.m.accesoDemoEnviosFlorAdmin(),'denegada');assert.equal(foreignAdmin.reads(),0)
 assert.equal(await fixture({id:alex,perfil:{rol:'alumna'}}).m.accesoDemoEnviosFlorAdmin(),'denegada');assert.equal(await fixture({id:alex,perfil:{estado:'suspendida'}}).m.accesoDemoEnviosFlorAdmin(),'denegada')
 for(const opts of [{id:other},{user:{email_confirmed_at:null}},{user:{is_anonymous:true}},{user:{email:null}},{user:{email:'training@example.invalid'}}]){const f=fixture(opts);assert.equal(await f.m.accesoDemoEnviosFlor(),'denegada');assert.equal(f.reads(),0)}
 assert.equal(await fixture({noUser:true}).m.accesoDemoEnviosFlor(),'sin_sesion')
 for(const opts of [{perfil:{rol:'admin'}},{perfil:{estado:'suspendida'}},{perfil:{id:other}},{missing:true},{profileError:true}])assert.equal(await fixture(opts).m.accesoDemoEnviosFlor(),'denegada')
 for(const opts of [{claims:{sub:other}},{claims:{session_id:'invalid'}},{claimError:true}])assert.equal(await fixture(opts).m.accesoDemoEnviosFlor(),'sin_sesion')
})
test('demo server only calls its exact private RPCs and strips metadata from responses; actions and actors cannot be forged',async()=>{
 const f=fixture()
 assert.deepEqual(await f.m.leerDemoEnviosFlor(),{role:'alumna',estado:'recibido',revision:0})
 assert.deepEqual(f.rpcCalls[0],{name:'leer_reto_envio_demo_flor',args:{p_actor:student,p_session:session}})
 for(const invalid of [{action:'informar',revision:0,recipient:'PII'},{action:'informar',revision:0,owner:admin},{action:['informar'],revision:0},{action:'informar',revision:0.5},{action:'informar',revision:999999999},{action:'informar',revision:-1},{action:'informar',revision:'0'}])assert.equal((await f.m.actualizarDemoEnviosFlor(invalid)).status,400)
 assert.equal((await f.m.actualizarDemoEnviosFlor({action:'preparar',revision:0})).status,403)
 assert.equal(f.rpcCalls.length,1)
 assert.equal((await f.m.actualizarDemoEnviosFlor({action:'informar',revision:0})).status,200)
 assert.deepEqual(f.rpcCalls[1],{name:'actualizar_reto_envio_demo_flor',args:{p_actor:student,p_session:session,p_revision:0,p_action:'informar'}})
 for(const id of [admin,alex]){
 const staff=fixture({id,response:{status:'ready',role:'admin',estado:'preparando',revision:2}})
 assert.equal((await staff.m.actualizarDemoEnviosFlor({action:'informar',revision:1})).status,403)
 assert.deepEqual((await staff.m.actualizarDemoEnviosFlor({action:'preparar',revision:1})).demo,{role:'admin',estado:'preparando',revision:2})
 assert.deepEqual(staff.rpcCalls[0],{name:'actualizar_reto_envio_demo_flor',args:{p_actor:id,p_session:session,p_revision:1,p_action:'preparar'}})
 }
 assert.equal((await fixture({id:other,perfil:{rol:'admin'}}).m.actualizarDemoEnviosFlor({action:'reset',revision:1})).status,403)
 assert.equal((await fixture({response:{status:'stale'}}).m.actualizarDemoEnviosFlor({action:'reset',revision:0})).status,409)
 assert.equal((await fixture({response:{status:'ready',role:'alumna',estado:'recibido',revision:0,privateData:'discard'}}).m.consultarDemoEnviosFlor()).status,503)
 assert.equal(await fixture({id:other}).m.leerDemoEnviosFlor(),null)
})
test('demo route rejects wrong origin, invalid body/query, oversized input and has no-store state',async()=>{
 let reads=0,writes=[]
 const result={status:200,demo:{role:'alumna',estado:'recibido',revision:0}}
 const r=compile('src/app/api/reto-diciembre/demo-envios/route.ts',{'@/lib/reto-envios-demo-server':{consultarDemoEnviosFlor:async()=>{reads++;return result},actualizarDemoEnviosFlor:async b=>{writes.push(b);return result}}})
 const url='https://app.sociasdigitales.com/api/reto-diciembre/demo-envios'
 const req=(body,origin='https://app.sociasdigitales.com',type='application/json')=>new Request(url,{method:'POST',headers:{origin,'content-type':type},body})
 assert.equal((await r.GET(new Request(url+'?owner=bad'))).status,400)
 const ok=await r.GET(new Request(url));assert.equal(ok.headers.get('cache-control'),'private, no-store');assert.deepEqual(await ok.json(),result.demo);assert.equal(reads,1)
 assert.equal((await r.POST(req('{}','https://another.invalid'))).status,403)
 assert.equal((await r.POST(req('{}','https://app.sociasdigitales.com','multipart/form-data'))).status,400)
 assert.equal((await r.POST(req('x'.repeat(150)))).status,413)
 assert.equal((await r.POST(req('{'))).status,400)
 assert.equal(writes.length,0)
 assert.equal((await r.POST(req(JSON.stringify({action:'informar',revision:0})))).status,200);assert.deepEqual(writes,[{action:'informar',revision:0}])
})
