const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')
function load(file,deps={},env={}){const m={exports:{}};new Function('require','module','exports','process',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports,{env});return m.exports}
const catalog=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':catalog}),rules=load('src/lib/reto-negocio-panel.ts',{'./reto-business':business}),metrics=load('src/lib/metrics.ts'),cover=load('src/lib/class-cover-server.ts',{'server-only':{},'./class-cover':{}})
const actor='00000000-0000-4000-8000-000000000081',other='00000000-0000-4000-8000-000000000084',sessionId='00000000-0000-4000-8000-000000000085',stamp='2026-12-03T18:00:00.000Z'
const zero={gross_ars_minor:'0',gross_usd_minor:'0',commission_ars_minor:'0',commission_usd_minor:'0',unknown_commissions:0,ventas:0}
const d1={...zero,gross_ars_minor:'850',ventas:1},d2={...zero,gross_ars_minor:'850',gross_usd_minor:'350',commission_usd_minor:'100',ventas:1,unknown_commissions:1},total={...zero,gross_ars_minor:'1700',gross_usd_minor:'350',commission_usd_minor:'100',ventas:2,unknown_commissions:1}
const raw={status:'ok',periodo:'mes',desde:'2026-12-01',hasta:'2026-12-03',hoy:'2026-12-03',vista_previa:false,totales:total,dias:[{fecha:'2026-12-01',...d1},{fecha:'2026-12-02',...d2},{fecha:'2026-12-03',...zero}],meta_totales:total,meta:{mes:'2026-12',revision:0,objetivo_usd_minor:null,editable:true}}
function fixture(opts={}){
 const calls=[];let count=0,gate=0,saved=false
 const user={id:actor,email:'fixture@example.invalid',email_confirmed_at:stamp,is_anonymous:false}
 const c={auth:{getUser:async()=>{count++;return {error:opts.authError??null,data:{user:opts.noUser?null:{...user,...(opts.user??{}),...(opts.authChanged&&count>1?{id:other}:{})}}}},getClaims:async()=>({error:opts.claimError??null,data:{claims:{sub:opts.claimSubject??actor,session_id:opts.session??sessionId}}})},from(){const q={select(){return q},eq(){return q},maybeSingle:async()=>({error:opts.profileError??null,data:{id:actor,rol:opts.role??'alumna',estado:opts.inactive?'pausada':'activa'}})};return q}}
 const db={rpc:async(name,args)=>{calls.push({name,args});if(opts.rpcError)return {error:opts.rpcError};if(name==='guardar_reto_negocio_meta'){saved=true;return {data:opts.saveResult??{status:'ok',mes:args.p_mes,revision:args.p_expected+1,objetivo_usd_minor:String(args.p_objetivo)}}}if(name==='leer_reto_negocio_panel')return {data:opts.raw??{...raw,periodo:args.p_periodo,vista_previa:!!opts.test,meta:saved?{mes:'2026-12',revision:1,objetivo_usd_minor:'50000',editable:true}:raw.meta}};throw Error('unknown rpc')}}
 const server=load('src/lib/reto-negocio-panel-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>c},'./supabase/admin':{isAdminSupabaseConfigured:()=>!opts.noConfig,createAdminClient:()=>db},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>{gate++;return {estado:opts.revoked&&gate>1?'revocada':opts.affiliation??'verificada'}}},'./test-accounts':{esCuentaPrueba:()=>!!opts.test},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>!!opts.testAllowed},'./reto-catalogo':catalog,'./reto-experience':{retoExperienciaNuevaPara:()=>!opts.disabledOwner},'./reto-business-server':{negocioRetoHabilitado:()=>!opts.disabled,comprobarLecturaFinancieraWhopReto:async()=>!opts.quarantineMissing},'./reto-negocio-panel':rules})
 const route=load('src/app/api/reto-diciembre/negocio/route.ts',{'@/lib/reto-negocio-panel-server':server,'@/lib/reto-negocio-panel':rules,'@/lib/metrics':metrics,'@/lib/class-cover-server':cover})
 return {server,route,calls}
}
const url='https://app.example.invalid/api/reto-diciembre/negocio',get=q=>new Request(url+(q??'')),post=(body,origin='https://app.example.invalid',suffix='')=>new Request(url+suffix,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
test('period summary is net raw cents rounded once, unknown commission null, early edition clamp and exact dates',()=>{
 const v=rules.leerPanelNegocioReto(raw,'mes',false);assert.ok(v)
 assert.equal(v.totales.facturacionUSD,3.51);assert.equal(v.totales.comisionUSD,null);assert.equal(v.totales.ventas,2);assert.equal(v.totales.comisionesSinVerificar,1)
 assert.equal(v.dias[0].facturacionUSD,0.01);assert.equal(v.dias[1].facturacionUSD,3.51);assert.equal(v.dias[1].comisionUSD,null);assert.equal(v.dias[2].facturacionUSD,0)
 const fractional={...zero,gross_ars_minor:'1699',ventas:1}
 const near=rules.leerPanelNegocioReto({...raw,totales:fractional,meta_totales:fractional,dias:[{fecha:'2026-12-01',...fractional},{fecha:'2026-12-02',...zero},{fecha:'2026-12-03',...zero}],meta:{mes:'2026-12',revision:1,objetivo_usd_minor:'1',editable:true}},'mes',false)
 assert.equal(near.totales.facturacionUSD,0.01);assert.equal(near.meta.facturacionUSD,0,'rounding never claims goal reached early')
 assert.equal(v.meta.objetivoUSD,null);assert.equal(v.meta.facturacionUSD,3.51);assert.equal(v.tasaARS,1700)
 for(const p of ['7d','10d'])assert.equal(rules.leerPanelNegocioReto({...raw,periodo:p},p,false).dias.length,3)
 for(const bad of [{...raw,owner_id:other},{...raw,desde:'2026-11-27'},{...raw,dias:[raw.dias[1],raw.dias[2]]},{...raw,totales:{...total,gross_ars_minor:'1699'}},{...raw,totales:{...total,unknown_commissions:3}},{...raw,dias:[{...raw.dias[0],sale_id:'secret'},...raw.dias.slice(1)]},{...raw,meta:{mes:'2026-12',revision:0,objetivo_usd_minor:'1'}},{...raw,vista_previa:true}])assert.equal(rules.leerPanelNegocioReto(bad,'mes',false),null)
})
test('after edition preserve Dec chart and goal read-only, no fictional January data',()=>{
 const dates=Array.from({length:31},(_,i)=>({fecha:'2026-12-'+String(i+1).padStart(2,'0'),...(i===0?d1:i===1?d2:zero)}))
 const v=rules.leerPanelNegocioReto({...raw,hasta:'2026-12-31',hoy:'2027-01-04',dias:dates,meta_totales:total,meta:{mes:'2026-12',objetivo_usd_minor:'50000',revision:1,editable:false}},'mes',false)
 assert.equal(v.hasta,'2026-12-31');assert.equal(v.meta.mes,'2026-12');assert.equal(v.meta.facturacionUSD,3.51);assert.equal(v.meta.editable,false);assert.equal(v.meta.objetivoUSD,500);assert.equal(v.meta.objetivoARS,850000)
})
test('real own session and explicit pilot only: no foreign owner, no provider rows, private cache and fail-closed reads',async()=>{
 const f=fixture(),r=await f.route.GET(get('?periodo=7d'));assert.equal(r.status,200);assert.equal((await r.json()).periodo,'7d');assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(f.calls,[{name:'leer_reto_negocio_panel',args:{p_actor:actor,p_session:sessionId,p_test:false,p_periodo:'7d'}}])
 for(const opts of [{disabled:true},{noUser:true},{authError:{}},{inactive:true},{role:'admin'},{disabledOwner:true},{user:{email_confirmed_at:null}},{test:true},{affiliation:'pendiente'},{claimSubject:other},{session:'invalid'},{noConfig:true},{quarantineMissing:true}]){
  const x=fixture(opts);assert.notEqual((await x.route.GET(get())).status,200);assert.equal(x.calls.length,0)
 }
 for(const opts of [{authChanged:true},{revoked:true},{raw:{...raw,vista_previa:true}},{rpcError:{message:'private'}}])assert.notEqual((await fixture(opts).route.GET(get())).status,200)
 const pilot=fixture({test:true,testAllowed:true}),preview=await pilot.route.GET(get());assert.equal(preview.status,200);assert.equal((await preview.json()).vistaPrevia,true);assert.equal(pilot.calls[0].args.p_test,true)
 for(const q of ['?periodo=otro','?owner='+other,'?periodo=mes&periodo=7d','?periodo=7d&owner='+other]){const x=fixture();assert.equal((await x.route.GET(get(q))).status,400);assert.equal(x.calls.length,0)}
})
test('goal validated USD cents, exact month/revision only, same-origin POST and durable readback',async()=>{
 const input={mes:'2026-12',revision:0,objetivoUSD:'500,00'},f=fixture(),r=await f.route.POST(post(input))
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,meta:{mes:'2026-12',revision:1,objetivoUSD:500,objetivoARS:850000,facturacionUSD:3.51,editable:true}})
 assert.deepEqual(f.calls[0],{name:'guardar_reto_negocio_meta',args:{p_actor:actor,p_session:sessionId,p_test:false,p_mes:'2026-12',p_expected:0,p_objetivo:50000}})
 assert.equal(f.calls[1].args.p_periodo,'mes')
 for(const b of [{...input,owner_id:other},{...input,objetivoUSD:'0'},{...input,objetivoUSD:'1e4'},{...input,objetivoUSD:500},{...input,revision:-1},{...input,mes:'2026-13'},{...input,objetivoUSD:'1000000000.01'}]){const x=fixture();assert.equal((await x.route.POST(post(b))).status,400);assert.equal(x.calls.length,0)}
 const no=fixture();assert.equal((await no.route.POST(post(input,'https://evil.invalid'))).status,403);assert.equal(no.calls.length,0)
 const stale=fixture({saveResult:{status:'stale'}});assert.equal((await stale.route.POST(post(input))).status,409)
 const closed=fixture({saveResult:{status:'closed'}});assert.equal((await closed.route.POST(post(input))).status,409);assert.equal(closed.calls.length,1)
 const denied=fixture({saveResult:{status:'denied'}});assert.equal((await denied.route.POST(post(input))).status,403)
 const uncertain=fixture({saveResult:{status:'ok',mes:'2026-12',revision:3,objetivo_usd_minor:'50000'}});assert.equal((await uncertain.route.POST(post(input))).status,503)
})
