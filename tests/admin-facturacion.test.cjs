/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name in deps?deps[name]:require(name),m,m.exports);return m.exports}
const accounts=load('src/lib/test-accounts.ts'),rate=load('src/lib/reto-business.ts',{'./reto-catalogo':load('src/lib/reto-catalogo.ts')}),pure=load('src/lib/admin-facturacion.ts',{'./results':load('src/lib/results.ts'),'./test-accounts':accounts,'./reto-business':rate})
const ids=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-9bbb-bbbbbbbbbbbb']
const row=(i,ars,usd)=>({owner_id:ids[i],gross_ars_minor:ars,gross_usd_minor:usd,commission_ars_minor:'99999999999',commission_usd_minor:'99999999999',unknown_commissions:10})
const unknown={estado:'sin_comprobar'}
test('facturación suma gross verificado en minor units al dólar fijo Reto, una sola cifra USD sin comisión',()=>{
 const real=pure.totalizarFacturacionReto([row(0,'15403775','2010'),row(1,'10005','500')],2)
 assert.deepEqual(real,{estado:'lista',usd:'115,77'})
 assert.deepEqual(pure.totalizarFacturacionReto([],0),{estado:'lista',usd:'0'})
 assert.deepEqual(pure.totalizarFacturacionReto([row(0,'0','0')],1),{estado:'lista',usd:'0'})
 assert.deepEqual(Object.keys(real).sort(),['estado','usd'])
})
test('acumula ARS antes de redondear USD una sola vez, incluso en mitad de centavo',()=>{
 assert.equal(rate.RETO_ARS_POR_USD,1700)
 assert.deepEqual(pure.totalizarFacturacionReto([row(0,'850','0'),row(1,'850','0')],2),{estado:'lista',usd:'0,01'})
 assert.deepEqual(pure.totalizarFacturacionReto([row(0,'1','0'),row(1,'849','100')],2),{estado:'lista',usd:'1,01'})
 assert.deepEqual(pure.totalizarFacturacionReto([row(0,'849','0')],1),{estado:'lista',usd:'0'})
 assert.deepEqual(pure.totalizarFacturacionReto([row(0,'170000','5000')],1),{estado:'lista',usd:'51'})
})
test('truncamiento, duplicado, QA inesperada, owner incoherente o monto inválido nunca se muestran como cifra o cero',()=>{
 for(const [rows,count] of [
   [null,0],[[],null],[[],1],[[row(0,'1','1')],2],[[row(0,'1','1'),row(0,'2','2')],2],
   [[{...row(0,'1','1'),owner_id:accounts.CUENTAS_PRUEBA_IDS[0]}],1],[[{...row(0,'1','1'),owner_id:'admin'}],1],
   [[row(0,'-1','5')],1],[[row(0,'1.0','0')],1],[[row(0,100,'0')],1],[[row(0,'0',null)],1],
 ]) assert.deepEqual(pure.totalizarFacturacionReto(rows,count),unknown)
})
function fixture({enabled=true,configured=true,ready=true,throwRead=false,rows=[row(0,'100000','2500')],count=rows.length,error=null}={}){
 const calls=[],db={rpc:(name,args,opts)=>{calls.push([name,args,opts]);return {limit:async cap=>{calls.push(['limit',cap]);if(throwRead)throw Error('offline');return {data:rows,error,count}}}}}
 const readTotal=load('src/lib/admin-facturacion-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>{calls.push(['client']);return db},isAdminSupabaseConfigured:()=>configured},'./reto-business-server':{negocioRetoHabilitado:()=>enabled,comprobarLecturaFinancieraWhopReto:async d=>{assert.equal(d,db);calls.push(['quarantine_ready']);return ready}},'./admin-facturacion':pure}).leerFacturacionSociasVerificada
 return {readTotal,calls}
}
test('RPC privado canónico solo tras identidad admin confirmada, flags y readiness financiero; sin escrituras',async()=>{
 for(const [options,allowed] of [[{},false],[{enabled:false},true],[{configured:false},true]]){const f=fixture(options);assert.deepEqual(await f.readTotal(allowed),unknown);assert.deepEqual(f.calls,[])}
 const noReady=fixture({ready:false});assert.deepEqual(await noReady.readTotal(true),unknown);assert.deepEqual(noReady.calls,[['client'],['quarantine_ready']])
 const ok=fixture();assert.deepEqual(await ok.readTotal(true),{estado:'lista',usd:'25,59'})
 assert.deepEqual(ok.calls,[['client'],['quarantine_ready'],['reto_business_totals',{}, {count:'exact'}],['limit',1000]])
 for(const options of [{throwRead:true},{error:{}},{count:2}])assert.deepEqual(await fixture(options).readTotal(true),unknown)
 const source=read('src/lib/admin-facturacion-server.ts');assert.doesNotMatch(source,/\.from\(|\.insert\(|\.upsert\(|\.delete\(|\.update\(/)
})
test('la proyección de origen excluye cuenta test, aprobaciones pendientes, revisiones de Whop y netea devoluciones',()=>{
 const sql=read('supabase/migrations/20261203031600_reto_whop_financial_read_quarantine.sql').split('create or replace function public.reto_business_totals')[1].split('create or replace function public.reto_business_platform_totals')[0]
 assert.match(sql,/not s\.is_test/);assert.match(sql,/s\.state in \('approved','reversed'\)/);assert.match(sql,/public\.reto_business_eligible\(s\.owner_id\)/);assert.match(sql,/public\.reto_whop_sale_review_reason\(s\.id\)='clear'/)
 assert.match(sql,/sum\(l\.gross_ars_minor\)/);assert.match(sql,/sum\(l\.gross_usd_minor\)/);assert.match(sql,/s\.edition='2026-12'/)
})
