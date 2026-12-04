/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',seller='biz_wCQ2aqZn3wJXuV'
const binding={sellerId:seller,affiliateId:'apaf_fixture',userId:'user_fixture',code:'fixture',proofKind:'product_affiliate',proofProductId:'prod_fixture'}
const record={ownerId:owner,state:'revisada',revision:2,showcaseRevision:1,reference:{reference:'fixture',code:'fixture'},binding}
function fixture(opts={}){
 let calls=0,reads=0,cohortReads=0,authReads=0,identityReads=0
 const user={id:owner,email:'fixture@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 const q={select(){return q},eq(k,v){assert.equal(k,'owner_id');assert.equal(v,owner);return q},async maybeSingle(){reads++;return {data:opts.missing?null:{owner_id:owner},error:opts.dbError?{}:null}}}
 const m=load('src/lib/reto-affiliate-gate-server.ts',{
  './reto-encuesta-access':{encuestaRetoPara:()=>opts.noOwnSurvey!==true},'./reto-experience':{retoExperienciaNuevaPara:()=>opts.nonPilot!==true},'server-only':{},'./supabase/server':{createClient:async()=>({auth:{getUser:async()=>{authReads++;return {data:{user:opts.noUser?null:authReads>1&&opts.authChanged?{...user,id:other}:user},error:opts.authError?{}:null}}}})},
  './supabase/admin':{createAdminClient:()=>({from:table=>{assert.equal(table,'whop_single_affiliate_connections');return q}})},
  './reto-diciembre-server':{estadoRetoDiciembre:async()=>{cohortReads++;return {estado:opts.cohort??(cohortReads>1&&opts.revoked?'revocada':'aprobada'),usuariaId:opts.foreignCohort?other:owner}}},
  './reto-catalogo':{idReto:x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)},'./test-accounts':{esCuentaPrueba:()=>opts.test===true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>opts.testAllowed===true},
  './whop-single-affiliate':{singleCodeDto:(_raw,id)=>id!==owner||opts.malformed?null:reads>1&&opts.withdrawn?{...record,state:'retirada',revision:3,binding:null,reference:null}:{...record,...opts.record}},
  './whop-single-affiliate-provider':{verificarVinculacionWhop:async b=>{calls++;if(opts.throwProvider)throw Error('secret');return opts.providerDenied?null:opts.changedBinding?{...b,userId:'user_other'}:b}},
  './whop-oauth-server':{leerMiIdentidadWhopVerificada:async()=>{identityReads++;return opts.noIdentity||identityReads>1&&opts.identityRevoked?null:{ownerId:opts.foreignIdentity?other:owner,userId:opts.wrongWhopIdentity?'user_other':binding.userId}}},
 })
 return {m,get calls(){return calls},get reads(){return reads}}
}
test('dedicated Reto gate requires the own approved cohort, confirmed session and explicit QA permission',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true'
 for(const opts of [{nonPilot:true},{noUser:true},{authError:true},{user:{is_anonymous:true}},{user:{email_confirmed_at:null}},{user:{email:null}},{noOwnSurvey:true},{cohort:'revocada'},{cohort:'sin_solicitud'},{cohort:'admin'},{cohort:'deshabilitado'},{foreignCohort:true},{test:true}]){
  const f=fixture(opts);assert.deepEqual(await f.m.leerMiAfiliacionReto(),{estado:'sin_acceso'});assert.equal(f.calls,0)
 }
 assert.equal(await fixture().m.soyMiembroRetoDiciembreAprobado(other),false)
 assert.deepEqual(await fixture({test:true,testAllowed:true}).m.leerMiAfiliacionReto(),{estado:'verificada'})
})
test('a cohort permission never stands in for a real reviewed Whop binding',async()=>{
 for(const opts of [{missing:true},{record:{state:'retirada',binding:null}}]){const f=fixture(opts);assert.deepEqual(await f.m.leerMiAfiliacionReto(),{estado:'sin_conectar'});assert.equal(f.calls,0)}
 for(const opts of [{record:{state:'pendiente',binding:null}},{record:{state:'rechazada',binding:null}},{providerDenied:true},{changedBinding:true}])assert.deepEqual(await fixture(opts).m.leerMiAfiliacionReto(),{estado:'pendiente'})
 assert.deepEqual(await fixture({malformed:true}).m.leerMiAfiliacionReto(),{estado:'error'})
 assert.deepEqual(await fixture({dbError:true}).m.leerMiAfiliacionReto(),{estado:'error'})
 assert.deepEqual(await fixture({throwProvider:true}).m.leerMiAfiliacionReto(),{estado:'error'})
 for(const opts of [{noIdentity:true},{foreignIdentity:true},{wrongWhopIdentity:true}]){const f=fixture(opts);assert.deepEqual(await f.m.leerMiAfiliacionReto(),{estado:'pendiente'});assert.equal(f.calls,0)}
})
test('a commercial QA account must complete the same verified OAuth flow in the new Reto',async()=>{
 const valid=fixture({test:true,testAllowed:true});assert.deepEqual(await valid.m.leerMiAfiliacionReto(),{estado:'verificada'});assert.equal(valid.calls,1)
 for(const opts of [{noIdentity:true},{foreignIdentity:true},{wrongWhopIdentity:true},{identityRevoked:true}]){
  const f=fixture({test:true,testAllowed:true,...opts});assert.deepEqual(await f.m.leerMiAfiliacionReto(),{estado:'pendiente'});assert.equal(f.calls,opts.identityRevoked?1:0)
 }
})
test('live provider proof is followed by same-owner, cohort and revision rechecks',async()=>{
 const ok=fixture();assert.deepEqual(await ok.m.leerMiAfiliacionReto(),{estado:'verificada'});assert.equal(ok.calls,1);assert.equal(ok.reads,2)
 assert.deepEqual(await fixture({withdrawn:true}).m.leerMiAfiliacionReto(),{estado:'pendiente'})
 assert.deepEqual(await fixture({revoked:true}).m.leerMiAfiliacionReto(),{estado:'sin_acceso'})
 assert.deepEqual(await fixture({authChanged:true}).m.leerMiAfiliacionReto(),{estado:'sin_acceso'})
 assert.deepEqual(await fixture({identityRevoked:true}).m.leerMiAfiliacionReto(),{estado:'pendiente'})
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='false';const closed=fixture();assert.deepEqual(await closed.m.leerMiAfiliacionReto(),{estado:'pendiente'});assert.equal(closed.calls,0);process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true'
})
test('the gate never writes plans, membership, affiliations or other classrooms',()=>{
 const source=read('src/lib/reto-affiliate-gate-server.ts')
 assert.doesNotMatch(source,/\.(?:insert|update|upsert|delete|rpc)\s*\(/)
 assert.doesNotMatch(source,/from\(['"]classroom|socias_farmaci_habilitada|desafio_socias_habilitada|tipo_usuario/)
})

test('pending inscription can begin its own connection but never returns verified classroom access',async()=>{
 const pending=fixture({cohort:'pendiente'});assert.equal(await pending.m.soyInscriptaRetoDiciembreValida(owner),true);assert.equal(await pending.m.soyMiembroRetoDiciembreAprobado(owner),false);assert.deepEqual(await pending.m.leerMiAfiliacionReto(),{estado:'pendiente'})
 assert.deepEqual(await fixture({cohort:'pendiente',missing:true}).m.leerMiAfiliacionReto(),{estado:'sin_conectar'})
 for(const opts of [{cohort:'revocada'},{cohort:'sin_solicitud'},{cohort:'encuesta'},{nonPilot:true},{noOwnSurvey:true}])assert.equal(await fixture(opts).m.soyInscriptaRetoDiciembreValida(owner),false)
})
