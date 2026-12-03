import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
export const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
export const seller='biz_wCQ2aqZn3wJXuV',client='app_SyntheticInbox',owner='00000000-0000-4000-8000-000000000081',product='prod_SyntheticInbox',variant='plan_SyntheticInbox',uid='user_SyntheticInbox',affiliate='aff_SyntheticInbox'
export const migrations=['20261202211956_reto_business_revenue_ledger.sql','20261202234321_reto_business_second_test_account.sql','20261203015423_reto_whop_sales_sync.sql','20261203023410_reto_business_exclude_registration_qa.sql','20261203031500_reto_whop_exact_inbox_foundation.sql']
const schema=`
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.perfiles(id uuid primary key,rol text,estado text);
create table public.reto_diciembre_membresias(usuaria_id uuid primary key,estado text);
create table public.whop_single_affiliate_connections(owner_id uuid primary key,state text,seller_id text,whop_user_id text,proof_kind text,affiliate_id text,proof_product_id text,consent_version integer,showcase_revision integer);
create table public.whop_oauth_verified_identities(owner_id uuid primary key,whop_user_id text,issuer text,client_id text,revoked_at timestamptz,verified_at timestamptz,expires_at timestamptz);
create table public.catalogo_personal_aliases(owner_id uuid primary key,muestra_publica boolean,version_consentimiento_muestra integer,slug text,revision_muestra integer);
create table public.reto_encuesta_versiones(id uuid primary key,version integer,edicion text,estado text);
create table public.reto_encuesta_respuestas(usuaria_id uuid primary key,version_id uuid,version integer,edicion text,completado_at timestamptz);
create table public.whop_catalogo_public_snapshot(key text primary key,observed_at timestamptz,items jsonb);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to service_role;
grant select on auth.users,public.perfiles,public.reto_diciembre_membresias,public.whop_single_affiliate_connections,public.whop_oauth_verified_identities,public.catalogo_personal_aliases,public.reto_encuesta_versiones,public.reto_encuesta_respuestas,public.whop_catalogo_public_snapshot,storage.objects to service_role;
`
export async function applyMigration(db,name){await db.exec(await fs.readFile(path.join(repo,'supabase/migrations',name),'utf8'))}
export async function setupInboxFixture(PGlite,{seed=true,quarantineMigration}={}){
 const db=new PGlite() // ephemeral WASM database, no remote connection, no filesystem database
 try{
  await db.exec(schema)
  for(const name of migrations)await applyMigration(db,name)
  if(quarantineMigration)await applyMigration(db,quarantineMigration)
  if(seed)await seedOwner(db)
  return db
 }catch(e){await db.close();throw e}
}
export async function seedOwner(db){
 const survey='00000000-0000-4000-8000-000000000082'
 await db.query("insert into public.perfiles values($1,'alumna','activa')",[owner])
 await db.query("insert into auth.users values($1,'fixture@example.invalid',now(),false,null)",[owner])
 await db.query("insert into public.reto_diciembre_membresias values($1,'aprobada')",[owner])
 await db.query("insert into public.whop_single_affiliate_connections values($1,'revisada',$2,$3,'legacy_affiliate',$4,null,2,1)",[owner,seller,uid,affiliate])
 await db.query("insert into public.whop_oauth_verified_identities values($1,$2,'https://api.whop.com',$3,null,now()-interval '1 day',now()+interval '7 days')",[owner,uid,client])
 await db.query("insert into public.catalogo_personal_aliases values($1,true,3,'synthetic',1)",[owner])
 await db.query("insert into public.reto_encuesta_versiones values($1,1,'reto-diciembre-2026','publicada')",[survey])
 await db.query("insert into public.reto_encuesta_respuestas values($1,$2,1,'reto-diciembre-2026',now())",[owner,survey])
 await db.query("insert into public.whop_catalogo_public_snapshot values('mujerblack',now(),$1::jsonb)",[JSON.stringify([{productId:product,variantId:variant}])])
}
export const one=async(db,sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]??{})[0]
export async function svc(db,sql,params=[]){
 await db.exec('set role service_role')
 try{return await one(db,sql,params)}finally{await db.exec('reset role')}
}
export async function enqueue(db,message,payment,type='payment.succeeded',digest='a'.repeat(64),account=seller){
 return svc(db,"select public.enqueue_reto_whop_inbox_event($1,$2,$3,$4,$5,timezone('UTC',timestamp '2026-12-02 20:00:00'))",[message,account,type,payment,digest])
}
export const claim=(db,limit=3)=>svc(db,'select public.claim_reto_whop_inbox_batch($1)',[limit])
export const finish=(db,lease)=>svc(db,"select public.finish_reto_whop_sales_sync($1,$2::jsonb)",[lease,JSON.stringify({status:'lista',dryRun:false,mode:'live',seen:1,imported:0,wouldImport:0,alreadyImported:0,reviewRequired:0,manualCollision:0,skipped:1})])
export async function cooldown(db){await db.exec("update public.reto_whop_sales_sync_state set started_at=statement_timestamp()-interval '4 minutes' where lease_id is null")}
export const proof=(pay,over={})=>({paymentId:pay,merchantId:seller,productId:product,variantId:variant,membershipId:'mem_SyntheticInbox',affiliateId:affiliate,affiliateUserId:uid,saleDate:'2026-12-02',grossCurrency:'ARS',grossMinor:170000,commissionCurrency:'ARS',commissionMinor:51000,paidAt:'2026-12-02T20:00:00.000Z',verifiedKind:'whop_paid_membership_fee',updatedAt:'2026-12-02T20:01:00.000Z',...over})
export function digest(proofValue){const canonical={...proofValue};delete canonical.updatedAt;return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}
export const complete=(db,batch,j,proofValue=proof(j.paymentId))=>svc(db,'select public.complete_reto_whop_inbox_import($1,$2,$3,$4::jsonb,$5,$6)',[j.claimId,j.generation,batch.syncLease,JSON.stringify(proofValue),digest(proofValue),client])
export const hold=(db,batch,j,reason,retry=false)=>svc(db,'select public.complete_reto_whop_inbox_noncredit($1,$2,$3,$4,$5)',[j.claimId,j.generation,batch.syncLease,reason,retry])
export const countCredits=db=>one(db,"select count(*)::int from public.reto_business_ledger where kind='credit'")
export async function simulateQuarantineReadyForIsolatedFixture(db){
 // ONLY the ephemeral in-memory test database. The actual migration starts
 // false and production activation requires a subsequent audited decision.
 await db.exec("update public.reto_whop_inbox_control set quarantine_ready=true where singleton")
}
