/* eslint-disable @typescript-eslint/no-require-imports */
const {createHash}=require('node:crypto')
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env});return m.exports}
const types=load('src/lib/reto-support.ts'),metrics=load('src/lib/metrics.ts'),cover=load('src/lib/class-cover-server.ts',{'server-only':{},'./class-cover':{}})
const uid='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',sid='33333333-3333-4333-8333-333333333333',cid='44444444-4444-4444-8444-444444444444',requestId='55555555-5555-4555-8555-555555555555',stamp='2026-12-03T10:00:00.000Z'
const summary={id:cid,estado:'pendiente',revision:1,actualizadoAt:stamp,ultimoSeq:1,sinLeer:0},message={seq:1,autor:'alumna',texto:'Mi duda',creadoAt:stamp},detail={...summary,mensajes:[message],hayMasAntiguos:false},detailAdmin={...detail,nombre:'Alumna fixture'},list={status:'ok',conversaciones:[{...summary,nombre:'Alumna fixture'}],total:1,pendientes:1,sinLeer:1,pagina:1,tamano:50}
const flags={RETO_DICIEMBRE_ENABLED:'true',SOCIAS_RETO_SOPORTE_ENABLED:'true',SOCIAS_RETO_SOPORTE_SCHEMA_READY:'true'}
function fixture(opts={}){
 const calls=[],authCalls=[],uploads=[],downloads=[],actor=opts.role==='admin'?admin:uid
 const image=Buffer.from('normalized synthetic webp fixture'),hash=createHash('sha256').update(image).digest('hex'),key=actor+'/'+requestId+'/'+hash+'.webp'
 const storage={from(bucket){assert.equal(bucket,'reto-soporte-adjuntos');return {upload:async(k,b,o)=>{uploads.push({k,b,o});return {error:opts.uploadError??null}},download:async(k)=>{downloads.push(k);return {data:new Blob([opts.badImageBytes?Buffer.from('changed'):image],{type:'image/webp'}),error:null}}}}}
 const rpc=async(name,args)=>{calls.push({name,args});return {data:opts.data!==undefined?opts.data:name==='resumen_reto_soporte_notificaciones'?{status:'ok',mensajesSinLeer:3,conversacionesSinLeer:1,pendientes:1,totalMensajesAlumna:5}:['guardar_reto_soporte','guardar_reto_soporte_v2','preparar_reto_soporte_adjunto'].includes(name)?{status:'ok'}:name==='leer_reto_soporte_adjunto'?{status:'ok',key,digest:hash,actor,request:requestId}:name==='leer_reto_soporte_propio_v2'?{status:'ok',conversacion:detail}:args.p_id?{status:'ok',conversacion:detailAdmin}:list,error:opts.rpcError??null}}
 const client={auth:{getUser:async()=>{authCalls.push('user');return {data:{user:opts.noUser?null:{id:actor,email:'fixture@example.invalid',email_confirmed_at:opts.unconfirmed?null:stamp,is_anonymous:opts.anonymous===true}},error:opts.authError??null}},getClaims:async()=>{authCalls.push('claims');return {data:{claims:{sub:opts.claimSubject??actor,session_id:opts.session??sid}},error:opts.claimError??null}}},from(table){assert.equal(table,'perfiles');return {select(fields){assert.equal(fields,'id,rol,estado');return this},eq(k,v){assert.equal(k,'id');assert.equal(v,actor);return this},maybeSingle:async()=>({data:{id:opts.profileId??actor,rol:opts.role??'alumna',estado:opts.inactive?'pausada':'activa'},error:opts.profileError??null})}}}
 const server=load('src/lib/reto-support-server.ts',{'server-only':{},'./ranking-usd-server':{normalizarPruebaUsd:async()=>{if(opts.invalidBytes)throw Error();return image}},'./supabase/server':{createClient:async()=>client},'./supabase/admin':{createAdminClient:()=>({rpc,storage}),isAdminSupabaseConfigured:()=>opts.noAdminConfig!==true},'./reto-diciembre-server':{estadoRetoDiciembre:async()=>{authCalls.push('reto');return {estado:opts.reto??'pendiente',usuariaId:opts.retoId??actor}}},'./reto-encuesta-access':{encuestaRetoPara:()=>opts.rollout!==false},'./reto-support':types},opts.env??flags)
 const http=load('src/lib/reto-support-http.ts',{'server-only':{},'./reto-support':types,'./reto-support-server':server,'./class-cover-server':cover,'./metrics':metrics})
 const own=load('src/app/api/reto-diciembre/soporte/route.ts',{'@/lib/reto-support-http':http}),staff=load('src/app/api/admin/notificaciones/consultas/route.ts',{'@/lib/reto-support-http':http})
 const notifications=load('src/lib/reto-support-notifications-server.ts',{'server-only':{},'./reto-support-server':server,'./reto-support':types})
 const count=load('src/app/api/admin/notificaciones/consultas/resumen/route.ts',{'@/lib/reto-support-notifications-server':notifications})
 return {server,calls,authCalls,own,staff,count,actor,uploads,downloads,image,hash,key,http}
}
const base='https://app.example.invalid/api/reto-diciembre/soporte',adminBase='https://app.example.invalid/api/admin/notificaciones/consultas'
const get=(url=base)=>new Request(url)
const post=(body,url=base,headers={})=>new Request(url,{method:'POST',headers:{origin:'https://app.example.invalid','content-type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)})
const send={accion:'mensaje',requestId,texto:'  Hola\r\nNecesito ayuda  '}

test('closed flags, unconfirmed/inactive/anonymous, wrong role/enrollment/claims or missing service configuration never read private RPC',async()=>{
 for(const options of [{env:{}},{env:{...flags,SOCIAS_RETO_SOPORTE_SCHEMA_READY:'false'}},{noUser:true},{authError:{}},{unconfirmed:true},{anonymous:true},{role:'admin'},{inactive:true},{profileId:admin},{profileError:{}},{rollout:false},{reto:'revocada'},{reto:'sin_solicitud'},{reto:'encuesta'},{retoId:admin},{claimSubject:admin},{session:'bad'},{claimError:{}},{noAdminConfig:true}]){
  const f=fixture(options),r=await f.own.GET(get());assert.notEqual(r.status,200,JSON.stringify(options));assert.equal(f.calls.length,0)
 }
 for(const options of [{role:'alumna'},{role:'admin',inactive:true},{role:'admin',unconfirmed:true},{role:'admin',claimSubject:uid}]){const f=fixture(options),r=await f.staff.GET(get(adminBase));assert.notEqual(r.status,200);assert.equal(f.calls.length,0)}
})
test('valid pending or approved student gets only own DTO; no Whop condition and no read marker on GET',async()=>{
 for(const reto of ['pendiente','aprobada']){
  const f=fixture({reto}),r=await f.own.GET(get());assert.equal(r.status,200);assert.deepEqual(await r.json(),{estado:'lista',conversacion:detail});assert.deepEqual(f.calls,[{name:'leer_reto_soporte_propio_v2',args:{p_actor:uid,p_session:sid,p_antes:null}}]);assert.match(r.headers.get('cache-control'),/private, no-store/)
 }
 const none=fixture({data:{status:'ok',conversacion:null}});assert.deepEqual(await (await none.own.GET(get())).json(),{estado:'lista',conversacion:null})
 const old=fixture({data:{status:'ok',conversacion:{...detail,mensajes:[]}}});assert.equal((await old.own.GET(get(base+'?antes=1'))).status,200);assert.equal(old.calls[0].args.p_antes,1)
 for(const query of ['?id='+cid,'?owner='+uid,'?antes=0','?antes=1&antes=2','?pagina=1','?antes=01','?antes=1&x=2']){const f=fixture();assert.equal((await f.own.GET(get(base+query))).status,400);assert.equal(f.calls.length,0)}
})
test('own message and read enforce exact fields, session-derived actor/recipient, text bounds and normalized plain text',async()=>{
 const f=fixture(),r=await f.own.POST(post(send));assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});assert.deepEqual(f.calls[0],{name:'guardar_reto_soporte',args:{p_actor:uid,p_session:sid,p_rol:'alumna',p_accion:'mensaje',p_id:null,p_expected:null,p_request:requestId,p_text:'Hola\nNecesito ayuda',p_hasta:null}})
 assert.equal((await f.own.POST(post({accion:'leer',hasta:1}))).status,200);assert.equal(f.calls[1].args.p_hasta,1);assert.equal(f.calls[1].args.p_id,null)
 for(const body of [{...send,id:cid},{...send,owner:admin},{...send,recipient:admin},{...send,autor:'equipo'},{...send,revision:1},{...send,requestId:'invalid'},{...send,texto:' '},{...send,texto:'x'.repeat(2001)},{...send,texto:'Hola\u0001'},{...send,texto:'Hola\ud800'},{accion:'resolver',id:cid,revision:1},{accion:'leer',hasta:1,id:cid},{accion:'leer',hasta:0},{accion:'leer',hasta:1.5},null,[]]){
  const y=fixture();assert.equal((await y.own.POST(post(body))).status,400,JSON.stringify(body));assert.equal(y.calls.length,0)
 }
})
test('admin inbox pagination/count/detail, reply, resolve and ack use active confirmed staff and exact message thread/revision',async()=>{
 const f=fixture({role:'admin'}),lst=await f.staff.GET(get(adminBase));assert.deepEqual(await lst.json(),{estado:'lista',conversaciones:list.conversaciones,total:1,pendientes:1,sinLeer:1,pagina:1,tamano:50});assert.deepEqual(f.calls[0],{name:'leer_reto_soporte_admin',args:{p_actor:admin,p_session:sid,p_antes:null,p_id:null,p_pagina:1}})
 const d=await f.staff.GET(get(adminBase+'?id='+cid));assert.deepEqual(await d.json(),{estado:'lista',conversacion:detailAdmin});assert.equal(f.calls[1].args.p_id,cid);assert.equal(f.authCalls.includes('reto'),false)
 const reply={accion:'mensaje',id:cid,revision:1,requestId,texto:'Respuesta de Flor'};assert.equal((await f.staff.POST(post(reply,adminBase))).status,200);assert.deepEqual(f.calls[2].args,{p_actor:admin,p_session:sid,p_rol:'admin',p_accion:'mensaje',p_id:cid,p_expected:1,p_request:requestId,p_text:'Respuesta de Flor',p_hasta:null})
 assert.equal((await f.staff.POST(post({accion:'resolver',id:cid,revision:2},adminBase))).status,200);assert.equal(f.calls[3].args.p_expected,2)
 assert.equal((await f.staff.POST(post({accion:'leer',id:cid,hasta:1},adminBase))).status,200);assert.equal(f.calls[4].args.p_hasta,1)
 const page=fixture({role:'admin',data:{...list,total:51,pagina:2,conversaciones:[...list.conversaciones]}});assert.equal((await page.staff.GET(get(adminBase+'?pagina=2'))).status,200);assert.equal(page.calls[0].args.p_pagina,2)
 for(const body of [{...reply,owner:uid},{...reply,revision:0},{...reply,id:'bad'},{...reply,recipient:uid},{accion:'resolver',id:cid,revision:2,texto:'x'},{accion:'leer',id:cid,hasta:2,revision:2},send]){const y=fixture({role:'admin'});assert.equal((await y.staff.POST(post(body,adminBase))).status,400);assert.equal(y.calls.length,0)}
 for(const q of ['?pagina=10001','?pagina=1&id='+cid,'?id=bad','?id='+cid+'&id='+cid,'?antes=2']){const y=fixture({role:'admin'});assert.equal((await y.staff.GET(get(adminBase+q))).status,400);assert.equal(y.calls.length,0)}
})
test('malformed or broader database projection fails closed rather than disclosing actor, owner IDs, contact or unexpected message',async()=>{
 for(const bad of [{...detail,nombre:'Alumna Uno'},{...detail,owner_id:uid},{...detail,mensajes:[{...message,actor_id:uid}]},{...detail,mensajes:[{...message,request_id:requestId}]},{...detail,mensajes:[{...message,seq:2}]},{...detail,revision:0},{...detail,hayMasAntiguos:true}]){const f=fixture({data:{status:'ok',conversacion:bad}}),result=await f.own.GET(get());assert.equal(result.status,503);assert.doesNotMatch(await result.text(),new RegExp(uid+'|Alumna Uno|'+requestId))}
 const mismatch=fixture({role:'admin',data:{status:'ok',conversacion:{...detailAdmin,id:uid}}});assert.equal((await mismatch.staff.GET(get(adminBase+'?id='+cid))).status,503)
 for(const [s,code] of [['denied',403],['invalid',400],['not_found',404],['conflict',409],['rate',429],['unknown',503]]){const f=fixture({data:{status:s}});assert.equal((await f.own.POST(post(send))).status,code)}
})
test('same-origin JSON bounded mutations only; responses anonymous/cache private and no broadcast or external upload service',async()=>{
 for(const [request,status] of [[post(send,base,{origin:'https://evil.invalid'}),403],[post(send,base+'?x=1'),403],[post(send,base,{'content-type':'text/plain'}),415],[post('{invalid'),400],[post('x'.repeat(12001)),413],[new Request(base,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(send)}),403]]){
  const f=fixture(),r=await f.own.POST(request);assert.equal(r.status,status);assert.match(r.headers.get('cache-control'),/private, no-store/);assert.equal(f.calls.length,0)
 }
 for(const file of ['src/lib/reto-support-server.ts','src/lib/reto-support-http.ts'])assert.doesNotMatch(read(file),/avisos_email|webpush|sendEmail|fetch\(['"]https:|console\./)
})

const summaryBase=adminBase+'/resumen',counts={status:'ok',mensajesSinLeer:3,conversacionesSinLeer:1,pendientes:1,totalMensajesAlumna:5}
test('staff-only count endpoint reuses verified actual session, returns exact unread message quantity and no body or identity',async()=>{
 const f=fixture({role:'admin'}),r=await f.count.GET(get(summaryBase));assert.equal(r.status,200);assert.deepEqual(await r.json(),{estado:'lista',mensajesSinLeer:3,conversacionesSinLeer:1,pendientes:1,totalMensajesAlumna:5});assert.deepEqual(f.calls,[{name:'resumen_reto_soporte_notificaciones',args:{p_actor:admin,p_session:sid}}]);assert.match(r.headers.get('cache-control'),/private, no-store/);assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(f.count.POST,undefined)
 for(const options of [{role:'alumna'},{role:'admin',inactive:true},{role:'admin',unconfirmed:true},{role:'admin',anonymous:true},{role:'admin',claimSubject:uid},{role:'admin',session:'bad'},{role:'admin',env:{}},{role:'admin',noUser:true},{role:'admin',noAdminConfig:true}]){const x=fixture(options),res=await x.count.GET(get(summaryBase));assert.notEqual(res.status,200);assert.equal(x.calls.length,0);assert.match(res.headers.get('cache-control'),/private, no-store/)}
 for(const suffix of ['?id='+cid,'?owner='+uid,'?pagina=1','?x=']){const x=fixture({role:'admin'});assert.equal((await x.count.GET(get(summaryBase+suffix))).status,400);assert.equal(x.calls.length,0)}
})
test('notification count DTO fails closed on broader content, invalid counts, DB failure and expired session; zero is explicit',async()=>{
 for(const data of [{...counts,texto:'private'},{...counts,ownerId:uid},{...counts,id:cid},{...counts,mensajesSinLeer:-1},{...counts,mensajesSinLeer:7},{...counts,conversacionesSinLeer:4},{...counts,pendientes:7},{...counts,totalMensajesAlumna:2.5},{...counts,totalMensajesAlumna:Number.MAX_SAFE_INTEGER+1},{...counts,mensajesSinLeer:'3'}]){const x=fixture({role:'admin',data}),r=await x.count.GET(get(summaryBase));assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private|11111111|44444444/)}
 const denied=fixture({role:'admin',data:{status:'denied'}});assert.equal((await denied.count.GET(get(summaryBase))).status,403)
 const error=fixture({role:'admin',rpcError:{message:'private'}});assert.equal((await error.count.GET(get(summaryBase))).status,503)
 const zero=fixture({role:'admin',data:{status:'ok',mensajesSinLeer:0,conversacionesSinLeer:0,pendientes:0,totalMensajesAlumna:0}});assert.deepEqual(await (await zero.count.GET(get(summaryBase))).json(),{estado:'lista',mensajesSinLeer:0,conversacionesSinLeer:0,pendientes:0,totalMensajesAlumna:0})
})
test('image-only or captioned exact private message, multipart bounded/origin checks, no public storage link',async()=>{
 const f=fixture(),form=(payload={accion:'mensaje',requestId,texto:''},modify)=>{const x=new FormData();x.append('payload',JSON.stringify(payload));x.append('adjunto',new Blob([new Uint8Array([1,2,3])],{type:'image/png'}),'captura.png');modify?.(x);return x}
 const sendImage=(f,body,origin='https://app.example.invalid')=>f.own.POST(new Request(base,{method:'POST',headers:{origin},body}))
 let r=await sendImage(f,form());assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].k,f.key);assert.equal(f.uploads[0].o.upsert,false);assert.equal(f.uploads[0].o.contentType,'image/webp');assert.deepEqual(f.calls.map(x=>x.name),['preparar_reto_soporte_adjunto','guardar_reto_soporte_v2']);assert.equal(f.calls[1].args.p_text,'');assert.equal(f.calls[1].args.p_digest,f.hash);assert.equal(f.calls[1].args.p_id,null)
 for(const bad of [form(undefined,x=>x.append('payload','x')),form(undefined,x=>x.append('owner',uid)),form({accion:'leer',hasta:1}),form({accion:'mensaje',requestId,texto:'',id:cid})]){
  const g=fixture();assert.equal((await sendImage(g,bad)).status,400);assert.equal(g.calls.length,0);assert.equal(g.uploads.length,0)
 }
 const wrongOrigin=fixture();assert.equal((await sendImage(wrongOrigin,form(),'https://evil.invalid')).status,403);assert.equal(wrongOrigin.uploads.length,0)
 for(const opts of [{unconfirmed:true},{role:'admin'},{reto:'revocada'},{invalidBytes:true},{data:{status:'conflict'}}]){
  const g=fixture(opts);assert.notEqual((await sendImage(g,form())).status,200);assert.equal(g.uploads.length,0)
 }
 const retry=fixture({uploadError:{statusCode:'409'}});assert.equal((await sendImage(retry,form())).status,200);assert.equal(retry.downloads.length,1)
 const badRetry=fixture({uploadError:{statusCode:'409'},badImageBytes:true});assert.equal((await sendImage(badRetry,form())).status,409)
 const staff=fixture({role:'admin'}),staffReq=new Request(adminBase,{method:'POST',headers:{origin:'https://app.example.invalid'},body:form({accion:'mensaje',id:cid,revision:1,requestId,texto:'Mirá esto'})})
 assert.equal((await staff.staff.POST(staffReq)).status,200);assert.equal(staff.calls[1].args.p_id,cid);assert.equal(staff.calls[1].args.p_expected,1)
})
test('attachment message DTO accepts only normalized availability metadata; exact private relay and same session',async()=>{
 const imageMsg={...message,texto:'',adjunto:{tipo:'imagen',mime:'image/webp'}},withAttachment={...detail,mensajes:[imageMsg]}
 const a=fixture({data:{status:'ok',conversacion:withAttachment}});const read=await a.own.GET(get());assert.equal(read.status,200);assert.deepEqual((await read.json()).conversacion,withAttachment)
 for(const bad of [{...imageMsg,adjunto:{tipo:'imagen',mime:'image/webp',url:'https://bad.invalid'}},{...imageMsg,adjunto:{tipo:'imagen',mime:'image/png'}},{...imageMsg,adjunto:null},{...imageMsg,adjunto:{tipo:'imagen',mime:'image/webp',key:'private'}},{...imageMsg,actor_id:uid}]){
  const g=fixture({data:{status:'ok',conversacion:{...detail,mensajes:[bad]}}});assert.equal((await g.own.GET(get())).status,503)
 }
 for(const [role,adminMode] of [['alumna',false],['admin',true]]){
  const f=fixture({role}),r=await f.http.rutaSoporteAdjunto(get(base+'/'+cid+'/1/adjunto'),adminMode,{id:cid,seq:'1'});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');assert.equal(r.headers.get('cache-control'),'private, no-store, max-age=0');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await r.arrayBuffer()),f.image);assert.deepEqual(f.calls.map(x=>x.name),['leer_reto_soporte_adjunto','leer_reto_soporte_adjunto'])
  assert.equal(f.calls[0].args.p_id,cid);assert.equal(f.calls[0].args.p_seq,1)
 }
 for(const opts of [{role:'admin'},{reto:'revocada'},{badImageBytes:true},{data:{status:'not_found'}},{data:{status:'ok',key:'bad'}}]){const f=fixture(opts);assert.notEqual((await f.server.abrirSoporteAdjunto(false,cid,1)).status,200)}
 const noQuery=fixture();assert.equal((await noQuery.http.rutaSoporteAdjunto(get(base+'?secret=1'),false,{id:cid,seq:'1'})).status,404);assert.equal(noQuery.calls.length,0)
})
