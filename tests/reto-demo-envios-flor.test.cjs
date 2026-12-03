/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const id='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726',other='00000000-0000-4000-8000-000000000002'
function fixture(opts={}){
 let profileReads=0
 const user={id,email:'training@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 const query={select(fields){assert.equal(fields,'id,rol,estado');return query},eq(k,v){assert.equal(k,'id');assert.equal(v,id);return query},async maybeSingle(){profileReads++;return{data:opts.missing?null:{id,rol:'alumna',estado:'activa',...opts.perfil},error:opts.profileError?{}:null}}}
 const db={auth:{getUser:async()=>({data:{user:opts.noUser?null:user},error:opts.noUser?{}:null})},from(t){assert.equal(t,'perfiles');return query}}
 const script=ts.transpileModule(read('src/lib/reto-envios-demo-server.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const m={exports:{}};new Function('require','module','exports',script)(n=>n==='server-only'?{}:n==='@/lib/supabase/server'?{createClient:async()=>db}:require(n),m,m.exports)
 return {m:m.exports,reads:()=>profileReads}
}
test('only the exact confirmed active student may open the private demonstration', async()=>{
 const good=fixture();assert.equal(await good.m.accesoDemoEnviosFlor(),'permitida');assert.equal(good.reads(),1)
 for(const opts of [{user:{id:other}},{user:{email_confirmed_at:null}},{user:{is_anonymous:true}},{user:{email:null}}]){const f=fixture(opts);assert.equal(await f.m.accesoDemoEnviosFlor(),'denegada');assert.equal(f.reads(),0)}
 assert.equal(await fixture({noUser:true}).m.accesoDemoEnviosFlor(),'sin_sesion')
 for(const opts of [{perfil:{rol:'admin'}},{perfil:{estado:'suspendida'}},{perfil:{id:other}},{missing:true},{profileError:true}])assert.equal(await fixture(opts).m.accesoDemoEnviosFlor(),'denegada')
})
test('demo route is dynamic, authenticated and isolated from actual sales data and API writers',()=>{
 const page=read('src/app/reto-diciembre/mis-ventas-demo/page.tsx'),gate=read('src/lib/reto-envios-demo-server.ts'),component=read('src/components/pedidos/DemoEnviosFlor.tsx')
 assert.match(page,/force-dynamic/);assert.match(page,/accesoDemoEnviosFlor\(\)/);assert.match(page,/acceso!=='permitida'\)notFound/);assert.match(page,/index:false/)
 assert.match(gate,/server-only/);assert.doesNotMatch(gate,/\.(?:insert|update|upsert|delete|rpc)\s*\(/)
 assert.match(component,/DatosEnvioForm/);assert.doesNotMatch(component,/\bfetch\s*\(|XMLHttpRequest|\.from\(\s*['"]|\/api\/|localStorage|sessionStorage/)
})
