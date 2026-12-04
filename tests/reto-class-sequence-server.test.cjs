/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n==='server-only'?{}:deps[n]??require(n),m,m.exports);return m.exports}
const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=uuid(99),a=uuid(1),b=uuid(2),c=uuid(3),outsider=uuid(98),moduleId=uuid(91),toolsId=uuid(92)
const classes=[{id:b,orden:2,activo:true,tipo:'clase',modulo_id:moduleId},{id:a,orden:1,activo:true,tipo:'clase',modulo_id:moduleId},{id:c,orden:3,activo:true,tipo:'clase',modulo_id:moduleId}],stamp='2026-01-01T00:00:00Z'
const done=(id,owner=uid,value=stamp)=>({usuaria_id:owner,clase_id:id,completada_at:value})
const pure=load('src/lib/reto-class-sequence.ts')
const server=load('src/lib/reto-class-sequence-server.ts',{'./class-management':{esUuid:x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x)},'./reto-class-sequence':pure})
function fixture(opts={}){
 const calls=[],clases=opts.clases??classes,progreso=opts.progreso??[]
 const db={from(table){const trace={table,eq:[],order:[],in:[]};calls.push(trace);return {
  select(fields,count){trace.fields=fields;if(table!=='reto_diciembre_modulos')assert.deepEqual(count,{count:'exact'});return this},
  maybeSingle(){const id=trace.eq[0][1];return Promise.resolve({data:opts.modMissing?null:{id,acceso:opts.mode??(id===toolsId?'libre':'secuencial')},error:opts.modError??null})},
  eq(k,v){trace.eq.push([k,v]);return this},order(v){trace.order.push(v);return this},in(k,v){trace.in.push([k,v]);return this},
  limit(n){trace.limit=n;return Promise.resolve(table==='reto_diciembre_clases'?{data:clases,count:opts.classCount??clases.length,error:opts.classError??null}:{data:progreso,count:opts.progressCount??progreso.length,error:opts.progressError??null})}
 }}}
 return {calls,check:(id=b,who=uid)=>server.comprobarSecuenciaClaseReto(db,who,id)}
}
test('pure sequence and server open only first pending published lesson, retaining all completed even if order changes',async()=>{
 const f=fixture()
 assert.equal(await f.check(a),'abierta');assert.equal(await f.check(b),'bloqueada');assert.equal(await f.check(c),'bloqueada')
 const complete=fixture({progreso:[done(a)]});assert.equal(await complete.check(b),'abierta');assert.equal(await complete.check(c),'bloqueada')
 const reordered=fixture({progreso:[done(c)]});assert.equal(await reordered.check(a),'abierta');assert.equal(await reordered.check(c),'abierta');assert.equal(await reordered.check(b),'bloqueada')
 const tied=fixture({clases:classes.map(x=>({...x,orden:1}))});assert.equal(await tied.check(a),'abierta');assert.equal(await tied.check(b),'bloqueada')
 const trace=complete.calls.slice(0,3);assert.deepEqual(trace[0].eq,[['activo',true],['tipo','clase']]);assert.deepEqual(trace[0].order,['orden','id']);assert.deepEqual(trace[2].eq,[['usuaria_id',uid]]);assert.deepEqual(trace[2].in[0][0],'clase_id');assert.equal(new Set(trace[2].in[0][1]).size,3)
})
test('sequence rejects incomplete, malformed, archived/unpublished, duplicate, missing or foreign DB state; never infers no progress from error',async()=>{
 for(const opts of [{classCount:9},{classError:{}},{clases:[classes[0],classes[0]]},{clases:[{...classes[0],activo:false}]},{clases:[{...classes[0],tipo:'bienvenida'}]},{clases:[{...classes[0],orden:-1}]},{clases:[{...classes[0],orden:1.5}]},{progressCount:3},{progressError:{}},{progreso:[done(a,outsider)]},{progreso:[done(outsider)]},{progreso:[done(a),done(a)]},{progreso:[done(a,uid,'bad')]},{progreso:[done(a,uid,new Date(Date.now()+120000).toISOString())]}]){const f=fixture(opts);assert.equal(await f.check(b),'error',JSON.stringify(opts))}
 const missing=fixture({clases:[]});assert.equal(await missing.check(a),'bloqueada');assert.equal(missing.calls.length,1)
 const malformed=fixture();assert.equal(await malformed.check(a,'bad'),'error');assert.equal(malformed.calls.length,0)
})
test('RPC sequence uses locked current order and existing service-only completion, never writes financial data',()=>{
 const sql=read('supabase/migrations/20261203020320_reto_sequential_learning_progress.sql')
 assert.match(sql,/lock table public\.reto_diciembre_clases in share mode/)
 assert.match(sql,/c\.activo and c\.tipo='clase' and \(c\.orden,c\.id\)<\(orden_actual,p_clase_id\)/)
 assert.match(sql,/p\.usuaria_id=p_usuaria_id and p\.clase_id=c\.id/)
 assert.match(sql,/return public\.registrar_progreso_reto_diciembre\(p_usuaria_id,p_clase_id,'clase',p_video_key\)/)
 assert.match(sql,/security definer set search_path=''/)
 assert.match(sql,/revoke all on function public\.registrar_progreso_reto_diciembre_secuencial\(uuid,uuid,text\) from public,anon,authenticated,service_role/)
 assert.match(sql,/grant execute on function public\.registrar_progreso_reto_diciembre_secuencial\(uuid,uuid,text\) to service_role/)
 assert.doesNotMatch(sql,/\b(insert into|update|delete from) public\.(reto_business_sales|perfiles|ranking)/i)
})

test('free tools unlock independently of incomplete Bootcamp or unavailable progress, never from another module',async()=>{
 const tools=[...classes,{id:outsider,orden:99,activo:true,tipo:'clase',modulo_id:toolsId}],f=fixture({clases:tools,progressError:{}})
 assert.equal(await f.check(outsider),'abierta');assert.ok(f.calls.every(x=>x.table!=='reto_diciembre_progreso'))
 assert.equal(await fixture({clases:tools}).check(b),'bloqueada')
 assert.equal(await fixture({clases:tools,modMissing:true}).check(outsider),'error')
 assert.deepEqual([...pure.clasesDesbloqueadasReto([{id:a,orden:1,activo:true,moduloId:moduleId,moduloAcceso:'secuencial'},{id:outsider,orden:99,activo:true,moduloId:toolsId,moduloAcceso:'libre'}],new Set(),true,true,false)],[outsider])
})
