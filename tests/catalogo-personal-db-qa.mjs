// Isolated synthetic engine QA only; never connect to production.
// Requires official @electric-sql/pglite 0.3.14 installed in isolated workspace.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {PGlite}=await import(process.env.PGLITE_ENTRY??'@electric-sql/pglite')
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.user',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"is_anonymous":false}'::jsonb$$;
grant usage on schema auth to authenticated;
create table perfiles(id uuid primary key,estado text,rol text,tipo_usuario text,desafio_socias_habilitada boolean,desafio_socias_estado text,socias_farmaci_habilitada boolean);
create table accesos_afiliadas(usuaria_id uuid,habilitada boolean);
create table reto_diciembre_membresias(usuaria_id uuid,estado text);
grant select on perfiles,accesos_afiliadas,reto_diciembre_membresias to service_role;
alter default privileges grant all on tables to anon,authenticated,service_role;`)
await db.exec('begin;'+fs.readFileSync(new URL('../supabase/catalogo-personal-proposed.sql',import.meta.url),'utf8')+'commit;')
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,a=id(1),b=id(2),free=id(3)
for(const [u,type] of [[a,'socia'],[b,'socia'],[free,'gratuito']])await db.query("insert into perfiles values($1,'activa','alumna',$2,false,null,false)",[u,type])
const save=async(u,slug,consent,revision)=>(await db.query('select guardar_alias_catalogo_personal($1,$2,$3,$4) as result',[u,slug,consent,revision])).rows[0].result
const alias=async()=>(await db.query('select slug,owner_id,consentimiento_publico,revision from catalogo_personal_aliases')).rows
await db.exec('set role service_role')
assert.equal(await save(a,'fixture-alias',true,null),'guardado')
assert.equal(await save(b,'fixture-alias',false,null),'no_disponible')
assert.equal(await save(free,'fixture-free',true,null),'sin_acceso')
assert.equal(await save(a,'fixture-alias',false,1),'guardado')
assert.equal(await save(a,'fixture-alias',true,2),'guardado')
assert.equal(await save(a,'fixture-alias',false,1),'conflicto')
assert.equal(await save(a,'fixture-alias',true,1),'conflicto')
assert.deepEqual(await alias(),[{slug:'fixture-alias',owner_id:a,consentimiento_publico:true,revision:3}])
await db.exec('reset role')
await db.query("update perfiles set estado='pausada' where id=$1",[a])
await db.exec('set role service_role')
assert.equal(await save(a,'fixture-alias',false,3),'guardado')
assert.equal(await save(a,'fixture-alias',true,4),'sin_acceso')
await db.exec('reset role')
await db.query('delete from perfiles where id=$1',[a])
await db.exec('set role service_role')
assert.equal(await save(b,'fixture-alias',false,null),'no_disponible')
assert.deepEqual(await alias(),[{slug:'fixture-alias',owner_id:null,consentimiento_publico:false,revision:4}])
await db.exec('reset role')
for(const role of ['anon','authenticated']) {
 const [r]=(await db.query("select has_function_privilege($1,'guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE') as call,has_table_privilege($1,'catalogo_personal_aliases','INSERT') as ins,has_table_privilege($1,'catalogo_personal_aliases','UPDATE') as upd",[role])).rows
 assert.deepEqual(r,{call:false,ins:false,upd:false})
}
console.log('PASS: exact SQL PG engine, monotonic consent revision, stale/no-op rejection, revoked owner withdrawal, tombstone, ACL')
await db.close()
