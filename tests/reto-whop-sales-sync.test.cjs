/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='00000000-0000-4000-8000-000000000001',lease='00000000-0000-4000-8000-000000000002',seller='biz_wCQ2aqZn3wJXuV'
const proof={paymentId:'pay_fixture',merchantId:seller,productId:'prod_ufavRQrOYmJtU',variantId:'plan_PBNsRiBM6CtHw',membershipId:'mem_fixture',affiliateId:'aff_fixture',affiliateUserId:'user_fixture',saleDate:'2026-12-02',grossCurrency:'ARS',grossMinor:100000,commissionCurrency:'ARS',commissionMinor:30000,paidAt:'2026-12-02T20:00:00.000Z',updatedAt:'2026-12-02T20:00:00.000Z'}
const env={VERCEL_ENV:'production',SOCIAS_RETO_WHOP_SYNC_ENABLED:'true',SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY:'true',SOCIAS_RETO_BUSINESS_ENABLED:'true',SOCIAS_RETO_BUSINESS_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_WHOP_OAUTH_ENABLED:'true',WHOP_OAUTH_CLIENT_ID:'app_fixture',SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:'pay_fixture,pay_negative'}
function flags(){Object.assign(process.env,env);delete process.env.SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED;delete process.env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED;delete process.env.SOCIAS_RETO_REVOLUTION_ENABLED}
function setup(opts={}){
 const calls=[],db={rpc:async(n,args)=>{calls.push([n,args]);if(n==='claim_reto_whop_sales_sync')return {data:opts.busy?null:lease};if(n==='finish_reto_whop_sales_sync')return {data:!opts.finishFail};if(n==='review_reto_whop_sales_payment')return {data:opts.tracked?.some(x=>x.payment_id===args.p_payment)?'review_required':'skipped'};if(n==='import_reto_whop_sales_payment')return {data:opts.dbState??'imported'};throw Error('RPC')},from(t){let r={select(){return r},not(){return r},eq(){return r},in(){return r},limit(){return r},async maybeSingle(){return {data:{items:opts.snapshot??[],last_counts:null,last_finished_at:null}}},then(resolve){if(t!=='reto_whop_sales_imports')throw Error('table');const data=opts.tracked??[];return resolve({data,count:data.length})}};return r}}
 const s=load('src/lib/reto-whop-sales-sync-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>!opts.noPilot},'./test-accounts':{CUENTAS_PRUEBA_COMERCIALES_IDS:[owner]},'./reto-encuesta-access':{encuestaRetoHabilitada:()=>true},'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{WHOP_MIRROR_KEY:'mujerblack',mirrorSnapshot:()=>opts.stale?null:{publico:{estado:'lista'}}},'./reto-catalogo':{idReto:x=>x===lease||x===owner},'./reto-whop-sales-provider':{leerVentasWhopReto:async(_env,_transport,_time,p)=>{calls.push(['providerGET',p]);return {estado:opts.providerEstado??'lista',ventas:opts.ventas??[proof],revisar:opts.revisar??[]}},leerVentaWhopReto:async id=>{calls.push(['exactGET',id]);return opts.exactResults?.[id]??(id==='pay_fixture'?{estado:'verificada',venta:proof}:id==='pay_negative'?{estado:'revisar',paymentId:id,reason:'affiliate_unverified'}:opts.trackedResult??{estado:'revisar',paymentId:id,reason:'refund_or_dispute'})}}})
 return {s,calls}
}
const rpc=(r,name)=>r.calls.find(x=>x[0]===name)
test('explicit production pilot, lease and exactly the two payment IDs; no historical scan',async()=>{
 flags();const z=setup({noPilot:true});assert.equal((await z.s.sincronizarVentasWhopReto(false)).status,'deshabilitado');assert.deepEqual(z.calls,[])
 for(const bad of ['', 'pay_fixture', 'pay_fixture,pay_fixture','pay_fixture,pay_negative,pay_other','pay_fixture, pay_negative','garbage,pay_negative']){
  process.env.SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS=bad;const r=setup();assert.equal((await r.s.sincronizarVentasWhopReto(false)).status,'deshabilitado');assert.equal(r.calls.length,0)
 }
 flags();const busy=setup({busy:true});assert.equal((await busy.s.sincronizarVentasWhopReto(false)).status,'ocupado');assert.equal(busy.calls.length,1)
 const a=setup();const out=await a.s.sincronizarVentasWhopReto(false)
 assert.equal(out.status,'lista');assert.equal(out.seen,2);assert.equal(out.imported,1);assert.equal(out.skipped,1);assert.deepEqual(out.motivos,{affiliate_unverified:1});assert(!Object.hasOwn(rpc(a,'finish_reto_whop_sales_sync')[1].p_counts,'motivos'))
 assert.deepEqual(a.calls.map(x=>x[0]),['claim_reto_whop_sales_sync','exactGET','exactGET','review_reto_whop_sales_payment','import_reto_whop_sales_payment','finish_reto_whop_sales_sync'])
 assert.deepEqual(a.calls.filter(x=>x[0]==='exactGET').map(x=>x[1]),['pay_fixture','pay_negative'])
 const p=rpc(a,'import_reto_whop_sales_payment')[1];assert.equal(p.p_proof.verifiedKind,'whop_paid_membership_fee');assert.equal(p.p_proof.paymentId,'pay_fixture');assert.match(p.p_digest,/^[a-f0-9]{64}$/);assert.equal(p.p_client_id,'app_fixture')
 const b=setup({exactResults:{pay_fixture:{estado:'verificada',venta:{...proof,variantId:'plan_wrong'}}}});assert.equal((await b.s.sincronizarVentasWhopReto(false)).imported,0);assert(!rpc(b,'import_reto_whop_sales_payment'))
})
test('dry-run, canonical evidence stable across fulfilment timestamp, manual collision counts and no provider data in report',async()=>{
 flags();const a=setup({dbState:'would_import'}),o=await a.s.sincronizarVentasWhopReto(true);assert.equal(o.imported,0);assert.equal(o.wouldImport,1);assert.equal(a.calls[0][1].p_dry_run,true)
 const b=setup({exactResults:{pay_fixture:{estado:'verificada',venta:{...proof,updatedAt:'2026-12-02T21:00:00.000Z'}}},dbState:'manual_collision'}),d=await b.s.sincronizarVentasWhopReto(false);assert.equal(d.manualCollision,1);assert.equal(d.imported,0)
 assert.equal(rpc(a,'import_reto_whop_sales_payment')[1].p_digest,rpc(b,'import_reto_whop_sales_payment')[1].p_digest)
 assert.doesNotMatch(JSON.stringify(d),/pay_fixture|user_fixture|aff_fixture/)
})
test('both exact provider reads must be complete and agree on requested IDs',async()=>{
 flags()
 for(const result of [{estado:'incompleto'},{estado:'denegado'},{estado:'verificada',venta:{...proof,paymentId:'pay_other'}},{estado:'verificada',venta:{...proof,affiliateUserId:'not-id'}},{estado:'verificada',venta:{...proof,customer_email:'unallowed'}},{estado:'verificada',venta:{...proof,grossMinor:0}}]){
  const a=setup({exactResults:{pay_fixture:result}}),o=await a.s.sincronizarVentasWhopReto(false);assert.notEqual(o.status,'lista');assert(!rpc(a,'import_reto_whop_sales_payment'))
 }
 const b=setup({exactResults:{pay_negative:{estado:'error'}}});assert.equal((await b.s.sincronizarVentasWhopReto(false)).status,'error');assert(!rpc(b,'import_reto_whop_sales_payment'))
})
test('exact pilot tracks only authorized IDs; a refund flag does not extrapolate amounts',async()=>{
 flags();const a=setup({exactResults:{pay_fixture:{estado:'revisar',paymentId:'pay_fixture',reason:'refund_or_dispute'}},tracked:[{payment_id:'pay_fixture',sale_id:owner,is_test:true}]});const o=await a.s.sincronizarVentasWhopReto(false)
 assert.equal(o.reviewRequired,1);assert.equal(o.imported,0);assert(!rpc(a,'import_reto_whop_sales_payment'))
 assert.deepEqual(rpc(a,'review_reto_whop_sales_payment')[1],{p_lease:lease,p_payment:'pay_fixture',p_reason:'refund_or_dispute'})
 const b=setup({tracked:[{payment_id:'pay_other',sale_id:owner,is_test:true}]});assert.equal((await b.s.sincronizarVentasWhopReto(false)).status,'incompleto');assert(!rpc(b,'import_reto_whop_sales_payment'));assert(!b.calls.some(x=>x[0]==='exactGET'&&x[1]==='pay_other'))
})
test('live branch remains independently gated with explicit old tracked verification',async()=>{
 flags();process.env.SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED='true';const disabled=setup();assert.equal((await disabled.s.sincronizarVentasWhopReto(false)).status,'deshabilitado')
 process.env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED='true';process.env.SOCIAS_RETO_REVOLUTION_ENABLED='true'
 const a=setup({ventas:[],tracked:[{payment_id:'pay_old',sale_id:owner,is_test:false}],snapshot:[]});const o=await a.s.sincronizarVentasWhopReto(false);assert.equal(o.reviewRequired,1);assert.equal(o.imported,0);assert.deepEqual(a.calls.map(x=>x[0]),['claim_reto_whop_sales_sync','providerGET','exactGET','review_reto_whop_sales_payment','finish_reto_whop_sales_sync'])
 flags()
})
test('admin action requires exact check or confirmation payload, UI exposes only private summary',()=>{
 const route=read('src/app/api/admin/reto-whop-sales-sync/route.ts'),ui=read('src/components/reto/RetoWhopSalesSyncAdmin.tsx'),admin=read('src/components/reto/RetoVentasAdmin.tsx')
 assert.match(route,/autorizarVentasReto\('admin'\)/);assert.match(route,/confirmed,dryRun/);assert.match(route,/origin/);assert.match(ui,/Comprobar ventas/);assert.match(ui,/Registrar ventas verificadas/);assert.match(ui,/dryRun:false,confirmed:true/);assert.match(ui,/Prueba privada/);assert.doesNotMatch(ui,/paymentId|affiliateUserId|customer_email|pay_/);assert.match(admin,/RetoWhopSalesSyncAdmin/)
})
test('migration private service-only, atomic immutable ledger, scope and canonical dedupe',()=>{
 const sql=read('supabase/migrations/20261203015423_reto_whop_sales_sync.sql')
 assert.match(sql,/unique references public\.reto_business_sales/);assert.match(sql,/payment_id text primary key/);assert.match(sql,/sha256\(convert_to\('whop'\|\|chr\(10\)\|\|payment/);assert.match(sql,/reference_digest=reference/);assert.match(sql,/manual_collision/)
 assert.match(sql,/i\.client_id=p_client_id/);assert.match(sql,/e\.edicion='reto-diciembre-2026'/);assert.match(sql,/c\.affiliate_id=aff/);assert.match(sql,/grossMinor/);assert.match(sql,/commissionMinor/)
 assert.match(sql,/insert into public\.reto_business_ledger/);assert.match(sql,/insert into public\.reto_business_reviews/);assert.match(sql,/state='approved',revision=2/);assert.match(sql,/revoke all on function[^;]+from public,anon,authenticated,service_role/);assert.match(sql,/enable row level security/);assert.doesNotMatch(sql,/insert into public\.reto_diciembre_membresias|update public\.perfiles|kind='refund'/)
})
