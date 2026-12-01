const {PGlite}=await import(process.env.PGLITE_ENTRY??'@electric-sql/pglite')
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL('../supabase/',import.meta.url)
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create table public.perfiles(id uuid primary key,rol text,estado text);
grant select on public.perfiles to service_role;
alter default privileges grant all on tables to anon,authenticated,service_role;`)
await db.exec('begin;'+fs.readFileSync(new URL('module-access-calendar-proposed.sql',root),'utf8')+'commit;')
const admin='00000000-0000-4000-8000-000000000001',student='00000000-0000-4000-8000-000000000002'
await db.query("insert into perfiles values($1,'admin','activa'),($2,'alumna','activa')",[admin,student])
const call=async(v,a,on,actor=admin)=>(await db.query('select guardar_acceso_modulo_calendario($1,$2,$3,$4) as result',[actor,v,a,on])).rows[0].result
await db.exec('set role service_role')
assert.equal(await call(0,'academy',false),'saved');assert.equal(await call(1,'gratuito',true),'saved')
const before=(await db.query('select * from module_access_settings')).rows[0]
await db.exec('reset role')
await db.exec('begin;'+fs.readFileSync(new URL('module-access-calendar-affiliates-proposed.sql',root),'utf8')+'commit;')
await db.exec('set role service_role')
const {calendar_afiliadas,...after}=(await db.query('select * from module_access_settings')).rows[0]
assert.equal(calendar_afiliadas,false);assert.deepEqual(after,before)
assert.equal(await call(2,'afiliadas',true,student),'denied')
assert.equal(await call(2,'afiliadas',true),'saved')
assert.equal(await call(2,'afiliadas',false),'conflict')
let version=3
for(const a of ['academy','desafio','farmasi','reto_diciembre','gratuito','afiliadas'])assert.equal(await call(version++,a,false),'saved')
const final=(await db.query('select * from module_access_settings')).rows[0]
for(const k of ['academy','desafio','farmasi','reto_diciembre','gratuito','afiliadas'])assert.equal(final['calendar_'+k],false)
await db.exec('reset role')
for(const role of ['anon','authenticated']) {
 const r=(await db.query("select has_table_privilege($1,'module_access_settings','SELECT') as read,has_function_privilege($1,'guardar_acceso_modulo_calendario(uuid,integer,text,boolean)','EXECUTE') as call",[role])).rows[0]
 assert.deepEqual(r,{read:false,call:false})
}
const acl=(await db.query("select has_table_privilege('service_role','module_access_settings','DELETE') as del,has_table_privilege('service_role','module_access_settings','TRUNCATE') as trunc")).rows[0];assert.deepEqual(acl,{del:false,trunc:false})
console.log('PASS: exact isolated PG addon, old singleton/version/values untouched, all 6 cells CAS and least grants')
await db.close()
