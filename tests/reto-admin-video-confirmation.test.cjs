/* eslint-disable @typescript-eslint/no-require-imports */
// Synthetic private uploads only: no network, production DB, R2, or class mutations.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(file,deps={},env={}) {
 const m={exports:{}},source=fs.readFileSync(path.join(__dirname,'..',file),'utf8')
 new Function('require','module','exports','process',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name==='server-only'?{}:Object.hasOwn(deps,name)?deps[name]:require(name),m,m.exports,{env})
 return m.exports
}
const mgmt=load('src/lib/class-management.ts'),domain=load('src/lib/reto-diciembre-server.ts',{'@/lib/supabase/server':{},'@/lib/supabase/admin':{},'@/lib/reto-encuesta-access':{}})
const r2=load('src/lib/r2-upload.ts',{'./class-management':mgmt},{R2_S3_ACCOUNT_ID:'synthetic',R2_BUCKET_NAME:'fixture-private',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture-local-signing-key'})
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',old='reto-diciembre/'+id+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.mp4',
 other='reto-diciembre/'+id+'/cccccccc-cccc-4ccc-8ccc-cccccccccccc.mp4',title='Clase válida 1 · ¡Introducción!'
function setup({video_key=null,activo=false,authStatus=0}={}){
 let row={id,titulo:title,activo,video_key},calls=[],writes=[],queries=[],objects=new Map,uploads=new Map,seq=0
 const fixture={calls,writes,queries,objects,uploads,get row(){return row},set row(v){row=v},beforeUpdate:null,beforeRange:null,afterUpdate:null,failRead:false,failWrite:false}
 const db={from(table){
  assert.equal(table,'reto_diciembre_clases')
  const filters={}, q={select(columns){assert.equal(columns,'id,titulo,activo,video_key');return q},eq(k,v){filters[k]=v;return q},is(k,v){filters[k]=v;return q},update(values){q.values=values;return q},async maybeSingle(){
   queries.push({filters:{...filters},values:q.values})
   if(q.values){
    fixture.beforeUpdate?.()
    if(fixture.failWrite)return {data:null,error:{code:'fixture'}}
    if(!Object.keys(filters).every(k=>row?.[k]===filters[k]))return {data:null,error:null}
    row={...row,...q.values};writes.push({...q.values});fixture.afterUpdate?.()
   }else if(fixture.failRead)return {data:null,error:{code:'fixture'}}
   return {data:Object.keys(filters).every(k=>row?.[k]===filters[k])?{...row}:null,error:null}
  }}
  return q
 }}
 const keyOk=domain.claveVideoReto
 const fakeR2={...r2,r2Configurado:()=>true,async pedirR2(method,key,query={},body='',ctype,cond,opts){
  calls.push({method,key,query,opts})
  assert.ok(keyOk(id,key))
  if(method==='POST'&&Object.hasOwn(query,'uploads')){let uploadId='local-'+(++seq);uploads.set(uploadId,{key,bytes:64});return new Response('<InitiateMultipartUploadResult><UploadId>'+uploadId+'</UploadId></InitiateMultipartUploadResult>')}
  if(method==='HEAD'){const object=objects.get(key);return object?new Response(null,{headers:{'content-length':String(object.bytes),'content-type':object.type??'video/mp4'}}):new Response(null,{status:404})}
  if(method==='GET'&&query.uploadId){const upload=uploads.get(query.uploadId);if(!upload)return new Response(null,{status:404});return new Response('<ListPartsResult><Part><PartNumber>1</PartNumber><ETag>&quot;abc123&quot;</ETag><Size>'+upload.bytes+'</Size></Part></ListPartsResult>')}
  if(method==='POST'&&query.uploadId){assert.match(body,/<CompleteMultipartUpload><Part><PartNumber>1<\/PartNumber>/);const upload=uploads.get(query.uploadId);if(!upload)return new Response(null,{status:404});objects.set(key,{bytes:upload.bytes});uploads.delete(query.uploadId);return new Response('<CompleteMultipartUploadResult/>')}
  if(method==='GET'&&opts?.rango){fixture.beforeRange?.();const head=Buffer.alloc(32);head.write(objects.get(key)?.badHeader?'nope':'ftyp',4);return new Response(head,{status:206,headers:{'content-length':'32'}})}
  if(method==='DELETE'&&query.uploadId){uploads.delete(query.uploadId);return new Response(null,{status:204})}
  throw Error('unexpected fixture request')
 }}
 const route=load('src/app/api/admin/reto-diciembre/video/route.ts',{'next/server':{NextResponse:Response},'@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true,claveVideoReto:keyOk},'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/admin-auth':{autorizarAdmin:async()=>authStatus?{error:Response.json({error:'acceso'},{status:authStatus})}:{user:{id:'fixture-admin'}}},'@/lib/class-management':mgmt,'@/lib/r2-upload':fakeR2})
 fixture.request=async input=>{const r=await route.POST(new Request('https://fixture.invalid/api/admin/reto-diciembre/video',{method:'POST',body:JSON.stringify(input)}));return {status:r.status,body:await r.json()}}
 fixture.start=extra=>fixture.request({action:'iniciar',claseId:id,nombre:'sesion.mp4',bytes:64,tituloConfirmado:title,confirmarReemplazo:video_key!==null||activo,...extra})
 fixture.state=token=>r2.leerTokenCargaReto(token,'fixture-admin')
 fixture.legacy=(token)=>{const state={...fixture.state(token)};delete state.confirmacion;return r2.tokenCargaReto(state)}
 return fixture
}
test('start refuses missing, stale or non-boolean confirmation before opening any object; strict exact names and auth',async()=>{
 for(const cfg of [{video_key:old,activo:true},{video_key:old,activo:false},{}]){
  const f=setup(cfg), expected=Boolean(cfg.video_key||cfg.activo)
  for(const x of [{tituloConfirmado:undefined},{tituloConfirmado:title+' '},{tituloConfirmado:'Otra clase'},{confirmarReemplazo:undefined},{confirmarReemplazo:'true'},{confirmarReemplazo:!expected}]){
   const got=await f.start(x);assert.equal(got.status,409,JSON.stringify(x));assert.equal(f.calls.length,0);assert.equal(f.writes.length,0)
  }
  const got=await f.start();assert.equal(got.status,200)
  const s=f.state(got.body.token);assert.deepEqual(s.confirmacion,{titulo:title,activo:cfg.activo??false,reemplazo:expected})
  assert.equal(s.anterior,cfg.video_key??null)
  assert.equal(f.calls.length,1)
 }
 for(const authStatus of [401,403]){const f=setup({authStatus});assert.equal((await f.start()).status,authStatus);assert.equal(f.calls.length,0);assert.equal(f.queries.length,0)}
})
test('valid new and confirmed replacement finalization verify object, exact CAS, current readback; retain original private object',async()=>{
 for(const cfg of [{},{video_key:old,activo:true},{video_key:old,activo:false}]){
  const f=setup(cfg);if(cfg.video_key)f.objects.set(old,{bytes:32})
  const start=await f.start(), token=start.body.token,s=f.state(token)
  assert.equal((await f.request({action:'parte',token,numero:1})).status,200)
  assert.equal((await f.request({action:'parte',token,numero:2})).status,400)
  const got=await f.request({action:'finalizar',token})
  assert.equal(got.status,200);assert.deepEqual(got.body,{ok:true,claseId:id,titulo:title,activo:false,tieneVideo:true})
  assert.deepEqual(f.row,{id,titulo:title,activo:false,video_key:s.key})
  const update=f.queries.find(q=>q.values);assert.deepEqual(update.filters,{id,titulo:title,activo:cfg.activo??false,video_key:cfg.video_key??null})
  assert.equal(f.writes.length,1);assert.equal(f.calls.some(c=>c.method==='DELETE'),false);assert.equal(f.objects.has(old),!!cfg.video_key)
  f.row={...f.row,activo:true,titulo:'Título publicado actualizado'}
  const retry=await f.request({action:'finalizar',token})
  assert.deepEqual(retry.body,{ok:true,claseId:id,titulo:'Título publicado actualizado',activo:true,tieneVideo:true})
  assert.equal(f.writes.length,1)
  assert.equal(f.calls.filter(c=>c.method==='POST'&&c.query.uploadId).length,1)
 }
})
test('concurrent changes before or during finalization cannot silently replace or deactivate current class',async()=>{
 for(const change of [r=>({...r,titulo:'Otro título'}),r=>({...r,activo:false}),r=>({...r,video_key:other})]){
  for(const when of ['before','during','cas']){
   const f=setup({video_key:old,activo:true}),token=(await f.start()).body.token
   if(when==='before')f.row=change(f.row)
   if(when==='during')f.beforeRange=()=>{f.row=change(f.row)}
   if(when==='cas')f.beforeUpdate=()=>{f.row=change(f.row)}
   const got=await f.request({action:'finalizar',token})
   assert.equal(got.status,409,when);assert.deepEqual(f.row,change({id,titulo:title,activo:true,video_key:old}))
   assert.equal(f.writes.length,0)
   if(when==='before')assert.equal(f.calls.length,1)
  }
 }
})
test('legacy in-flight new draft may complete, legacy replacement cannot finalize; completed legacy retry reads active state safely',async()=>{
 const fresh=setup(),a=(await fresh.start()).body.token,legacy=fresh.legacy(a)
 assert.deepEqual(fresh.state(legacy).confirmacion,undefined)
 assert.equal((await fresh.request({action:'finalizar',token:legacy})).status,200)
 const f=setup({video_key:old,activo:true}),token=(await f.start()).body.token,oldToken=f.legacy(token)
 assert.equal((await f.request({action:'finalizar',token:oldToken})).status,409);assert.equal(f.calls.length,1);assert.equal(f.writes.length,0)
 assert.equal((await f.request({action:'finalizar',token})).status,200)
 f.row={...f.row,activo:true}
 const retried=await f.request({action:'finalizar',token:oldToken});assert.equal(retried.body.activo,true);assert.equal(f.writes.length,1)
})
test('incorrect private object size/mime/header remains unlinked; no successful retry for missing or mismatched object',async()=>{
 for(const object of [{bytes:63},{bytes:64,type:'text/plain'},{bytes:64,badHeader:true}]){
  const f=setup({video_key:old,activo:true}),token=(await f.start()).body.token,s=f.state(token)
  f.objects.set(s.key,object)
  assert.equal((await f.request({action:'finalizar',token})).status,502)
  assert.equal(f.row.video_key,old);assert.equal(f.row.activo,true);assert.equal(f.writes.length,0)
 }
 const f=setup(),token=(await f.start()).body.token,s=f.state(token)
 assert.equal((await f.request({action:'finalizar',token})).status,200)
 f.objects.delete(s.key);assert.equal((await f.request({action:'finalizar',token})).status,502);assert.equal(f.writes.length,1)
})
test('readback truthful if another admin publishes after confirmed save; invalid readback cannot report success',async()=>{
 const f=setup(),token=(await f.start()).body.token
 f.afterUpdate=()=>{f.row={...f.row,activo:true}}
 assert.deepEqual((await f.request({action:'finalizar',token})).body,{ok:true,claseId:id,titulo:title,activo:true,tieneVideo:true})
 const mismatched=setup(),t=(await mismatched.start()).body.token
 mismatched.afterUpdate=()=>{mismatched.row={...mismatched.row,video_key:other}}
 assert.equal((await mismatched.request({action:'finalizar',token:t})).status,409)
})
