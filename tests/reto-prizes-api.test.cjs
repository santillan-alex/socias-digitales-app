/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),mod,mod.exports);return mod.exports}
const owner='00000000-0000-4000-8000-000000000081',admin='00000000-0000-4000-8000-000000000083',other='00000000-0000-4000-8000-000000000084'
const accounts=load('src/lib/test-accounts.ts'),prizes=load('src/lib/reto-prizes.ts'),catalog=load('src/lib/reto-catalogo.ts')
const example={owner_id:owner,threshold:300,earned_hundredths:'30000',current_hundredths:'29999',achieved_at:'2026-12-03T00:00:00.000Z',admin_read_at:null,student_read_at:null,delivered_at:null}
function service({rows=[example],count=rows.length,adminRole=false,isTest=false,error=null}={}){
 const calls=[]
 const db={rpc(name,args){calls.push([name,args]);return {limit:()=>Promise.resolve({data:rows,count,error})}},from(table){assert.equal(table,'perfiles');return {select(){return {in:async()=>({data:[{id:owner,nombre:'Lucía'}],error:null})}}}}}
 const mod=load('src/lib/reto-prizes-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>true},'./reto-business-server':{negocioRetoHabilitado:()=>true,comprobarLecturaFinancieraWhopReto:async()=>true},'./test-accounts':accounts,'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./reto-catalogo':catalog,'./reto-prizes':prizes})
 return {mod,auth:{user:{id:adminRole?admin:owner},admin:adminRole,test:isTest,db},calls}
}
test('student gets only own private prize DTO, exact review state, no identity data, no QA or malformed response',async()=>{
 const f=service(),rows=await f.mod.leerPremiosReto(f.auth)
 assert.deepEqual(rows,[{meta:300,logrado:example.achieved_at,puntos:299.99,enRevision:true,leido:false,entregado:null}])
 assert.deepEqual(f.calls,[['reto_prize_read',{p_owner:owner}]])
 const a=service({adminRole:true});assert.deepEqual(await a.mod.leerPremiosReto(a.auth),[{...rows[0],ownerId:owner,nombre:'Lucía'}])
 const b=service({isTest:true});assert.deepEqual(await b.mod.leerPremiosReto(b.auth),[]);assert.equal(b.calls.length,0)
 for(const opts of [{rows:[{...example,owner_id:other}]},{rows:[example,example]},{count:2},{rows:[{...example,threshold:500}]},{rows:[{...example,current_hundredths:'12.3'}]},{rows:[{...example,earned_hundredths:'29999'}]}]){const f=service(opts);await assert.rejects(f.mod.leerPremiosReto(f.auth))}
})
function httpFixture({adminRole=false,isTest=false,changed=false,result='ok'}={}){
 const calls=[];let authReads=0
 const auth={user:{id:adminRole?admin:owner},admin:adminRole,test:isTest,db:{async rpc(name,args){calls.push([name,args]);return {data:result,error:null}}}}
 const json=(value,status=200)=>Response.json(value,{status})
 const deps={'server-only':{},'./reto-business-sales-server':{autorizarVentasReto:async scope=>{authReads++;if((scope==='admin')!==adminRole)return {error:json({},403)};return changed&&authReads>1?{...auth,user:{id:other}}:auth},ventasRetoJson:json},'./class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())},'./reto-prizes-server':{leerPremiosReto:async()=>[]},'./reto-prizes':prizes,'./reto-catalogo':catalog,'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./test-accounts':accounts}
 return {mod:load('src/lib/reto-prizes-http.ts',deps),calls}
}
const req=(data,origin='https://app.sociasdigitales.com')=>new Request('https://app.sociasdigitales.com/api/reto-diciembre/premios',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)})
test('explicit own acknowledgment and admin delivery, requires origin, confirmation, current role and exact payload',async()=>{
 const f=httpFixture();assert.equal((await f.mod.rutaPremiosReto(req({action:'read',meta:300,confirmed:true}))).status,200)
 assert.deepEqual(f.calls,[['reto_prize_action',{p_actor:owner,p_owner:owner,p_threshold:300,p_action:'student_read'}]])
 for(const [body,origin] of [[{action:'deliver',meta:300,confirmed:true}], [{action:'read',meta:300,confirmed:true,ownerId:other}], [{action:'read',meta:300,confirmed:false}], [{action:'read',meta:300,confirmed:true,puntos:500}], [{action:'read',meta:500,confirmed:true}], [{action:'read',meta:300,confirmed:true},'https://evil.invalid']]){
  const x=httpFixture(),r=await x.mod.rutaPremiosReto(req(body,origin));assert.ok(r.status>=400);assert.equal(x.calls.length,0)
 }
 const a=httpFixture({adminRole:true});assert.equal((await a.mod.rutaPremiosReto(req({action:'deliver',meta:1000,confirmed:true,ownerId:owner}),true)).status,200)
 assert.deepEqual(a.calls,[['reto_prize_action',{p_actor:admin,p_owner:owner,p_threshold:1000,p_action:'deliver'}]])
 for(const opts of [{changed:true},{isTest:true}]){const f=httpFixture(opts);assert.equal((await f.mod.rutaPremiosReto(req({action:'read',meta:300,confirmed:true}))).status,403);assert.equal(f.calls.length,0)}
 const held=httpFixture({adminRole:true,result:'not_available'});assert.equal((await held.mod.rutaPremiosReto(req({action:'deliver',meta:1000,confirmed:true,ownerId:owner}),true)).status,409)
})
