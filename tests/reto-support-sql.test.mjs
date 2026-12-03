import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),ts=require('typescript')
const dir=path.dirname(fileURLToPath(import.meta.url)),modulePath=process.env.SOCIAS_PGLITE_MODULE
const PGlite=modulePath?(await import(pathToFileURL(modulePath).href)).PGlite:null
const skip=!PGlite?'Set SOCIAS_PGLITE_MODULE to verified local PGlite':false
const ids=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const own=ids(1),other=ids(2),admin=ids(3),incomplete=ids(4),revoked=ids(5),inactive=ids(6),unconfirmed=ids(7),version=ids(50)
const session=n=>ids(100+n),req=n=>ids(200+n)
const migration=await fs.readFile(path.join(dir,'../supabase/migrations/20261203112849_reto_private_support.sql'),'utf8')
const dto={exports:{}};new Function('module','exports',ts.transpileModule(await fs.readFile(path.join(dir,'../src/lib/reto-support.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(dto,dto.exports)
async function add(db,n,name,role='alumna',state='activa',cohort='pendiente',complete=true,confirmed=true){
 const id=ids(n);await db.query('insert into public.perfiles values($1,$2,$3,$4)',[id,name,role,state]);await db.query('insert into auth.users values($1,$2,case when $3 then now() else null end,false,null)',[id,`fixture${n}@example.invalid`,confirmed]);await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[session(n),id])
 if(role!=='admin'){await db.query('insert into public.reto_diciembre_membresias values($1,$2)',[id,cohort]);await db.query("insert into public.reto_encuesta_respuestas values($1,'reto-diciembre-2026',$2,1,case when $3 then now() else null end)",[id,version,complete])}
}
async function fixture(fn){const db=new PGlite();await db.waitReady;try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);create table public.perfiles(id uuid primary key,nombre text,rol text,estado text);create table public.reto_diciembre_membresias(usuaria_id uuid primary key,estado text);create table public.reto_encuesta_versiones(id uuid primary key,version integer,edicion text,estado text);create table public.reto_encuesta_respuestas(usuaria_id uuid primary key,edicion text,version_id uuid,version integer,completado_at timestamptz);`)
 await db.query("insert into public.reto_encuesta_versiones values($1,1,'reto-diciembre-2026','publicada')",[version]);await add(db,1,'Alumna Uno');await add(db,2,'Alumna Dos','alumna','activa','aprobada');await add(db,3,'Equipo','admin');await add(db,4,'Encuesta incompleta','alumna','activa','pendiente',false);await add(db,5,'Revocada','alumna','activa','revocada');await add(db,6,'Inactiva','alumna','pausada');await add(db,7,'No confirmada','alumna','activa','pendiente',true,false)
 await db.exec(migration);await db.exec(migration);await fn(db)
 }finally{await db.close()}}
async function svc(db,sql,args){await db.exec('set role service_role');try{return (await db.query(sql,args)).rows[0]?.r}finally{await db.exec('reset role')}}
const student=(db,actor=own,sess=session(1),antes=null)=>svc(db,'select public.leer_reto_soporte_propio($1,$2,$3) r',[actor,sess,antes])
const staff=(db,id=null,pagina=1,antes=null,actor=admin,sess=session(3))=>svc(db,'select public.leer_reto_soporte_admin($1,$2,$3,$4,$5) r',[actor,sess,id,pagina,antes])
const send=(db,{actor=own,sess=session(1),role='alumna',accion='mensaje',id=null,revision=null,request=req(1),texto='Necesito ayuda',hasta=null}={})=>svc(db,'select public.guardar_reto_soporte($1,$2,$3,$4,$5,$6,$7,$8,$9) r',[actor,sess,role,accion,id,revision,request,texto,hasta])
const reply=(db,id,revision,request=req(2),texto='Hola, te ayudo.')=>send(db,{actor:admin,sess:session(3),role:'admin',id,revision,request,texto})
const ack=(db,role,hasta,id=null)=>send(db,{actor:role==='admin'?admin:own,sess:role==='admin'?session(3):session(1),role,accion:'leer',id,hasta,request:null,texto:null})
const resolve=(db,id,revision)=>send(db,{actor:admin,sess:session(3),role:'admin',accion:'resolver',id,revision,request:null,texto:null})
const status=r=>r.status

test('private support migration restricts every raw table and helper; role, confirmation, survey, membership and actual session are mandatory',{skip},async()=>fixture(async db=>{
 for(const role of ['anon','authenticated','service_role'])for(const table of ['reto_soporte_conversaciones','reto_soporte_mensajes'])for(const verb of ['select','insert','update','delete'])assert.equal((await db.query('select has_table_privilege($1,$2,$3) r',[role,'public.'+table,verb])).rows[0].r,false)
 for(const role of ['anon','authenticated','service_role'])for(const fn of ['reto_soporte_perfil_activo(uuid,text)','reto_soporte_inscripta(uuid)','reto_soporte_actor(uuid,uuid,text)','reto_soporte_resumen(uuid,text)','reto_soporte_detalle(uuid,text,integer)'])assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') r',[role,'public.'+fn])).rows[0].r,false)
 for(const table of ['reto_soporte_conversaciones','reto_soporte_mensajes'])assert.equal((await db.query("select relrowsecurity r from pg_class where oid=$1::regclass",['public.'+table])).rows[0].r,true)
 for(const fn of ['leer_reto_soporte_propio(uuid,uuid,integer)','leer_reto_soporte_admin(uuid,uuid,uuid,integer,integer)','guardar_reto_soporte(uuid,uuid,text,text,uuid,integer,uuid,text,integer)'])for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') r',[role,'public.'+fn])).rows[0].r,role==='service_role')
 assert.deepEqual(await student(db),{status:'ok',conversacion:null});assert.deepEqual(await student(db,other,session(2)),{status:'ok',conversacion:null})
 for(const [actor,sess] of [[own,session(2)],[admin,session(3)],[incomplete,session(4)],[revoked,session(5)],[inactive,session(6)],[unconfirmed,session(7)]]){
  assert.equal(status(await student(db,actor,sess)),'denied');assert.equal(status(await send(db,{actor,sess})),'denied')
 }
 assert.equal(status(await staff(db,null,1,null,own,session(1))),'denied');assert.equal(status(await staff(db,null,1,null,admin,session(1))),'denied')
 await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1",[session(1)]);assert.equal(status(await student(db)),'denied')
 await db.query("update auth.sessions set not_after=now()+interval '1 day' where id=$1",[session(1)]);await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1",[own]);assert.equal(status(await student(db)),'denied')
 await db.query("update auth.users set banned_until=null where id=$1",[own]);await db.query("update public.reto_encuesta_versiones set estado='borrador' where id=$1",[version]);assert.equal(status(await student(db)),'denied')
 assert.equal((await db.query('select count(*)::int r from public.reto_soporte_mensajes')).rows[0].r,0)
}))

test('one immutable thread, exact owner visibility, non-duplicating messages, admin CAS, read watermarks and reopening',{skip},async()=>fixture(async db=>{
 assert.equal(status(await send(db)),'ok');assert.equal(status(await send(db)),'ok');assert.equal(status(await send(db,{texto:'Texto distinto'})),'conflict')
 const initial=(await student(db)).conversacion,id=initial.id;assert.deepEqual(Object.keys(initial).sort(),['actualizadoAt','estado','hayMasAntiguos','id','mensajes','revision','sinLeer','ultimoSeq']);assert.equal(initial.revision,1);assert.equal(initial.ultimoSeq,1);assert.equal(initial.sinLeer,0);assert.equal(initial.estado,'pendiente');assert.equal(initial.mensajes.length,1);assert.deepEqual(Object.keys(initial.mensajes[0]).sort(),['autor','creadoAt','seq','texto']);assert.equal(initial.mensajes[0].autor,'alumna');assert.deepEqual(dto.exports.leerConversacionSoporte(initial,false),initial)
 assert.equal(status(await send(db,{actor:other,sess:session(2),request:req(1),texto:'Consulta ajena'})),'ok');const ownOther=(await student(db,other,session(2))).conversacion;assert.notEqual(ownOther.id,id);assert.doesNotMatch(JSON.stringify(ownOther),/Necesito ayuda|Alumna Uno/);assert.doesNotMatch(JSON.stringify(initial),/example\.invalid|actor_id|request_id|Alumna Uno/)
 for(const p of [{id:ownOther.id},{revision:1},{accion:'resolver'}])assert.equal(status(await send(db,p)),'invalid')
 const list=await staff(db);assert.equal(list.total,2);assert.equal(list.pendientes,2);assert.equal(list.sinLeer,2);assert.equal(list.tamano,50);assert.equal(dto.exports.leerListaSoporteAdmin(list,1).total,2)
 const one=(await staff(db,id)).conversacion;assert.equal(one.nombre,'Alumna Uno');assert.deepEqual(dto.exports.leerConversacionSoporte(one,true),one);assert.equal(one.sinLeer,1);assert.equal((await staff(db,id)).conversacion.sinLeer,1,'GET never marks read')
 assert.equal(status(await ack(db,'admin',2,id)),'conflict');assert.equal(status(await ack(db,'admin',1,id)),'ok');assert.equal((await staff(db,id)).conversacion.sinLeer,0);assert.equal((await staff(db)).sinLeer,1)
 assert.equal(status(await reply(db,id,2)),'conflict');assert.equal(status(await reply(db,id,1)),'ok');assert.equal(status(await reply(db,id,1)),'ok','same request survives stale retry');assert.equal(status(await reply(db,id,2,req(2),'Otra respuesta')),'conflict');assert.equal(status(await reply(db,ownOther.id,1,req(2))),'conflict')
 const answered=(await student(db)).conversacion;assert.equal(answered.estado,'respondida');assert.equal(answered.revision,2);assert.equal(answered.sinLeer,1);assert.equal(answered.mensajes[1].autor,'equipo');assert.equal((await student(db)).conversacion.sinLeer,1)
 assert.equal(status(await ack(db,'alumna',3)),'conflict');assert.equal(status(await ack(db,'alumna',2)),'ok');assert.equal((await student(db)).conversacion.sinLeer,0);assert.equal(status(await ack(db,'alumna',1)),'ok');assert.equal((await student(db)).conversacion.sinLeer,0)
 assert.equal(status(await resolve(db,id,1)),'conflict');assert.equal(status(await resolve(db,id,2)),'ok');assert.equal((await student(db)).conversacion.estado,'resuelta');assert.equal((await student(db)).conversacion.revision,3)
 assert.equal(status(await send(db,{request:req(3),texto:'Otra duda\nEn otro momento'})),'ok');assert.equal((await student(db)).conversacion.estado,'pendiente');assert.equal((await student(db)).conversacion.ultimoSeq,3);assert.equal((await staff(db,id)).conversacion.sinLeer,1)
 await db.query("update public.reto_diciembre_membresias set estado='revocada' where usuaria_id=$1",[own]);assert.equal(status(await student(db)),'denied');assert.equal((await staff(db,id)).conversacion.nombre,'Alumna Uno');assert.equal(status(await reply(db,id,4,req(4))),'denied');assert.equal(status(await resolve(db,id,4)),'ok')
 assert.equal((await db.query('select count(*)::int r from public.reto_soporte_conversaciones')).rows[0].r,2);assert.equal((await db.query('select count(*)::int r from public.reto_soporte_mensajes')).rows[0].r,4)
}))

test('rate, safe plain text, bounded message pages and list page totals',{skip},async()=>fixture(async db=>{
 for(const text of ['', '  ', '\n\n', 'x'.repeat(2001),'abc\rdef','abc\u0001def',' abc ','\nabc','abc\t'])assert.equal(status(await send(db,{texto:text})),'invalid',JSON.stringify(text))
 for(let i=0;i<5;i++)assert.equal(status(await send(db,{request:req(10+i),texto:'Mensaje '+i})),'ok')
 assert.equal(status(await send(db,{request:req(99)})),'rate');assert.equal(status(await send(db,{request:req(10),texto:'Mensaje 0'})),'ok')
 const cid=(await student(db)).conversacion.id
 // Advance only the synthetic fixture history to exercise multiple pages.
 for(let i=5;i<53;i++){
  if(i%5===0)await db.query("update public.reto_soporte_mensajes set creado_at=now()-interval '2 days' where conversacion_id=$1",[cid])
  assert.equal(status(await send(db,{request:req(10+i),texto:'Mensaje '+i})),'ok')
 }
 const latest=(await student(db)).conversacion;assert.equal(latest.ultimoSeq,53);assert.equal(latest.mensajes.length,50);assert.equal(latest.mensajes[0].seq,4);assert.equal(latest.mensajes.at(-1).seq,53);assert.equal(latest.hayMasAntiguos,true)
 const past=(await student(db,own,session(1),4)).conversacion;assert.deepEqual(past.mensajes.map(x=>x.seq),[1,2,3]);assert.equal(past.hayMasAntiguos,false);assert.equal((await staff(db,cid,1,4)).conversacion.mensajes.length,3)
 assert.equal(status(await student(db,own,session(1),0)),'invalid');assert.equal(status(await staff(db,null,0)),'invalid');assert.equal(status(await staff(db,null,1,3)),'invalid');assert.equal(status(await staff(db,ids(99))),'not_found')
 for(let n=8;n<59;n++){await add(db,n,'Alumna '+n);assert.equal(status(await send(db,{actor:ids(n),sess:session(n),request:req(1)})),'ok')}
 const page1=await staff(db),page2=await staff(db,null,2);assert.equal(page1.total,52);assert.equal(page1.conversaciones.length,50);assert.equal(page2.total,52);assert.equal(page2.conversaciones.length,2);assert.equal(new Set([...page1.conversaciones,...page2.conversaciones].map(x=>x.id)).size,52)
}))

const notificationMigration=await fs.readFile(path.join(dir,'../supabase/migrations/20261203115643_reto_support_notification_summary.sql'),'utf8')
const notificationCounts=(db,actor=admin,sess=session(3))=>svc(db,'select public.resumen_reto_soporte_notificaciones($1,$2) r',[actor,sess])
const expectedCounts=(mensajesSinLeer,conversacionesSinLeer,pendientes,totalMensajesAlumna)=>({status:'ok',mensajesSinLeer,conversacionesSinLeer,pendientes,totalMensajesAlumna})
test('in-app staff notification counts every immutable student send, retry never duplicates and only explicit team read clears observed seq',{skip},async()=>fixture(async db=>{
 await db.exec(notificationMigration);await db.exec(notificationMigration)
 for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,'public.resumen_reto_soporte_notificaciones(uuid,uuid)','execute') r",[role])).rows[0].r,role==='service_role')
 for(const table of ['reto_soporte_conversaciones','reto_soporte_mensajes'])for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query('select has_table_privilege($1,$2,$3) r',[role,'public.'+table,'select'])).rows[0].r,false)
 assert.deepEqual(await notificationCounts(db),expectedCounts(0,0,0,0));assert.deepEqual(await notificationCounts(db,own,session(1)),{status:'denied'});assert.deepEqual(await notificationCounts(db,admin,session(1)),{status:'denied'})
 assert.equal(status(await send(db,{request:req(10),texto:'Primera pregunta'})),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,1))
 assert.equal(status(await send(db,{request:req(11),texto:'Segunda pregunta'})),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,1,2))
 assert.equal(status(await send(db,{request:req(11),texto:'Segunda pregunta'})),'ok');assert.equal(status(await send(db,{request:req(11),texto:'Texto cambiado'})),'conflict');assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,1,2))
 const id=(await student(db)).conversacion.id;assert.equal((await staff(db,id)).conversacion.mensajes.length,2);assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,1,2))
 assert.equal(status(await ack(db,'alumna',2)),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,1,2),'student read does not clear staff alerts')
 assert.equal(status(await ack(db,'admin',1,id)),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,2))
 // Net unread can stay equal while one new message arrives and team reads an older one.
 assert.equal(status(await send(db,{request:req(12),texto:'Tercera pregunta'})),'ok');assert.equal(status(await ack(db,'admin',2,id)),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,3))
 assert.equal(status(await reply(db,id,3,req(13),'Respuesta privada')),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,0,3),'staff response does not create a student notification')
 assert.equal(status(await ack(db,'admin',4,id)),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(0,0,0,3))
 assert.equal(status(await send(db,{actor:other,sess:session(2),request:req(20),texto:'Otra alumna'})),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,4))
 assert.equal(status(await resolve(db,id,4)),'ok');assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,4))
 const retained=await notificationCounts(db);assert.deepEqual(Object.keys(retained).sort(),['conversacionesSinLeer','mensajesSinLeer','pendientes','status','totalMensajesAlumna']);assert.doesNotMatch(JSON.stringify(retained),/pregunta|Alumna Uno|example\.invalid/)
 await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1",[session(3)]);assert.deepEqual(await notificationCounts(db),{status:'denied'})
 // Explicit deletion of a synthetic profile cascades its private support data; no orphan alert retained.
 await db.query("update auth.sessions set not_after=now()+interval '1 day' where id=$1",[session(3)]);await db.query('delete from public.perfiles where id=$1',[own]);assert.deepEqual(await notificationCounts(db),expectedCounts(1,1,1,1))
}))

const attachmentMigration=await fs.readFile(path.join(dir,'../supabase/migrations/20261203210800_reto_support_private_attachments.sql'),'utf8')
test('private attachment migration preserves text history, exact role/session/thread, image-only CAS/idempotency and existing notification counts',{skip},async()=>fixture(async db=>{
 await db.exec(notificationMigration)
 assert.equal(status(await send(db,{request:req(1),texto:'Texto anterior a la migración'})),'ok')
 const old=(await student(db)).conversacion,id=old.id
 await db.exec('create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));alter table storage.objects enable row level security')
 await db.exec(attachmentMigration)
 assert.deepEqual((await student(db)).conversacion,old)
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_table_privilege($1,'public.reto_soporte_adjuntos','select') r",[role])).rows[0].r,false)
  for(const fn of ['preparar_reto_soporte_adjunto(uuid,uuid,text,uuid,integer,uuid,text,text)','guardar_reto_soporte_v2(uuid,uuid,text,text,uuid,integer,uuid,text,integer,text,text)','leer_reto_soporte_propio_v2(uuid,uuid,integer)','leer_reto_soporte_admin_v2(uuid,uuid,uuid,integer,integer)','leer_reto_soporte_adjunto(uuid,uuid,text,uuid,integer)'])assert.equal((await db.query("select has_function_privilege($1,$2,'execute') r",[role,'public.'+fn])).rows[0].r,role==='service_role')
 }
 assert.equal((await db.query("select public r from storage.buckets where id='reto-soporte-adjuntos'")).rows[0].r,false)
 assert.equal((await db.query("select relrowsecurity r from pg_class where oid='public.reto_soporte_adjuntos'::regclass")).rows[0].r,true)
 const digest='a'.repeat(64),request=req(2),key=own+'/'+request+'/'+digest+'.webp'
 const pre=(actor=own,sess=session(1),role='alumna',cid=null,rev=null,rid=request,text='',hash=digest)=>svc(db,'select public.preparar_reto_soporte_adjunto($1,$2,$3,$4,$5,$6,$7,$8) r',[actor,sess,role,cid,rev,rid,text,hash])
 const image=(actor=own,sess=session(1),role='alumna',cid=null,rev=null,rid=request,text='',hash=digest,k=key)=>svc(db,'select public.guardar_reto_soporte_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',[actor,sess,role,'mensaje',cid,rev,rid,text,null,hash,k])
 const getImage=(actor=own,sess=session(1),role='alumna',cid=id,seq=2)=>svc(db,'select public.leer_reto_soporte_adjunto($1,$2,$3,$4,$5) r',[actor,sess,role,cid,seq])
 const ownV2=()=>svc(db,'select public.leer_reto_soporte_propio_v2($1,$2,null) r',[own,session(1)])
 assert.equal(status(await pre()),'ok');assert.equal(status(await pre(other,session(1))),'denied')
 assert.equal(status(await image()),'invalid','storage object required')
 await db.query("insert into storage.objects values('reto-soporte-adjuntos',$1)",[key])
 assert.equal(status(await image()),'ok');assert.equal(status(await image()),'ok');assert.equal(status(await image(own,session(1),'alumna',null,null,request,'changed')),'conflict')
 assert.equal(status(await send(db,{request,texto:'Texto distinto'})),'conflict','old JSON cannot acknowledge image request')
 const r=(await ownV2()).conversacion
 assert.equal(r.ultimoSeq,2);assert.equal(r.mensajes[0].texto,old.mensajes[0].texto);assert.deepEqual(r.mensajes[1].adjunto,{tipo:'imagen',mime:'image/webp'});assert.equal(r.mensajes[1].texto,'')
 assert.deepEqual(dto.exports.leerConversacionSoporte(r,false),r);assert.doesNotMatch(JSON.stringify(r),/proof_key|digest|actor_id|request_id|\.webp/)
 assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,1,2),'one image counts as one message; retry did not duplicate')
 assert.equal(status(await getImage(other,session(2))),'not_found');assert.equal(status(await getImage(own,session(2))),'denied');assert.equal(status(await getImage(own,session(1),'alumna',id,1)),'not_found')
 assert.equal((await getImage()).key,key);assert.equal((await getImage(admin,session(3),'admin')).key,key)
 const staffDigest='b'.repeat(64),staffReq=req(3),staffKey=admin+'/'+staffReq+'/'+staffDigest+'.webp'
 await db.query("insert into storage.objects values('reto-soporte-adjuntos',$1)",[staffKey])
 assert.equal(status(await pre(admin,session(3),'admin',id,1,staffReq,'Mirá la imagen',staffDigest)),'conflict')
 assert.equal(status(await pre(admin,session(3),'admin',id,2,staffReq,'Mirá la imagen',staffDigest)),'ok')
 assert.equal(status(await image(admin,session(3),'admin',id,2,staffReq,'Mirá la imagen',staffDigest,staffKey)),'ok')
 assert.equal(status(await image(admin,session(3),'admin',id,2,staffReq,'Mirá la imagen',staffDigest,staffKey)),'ok')
 const staffDetail=await svc(db,'select public.leer_reto_soporte_admin_v2($1,$2,$3,1,null) r',[admin,session(3),id])
 assert.equal(staffDetail.conversacion.mensajes[2].adjunto.tipo,'imagen')
 assert.equal((await getImage(own,session(1),'alumna',id,3)).key,staffKey)
 assert.equal((await db.query('select count(*)::int r from public.reto_soporte_adjuntos')).rows[0].r,2)
 assert.deepEqual(await notificationCounts(db),expectedCounts(2,1,0,2),'staff image is not a student notification')
 await db.query("update public.reto_diciembre_membresias set estado='revocada' where usuaria_id=$1",[own])
 assert.equal(status(await getImage()),'denied');assert.equal(status(await getImage(admin,session(3),'admin')),'ok')
 await db.query('delete from public.perfiles where id=$1',[own]);assert.equal((await db.query('select count(*)::int r from public.reto_soporte_adjuntos')).rows[0].r,0)
}))
