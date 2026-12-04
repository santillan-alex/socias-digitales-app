import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
import {setupInboxFixture,applyMigration,one,enqueue,claim,countCredits} from './fixtures/reto-whop-sql-fixture.mjs'
const localModule=process.env.SOCIAS_PGLITE_MODULE
const PGlite=localModule?(await import(pathToFileURL(localModule).href)).PGlite:null
const disabled=!PGlite?'Set SOCIAS_PGLITE_MODULE to locally verified PGlite':false
const migration='20261203034700_reto_whop_worker_readiness.sql'
test('production activation has an exact signed merchant payment receipt and quarantine barrier; changes no ledger', {skip:disabled}, async()=>{
 const db=await setupInboxFixture(PGlite,{quarantineMigration:'20261203031600_reto_whop_financial_read_quarantine.sql'})
 try{
  assert.equal(await one(db,'select public.reto_whop_financial_reads_ready()'),true)
  await assert.rejects(applyMigration(db,migration),/signed real merchant/i);await db.exec('rollback')
  assert.equal(await one(db,'select quarantine_ready from public.reto_whop_inbox_control'),false)
  assert.equal(await enqueue(db,'msg_Wrong','pay_Wrong','payment.succeeded','b'.repeat(64),'biz_Wrong'),'invalid')
  await assert.rejects(applyMigration(db,migration),/signed real merchant/i);await db.exec('rollback')
  assert.equal(await enqueue(db,'msg_Merchant','pay_SignedBusiness'),'queued')
  await applyMigration(db,migration)
  assert.equal(await one(db,'select quarantine_ready from public.reto_whop_inbox_control'),true)
  assert.equal(await countCredits(db),0)
  const job=await claim(db,1);assert.equal(job.status,'claimed');assert.equal(job.jobs[0].paymentId,'pay_SignedBusiness')
  assert.equal(await countCredits(db),0)
  for(const role of ['anon','authenticated','service_role'])assert.equal(await one(db,"select has_table_privilege($1,'public.reto_whop_inbox_control','UPDATE')",[role]),false)
 }finally{await db.close()}
})
test('one production schedule processes exact inbox every two minutes through the existing authenticated worker',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'))
 assert.deepEqual(config.crons,[{path:'/api/internal/reto-whop-inbox',schedule:'*/2 * * * *'},{path:'/api/internal/reto-envio-cliente-retention',schedule:'0 6 * * *'}])
 const route=await readFile(new URL('../src/app/api/internal/reto-whop-inbox/route.ts',import.meta.url),'utf8')
 assert.match(route,/autorizarCronWhopReto\(request\.headers\.get\('authorization'\)\)/)
})
test('cron accepts only the public host or exact Vercel production deployment hosts, HTTPS and bearer required',async()=>{
 const route=await readFile(new URL('../src/app/api/internal/reto-whop-inbox/route.ts',import.meta.url),'utf8')
 const output=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const module={exports:{}},calls=[];let enabled=true
 const mocks={'@/lib/reto-whop-inbox-server':{whopInboxWorkerHabilitado:()=>enabled,autorizarCronWhopReto:auth=>auth==='Bearer fixture',procesarInboxWhopReto:async()=>{calls.push('worker');return {status:'lista'}}},'@/lib/reto-prizes-server':{reconciliarPremiosReto:async()=>{calls.push('prizes');return null}},'@/lib/reto-venta-email-server':{procesarVentaEmailReto:async()=>{calls.push('emails');return {status:'disabled'}}}}
 new Function('require','module','exports',output)(name=>mocks[name],module,module.exports)
 const env=['VERCEL_URL','VERCEL_PROJECT_PRODUCTION_URL'],saved=env.map(k=>process.env[k])
 try{
  process.env.VERCEL_URL='fixture-deployment.vercel.app';process.env.VERCEL_PROJECT_PRODUCTION_URL='fixture-project.vercel.app'
  const invoke=(url,auth='Bearer fixture')=>module.exports.GET(new Request(url,{headers:auth?{authorization:auth}:{}}))
  const path='/api/internal/reto-whop-inbox'
  for(const url of ['https://app.sociasdigitales.com','https://fixture-deployment.vercel.app','https://fixture-project.vercel.app'])assert.equal((await invoke(url+path)).status,200)
  assert.equal(calls.length,9)
  for(const url of ['https://other.vercel.app'+path,'https://fixture-deployment.vercel.app.evil.invalid'+path,'http://fixture-deployment.vercel.app'+path,'https://fixture-project.vercel.app'+path+'?retry=1','https://fixture-project.vercel.app'+path+'/'])assert.equal((await invoke(url)).status,404)
  assert.equal((await invoke('https://fixture-deployment.vercel.app'+path,'')).status,401)
  assert.equal((await invoke('https://app.sociasdigitales.com'+path,'Bearer wrong')).status,401)
  process.env.VERCEL_URL='other.invalid';assert.equal((await invoke('https://other.invalid'+path)).status,404)
  enabled=false;assert.equal((await invoke('https://app.sociasdigitales.com'+path)).status,404)
  assert.equal(calls.length,9)
 }finally{env.forEach((key,i)=>saved[i]===undefined?delete process.env[key]:process.env[key]=saved[i])}
})
