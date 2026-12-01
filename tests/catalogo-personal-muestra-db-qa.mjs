// Isolated synthetic PGlite. No production connectivity.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {PGlite}=await import(process.env.PGLITE_ENTRY??'@electric-sql/pglite')
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.user',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select '{"is_anonymous":false}'::jsonb$$;grant usage on schema auth to authenticated;
create table perfiles(id uuid primary key,estado text,rol text,tipo_usuario text,desafio_socias_habilitada boolean,desafio_socias_estado text,socias_farmaci_habilitada boolean);
create table accesos_afiliadas(usuaria_id uuid,habilitada boolean);create table reto_diciembre_membresias(usuaria_id uuid,estado text);create table bienvenida_perfiles(usuaria_id uuid,completado_at timestamptz);
grant select on perfiles,accesos_afiliadas,reto_diciembre_membresias,bienvenida_perfiles to service_role;alter default privileges grant all on tables to anon,authenticated,service_role;`)
for(const name of ['catalogo-personal-proposed.sql','catalogo-personal-muestra-proposed.sql'])await db.exec('begin;'+fs.readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8')+'commit;')
const id='00000000-0000-4000-8000-000000000001'
await db.query("insert into perfiles values($1,'activa','alumna','socia',false,null,false)",[id])
await db.exec('set role service_role')
assert.equal((await db.query('select guardar_alias_catalogo_personal($1,$2,true,null) as result',[id,'fixture-muestra'])).rows[0].result,'guardado')
const read=async()=>(await db.query('select consentimiento_publico,muestra_publica,revision_muestra,version_consentimiento_muestra from catalogo_personal_aliases')).rows[0]
const save=async(publica,rev,v=3)=>(await db.query('select guardar_muestra_catalogo_personal($1,$2,$3,$4) as result',[id,publica,rev,v])).rows[0].result
assert.deepEqual(await read(),{consentimiento_publico:true,muestra_publica:false,revision_muestra:1,version_consentimiento_muestra:null})
assert.equal(await save(true,1),'sin_acceso')
await db.exec('reset role')
await db.query('insert into bienvenida_perfiles values($1,now())',[id])
await db.exec('set role service_role')
assert.equal(await save(true,1,2),'conflicto')
assert.equal(await save(true,1),'guardado')
assert.equal(await save(false,1),'conflicto')
assert.deepEqual(await read(),{consentimiento_publico:true,muestra_publica:true,revision_muestra:2,version_consentimiento_muestra:3})
await db.exec('reset role')
await db.query("update perfiles set estado='pausada' where id=$1",[id]);await db.exec('set role service_role')
assert.equal(await save(false,2),'guardado')
assert.equal(await save(true,3),'sin_acceso')
await db.exec('reset role')
for(const role of ['anon','authenticated']){const r=(await db.query("select has_function_privilege($1,'guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE') as call,has_column_privilege($1,'catalogo_personal_aliases','muestra_publica','UPDATE') as upd",[role])).rows[0];assert.deepEqual(r,{call:false,upd:false})}
console.log('PASS: exact display v3 draft isolated PG engine: separate consent, survey/eligibility, stale CAS, withdrawal, ACL')
await db.close()
