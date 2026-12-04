import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const PGlite=process.env.SOCIAS_PGLITE_MODULE?(await import(pathToFileURL(process.env.SOCIAS_PGLITE_MODULE).href)).PGlite:null
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8')
const owner='00000000-0000-4000-8000-000000000001'
const svc=async(db,sql,args=[])=>{await db.exec('set role service_role');try{return await db.query(sql,args)}finally{await db.exec('reset role')}}
test('additive checkout schema keeps existing cache and quotas, product proof safe, general shares global and remains private',{skip:!PGlite},async()=>{
 const db=new PGlite();try{
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create table public.perfiles(id uuid primary key);')
  await db.query('insert into perfiles values($1)',[owner]);await db.exec(await read('supabase/whop-single-checkout-cache-proposed.sql'))
  await db.exec(await read('supabase/migrations/20261204160500_whop_direct_checkout_scope.sql'))
  const grant=(await db.query("select has_function_privilege('anon','public.reserve_whop_general_checkout_rate(text)','EXECUTE') as anon,has_function_privilege('authenticated','public.reserve_whop_general_checkout_rate(text)','EXECUTE') as auth,has_function_privilege('service_role','public.reserve_whop_general_checkout_rate(text)','EXECUTE') as svc,has_table_privilege('anon','public.whop_single_checkout_cache','SELECT') as cache_anon,has_table_privilege('authenticated','public.whop_single_checkout_rate_limits','SELECT') as quota_auth")).rows[0]
  assert.deepEqual(grant,{anon:false,auth:false,svc:true,cache_anon:false,quota_auth:false})
  const sql="insert into public.whop_single_checkout_cache(cache_key,owner_id,seller_id,affiliate_id,whop_user_id,code,product_id,variant_id,state) values($1,$2,'biz_wCQ2aqZn3wJXuV',$3,'user_fixture','code','prod_fixture','plan_fixture','pending')"
  await svc(db,sql,['a'.repeat(64),owner,'aff_fixture']);await svc(db,sql,['b'.repeat(64),owner,'apaf_fixture']);await assert.rejects(svc(db,sql,['c'.repeat(64),owner,'bogus_fixture']))
  const general=async p=>(await svc(db,'select public.reserve_whop_general_checkout_rate($1) ok',[p])).rows[0].ok
  const personal=async p=>(await svc(db,'select public.reserve_whop_single_checkout_rate($1,$2) ok',[owner,p])).rows[0].ok
  assert.equal(await general('invalid'),false);assert.equal(await personal('prod_fixture'),true)
  for(let i=0;i<10;i++)assert.equal(await general('prod_fixture'),true)
  assert.equal(await general('prod_fixture'),false)
  const q=(await db.query("select scope_key,requests from whop_single_checkout_rate_limits order by scope_key")).rows
  assert.equal(q.find(x=>x.scope_key==='global').requests,11);assert.equal(q.find(x=>x.scope_key==='general').requests,10)
  assert.equal(await personal('prod_fixture'),true);assert.equal(await general('prod_other'),true)
  await db.exec("update whop_single_checkout_rate_limits set requests=120 where scope_key='global'")
  assert.equal(await general('prod_another'),false);assert.equal(await personal('prod_another'),false)
  assert.equal((await db.query('select count(*)::int n from whop_single_checkout_cache')).rows[0].n,2)
 }finally{await db.close()}
})
