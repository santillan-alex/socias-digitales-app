/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const rules=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':rules})
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',sale='00000000-0000-4000-8000-000000000003'
const zero={owner_id:owner,gross_ars_minor:'0',gross_usd_minor:'0',commission_ars_minor:'0',commission_usd_minor:'0',unknown_commissions:0}
test('gross ARS and USD cents are summed before one conversion; points use gross, never commission',()=>{
 assert.deepEqual(business.resumirNegocioReto({...zero,gross_ars_minor:'170000',gross_usd_minor:'250',commission_ars_minor:'85000',commission_usd_minor:'100'}),{facturacionUSD:3.5,comisionUSD:1.5,puntos:3.5})
 assert.deepEqual(business.resumirNegocioReto({...zero,gross_ars_minor:String(85*17)}),{facturacionUSD:0.01,comisionUSD:0,puntos:0})
 assert.deepEqual(business.resumirNegocioReto({...zero,gross_usd_minor:'200',commission_usd_minor:'100'}),{facturacionUSD:2,comisionUSD:1,puntos:2})
 assert.deepEqual(business.resumirNegocioReto({...zero,gross_ars_minor:'85000'}),{facturacionUSD:0.5,comisionUSD:0,puntos:0.5})
 assert.deepEqual(business.resumirNegocioReto({...zero,gross_usd_minor:'200',unknown_commissions:1}),{facturacionUSD:2,comisionUSD:null,puntos:2})
 assert.deepEqual(business.resumirNegocioReto(zero),business.negocioRetoCero())
 for(const patch of [{gross_ars_minor:'-1'},{gross_usd_minor:1},{gross_usd_minor:'1.1'},{gross_usd_minor:'1e5'},{commission_usd_minor:'1'},{unknown_commissions:-1},{unknown_commissions:'0'},{gross_usd_minor:'9'.repeat(40)}])assert.equal(business.resumirNegocioReto({...zero,...patch}),null)
})
test('display currency rounding never awards a gross-revenue prize early',()=>{
 for(const points of [300,1000,1500]){
  const exact=BigInt(points)*BigInt(1700)*BigInt(100)
  const before=business.resumirNegocioReto({...zero,gross_ars_minor:String(exact-BigInt(1))})
  assert.equal(before.facturacionUSD,points)
  assert.equal(before.puntos,points-0.01)
  assert.equal(business.resumirNegocioReto({...zero,gross_ars_minor:String(exact)}).puntos,points)
 }
})
test('manual decimal and reference inputs are strict integer data, not owner, approval or point claims',()=>{
 assert.equal(business.importeMenorReto('1700,50'),170050);assert.equal(business.importeMenorReto('0.01'),1);assert.equal(business.importeMenorReto('0',true),0)
 for(const value of ['-1','+1','1e3','1.000,00','1,000.00','0','1.001','NaN','01','1000000000.01',1,null])assert.equal(business.importeMenorReto(value),null)
 const input={id:sale,provider:'hotmart',reference:' Sale_123 ',sale_date:'2026-12-01',gross:'1700',currency:'ARS',commission:'0.50',commission_currency:'USD'}
 const now=new Date('2026-12-02T12:00:00Z')
 assert.equal(business.validarVentaManualReto(input,now).grossMinor,170000)
 assert.equal(business.validarVentaManualReto(input,now).reference,'Sale_123')
 for(const patch of [{owner_id:other},{state:'approved'},{puntos:999},{gross:'100',commission:'1',currency:'ARS'},{provider:'fake'},{commission:null},{sale_date:'2026-11-30'},{sale_date:'2026-12-03'},{sale_date:'2026-12-32'}])assert.equal(business.validarVentaManualReto({...input,...patch},now),null)
 assert.equal(business.fechaVentaReto('2026-12-02',new Date('2026-12-02T02:59:00Z')),null)
 assert.equal(business.clavePruebaNegocioReto(owner,sale,'a'.repeat(64)),`reto-business/${owner}/${sale}/${'a'.repeat(64)}.webp`)
 assert.equal(business.clavePruebaNegocioReto('../other',sale,'a'.repeat(64)),null)
 const review={id:sale,revision:1,action:'approved',confirmed:true,gross:'1700',reference:'Sale_123',commission:null,commission_currency:null,reason:null,verifiedExternally:true}
 assert.equal(business.validarRevisionNegocioReto(review).grossMinor,170000)
 for(const patch of [{confirmed:false},{owner_id:other},{revision:0},{action:'reversed'},{commission_currency:'USD'},{gross:'-1'}])assert.equal(business.validarRevisionNegocioReto({...review,...patch}),null)
 assert.equal(business.validarRevisionNegocioReto({...review,action:'reversed',gross:null,reference:null,verifiedExternally:false}).action,'reversed')
})
function fixture(opts={}){
 let rpcCalls=0,gates=0,authReads=0,requestedOwner
 const user={id:owner,email:'test@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 let ids=[]
 const query={select(){return query},eq(){return query},in(_k,v){ids=v;return query},async maybeSingle(){return {data:{id:owner,rol:opts.admin?'admin':'alumna',estado:opts.inactive?'pausada':'activa'},error:opts.profileError?{}:null}},then(resolve){return resolve({data:ids.map(id=>({id,nombre:id===owner?'Ana':'Bea'})),error:null})}}
 const db={auth:{getUser:async()=>{authReads++;return {data:{user:opts.noUser?null:authReads>1&&opts.authChanged?{...user,id:other}:user},error:opts.authError?{}:null}}},from:()=>query}
 const admin={from:()=>query,rpc(_name,args){rpcCalls++;requestedOwner=args.p_owner;const rows=opts.rows??[zero],result={data:rows,error:opts.rpcError?{}:null,count:opts.partial?rows.length+1:rows.length};const chain={limit(){return chain},then(resolve){return resolve(result)}};return chain}}
 const m=load('src/lib/reto-business-server.ts',{'./reto-experience':{retoExperienciaNuevaPara:()=>opts.nonPilot!==true},'server-only':{},'node:crypto':require('node:crypto'),'next/navigation':{unstable_rethrow:()=>{}},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>admin,isAdminSupabaseConfigured:()=>opts.noAdminConfig!==true},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>{gates++;return {estado:opts.denied||opts.revoked&&gates>1?'sin_acceso':opts.affiliation??'verificada'}}},'./test-accounts':{esCuentaPrueba:id=>id===owner&&opts.test===true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>opts.testAllowed===true},'./reto-catalogo':rules,'./reto-business':business})
 return {m,get gates(){return gates},get rpcCalls(){return rpcCalls},get requestedOwner(){return requestedOwner}}
}
function enabled(){process.env.SOCIAS_RETO_BUSINESS_ENABLED='true';process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='true'}
test('own read is cohort/identity gated, bounded and unknown on failure, never legacy commission data',async()=>{
 enabled();const f=fixture();assert.deepEqual(await f.m.leerMiNegocioReto(),{estado:'listo',negocio:business.negocioRetoCero()});assert.equal(f.requestedOwner,owner)
 for(const opts of [{noUser:true},{authError:true},{user:{is_anonymous:true}},{user:{email_confirmed_at:null}},{inactive:true},{admin:true},{denied:true},{test:true}]){const denied=fixture(opts);assert.equal((await denied.m.leerMiNegocioReto()).estado,'denegado');assert.equal(denied.rpcCalls,0)}
 for(const opts of [{rpcError:true},{profileError:true},{rows:[]},{rows:[{...zero,owner_id:other}]},{rows:[zero,zero]},{rows:[{...zero,gross_usd_minor:'bad'}]}])assert.deepEqual(await fixture(opts).m.leerMiNegocioReto(),{estado:'error',negocio:business.negocioRetoDesconocido()})
 for(const opts of [{revoked:true},{authChanged:true}])assert.equal((await fixture(opts).m.leerMiNegocioReto()).estado,'denegado')
 process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='false';const closed=fixture();assert.equal((await closed.m.leerMiNegocioReto()).estado,'deshabilitado');assert.equal(closed.rpcCalls,0);enabled()
})
test('QA has a separate real own test projection and never participates in the ranking',async()=>{
 enabled();const f=fixture({test:true,testAllowed:true,rows:[{...zero,gross_usd_minor:'350',unknown_commissions:1}]});assert.deepEqual(await f.m.leerMiNegocioReto(),{estado:'vista_previa',negocio:{facturacionUSD:3.5,comisionUSD:null,puntos:3.5}});assert.equal(f.rpcCalls,1);assert.equal((await f.m.leerRankingNegocioReto()).estado,'denegado');assert.equal(f.rpcCalls,1)
})
test('cohort ranking exposes names and gross-based points only, keeps ties and excludes evidence and QA',async()=>{
 enabled();const f=fixture({rows:[{...zero,gross_usd_minor:'250',commission_usd_minor:'100'},{...zero,owner_id:other,gross_usd_minor:'250',unknown_commissions:1}]}),r=await f.m.leerRankingNegocioReto()
 assert.equal(r.estado,'listo');assert.deepEqual(r.filas,[{nombre:'Ana',puntos:2.5,posicion:1,esMiCuenta:true},{nombre:'Bea',puntos:2.5,posicion:1,esMiCuenta:false}])
 assert.doesNotMatch(JSON.stringify(r),/owner_id|commission|proof|user_|pay_|receipt/)
 for(const opts of [{partial:true},{rows:[{...zero,owner_id:other}]},{rows:[zero,zero]},{revoked:true}])assert.notEqual((await fixture(opts).m.leerRankingNegocioReto()).estado,'listo')
})
test('SQL foundation is private, append-only, no legacy import and exact idempotent/reversible cents',()=>{
 const sql=read('supabase/migrations/20261202211956_reto_business_revenue_ledger.sql')
 assert.equal((sql.match(/enable row level security/g)||[]).length,3)
 assert.doesNotMatch(sql,/grant .*to (anon|authenticated)|security definer|(?:from|join) public\.(?:resultados|ranking_usd_commissions|ranking_december_sales)/i)
 assert.match(sql,/unique \(is_test,provider,reference_digest\)/);assert.match(sql,/unique \(is_test,receipt_digest\)/);assert.doesNotMatch(sql,/receipt_digest text unique/);assert.match(sql,/provider_event_id text unique/);assert.match(sql,/reto_business_one_credit/)
 assert.match(sql,/before update or delete on public.reto_business_ledger/);assert.match(sql,/Refund exceeds verified balance/);assert.match(sql,/Full refund must reverse commission/);assert.match(sql,/for update/)
 assert.match(sql,/p_owner<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'/);assert.match(sql,/m.estado='aprobada'/);assert.match(sql,/i.whop_user_id=c.whop_user_id/)
 assert.match(sql,/grant update\(state,revision\)/);assert.match(sql,/as restrictive for all to anon,authenticated/)
 assert.doesNotMatch(read('src/lib/reto-business-server.ts'),/ranking_usd_commissions|ranking_december_sales|from\(['"]resultados|api\.whop\.com|fetch\(/)
})

test('new business totals and ranking remain closed for a real member outside the experience rollout',async()=>{
 const f=fixture({nonPilot:true});assert.equal((await f.m.leerMiNegocioReto()).estado,'denegado');assert.equal((await f.m.leerRankingNegocioReto()).estado,'denegado')
})

test('QA pilot permission never replaces approved and verified Reto access, including revocation during its own totals read',async()=>{
 enabled();for(const affiliation of ['pendiente','sin_conectar','sin_acceso','error']){const f=fixture({test:true,testAllowed:true,affiliation});assert.equal((await f.m.leerMiNegocioReto()).estado,'denegado');assert.equal(f.rpcCalls,0);assert.equal(f.gates,1)}
 const active=fixture({test:true,testAllowed:true});assert.equal((await active.m.leerMiNegocioReto()).estado,'vista_previa');assert.equal(active.gates,2);assert.equal(active.rpcCalls,1)
 const revoked=fixture({test:true,testAllowed:true,revoked:true});assert.equal((await revoked.m.leerMiNegocioReto()).estado,'denegado');assert.equal(revoked.gates,2);assert.equal((await revoked.m.leerRankingNegocioReto()).estado,'denegado')
})

test('review reason mandatory on rejection and explicit independent external attestation required for new approval',()=>{
 const review={id:sale,revision:1,action:'approved',confirmed:true,gross:'1700',reference:'Sale_123',commission:null,commission_currency:null,reason:null,verifiedExternally:true}
 for(const patch of [{verifiedExternally:false},{verifiedExternally:null},{reason:'unexpected reason'}])assert.equal(business.validarRevisionNegocioReto({...review,...patch}),null)
 const reject={...review,action:'rejected',gross:null,reference:null,verifiedExternally:false,reason:'  La operación no se encontró.  '}
 assert.equal(business.validarRevisionNegocioReto(reject).reason,'La operación no se encontró.')
 for(const reason of [null,'','  ','xx','x'.repeat(301),'line\nextra','bad\x00field'])assert.equal(business.validarRevisionNegocioReto({...reject,reason}),null)
 assert.equal(business.validarRevisionNegocioReto({...reject,verifiedExternally:true}),null)
})
