/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const rules=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':rules})
const id='00000000-0000-4000-8000-000000000011',owner='00000000-0000-4000-8000-000000000012',admin='00000000-0000-4000-8000-000000000013'
const row={id,owner_id:owner,origin:'whop',provider:'whop',is_test:false,sale_date:'2026-12-02',gross_currency:'ARS',claimed_gross_minor:170000,commission_currency:'ARS',claimed_commission_minor:51000,state:'approved',revision:2,submitted_at:'2026-12-02T12:00:00Z'}
const credit={sale_id:id,owner_id:owner,kind:'credit',gross_ars_minor:170000,gross_usd_minor:0,commission_ars_minor:51000,commission_usd_minor:0,commission_known:true,commission_currency:'ARS'}
function fixture(opts={}){
 const calls=[]
 const db={from(table){const q={select(){return q},in(){return q},eq(){return q},then(resolve){return resolve(table==='perfiles'?{data:[{id:owner,nombre:'Fixture'}]}:{data:opts.noCredit?[]:[credit],count:opts.noCredit?0:1})}};return q},rpc:async(name,args)=>{calls.push([name,args]);if(name==='reto_whop_sales_review_flags')return {data:opts.bad??[{sale_id:id,reason:opts.reason??'clear'}],error:opts.error??null};throw Error('Unexpected RPC')}}
 const m=load('src/lib/reto-business-sales-server.ts',{'server-only':{},'./supabase/server':{},'./supabase/admin':{},'./reto-affiliate-gate-server':{},'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-test-pilot':{},'./reto-catalogo':rules,'./reto-experience':{retoExperienciaNuevaPara:()=>true},'./ranking-usd-server':{},'./reto-business-server':{},'./reto-business':business})
 const auth={admin:opts.admin===true,user:{id:opts.admin?admin:owner},test:false,db}
 return {m,auth,calls,db}
}
test('held Whop sale remains approved history but contributes no verified money and admin sees only a fixed reason',async()=>{
 for(const reason of business.RETO_MOTIVOS_REVISION_PROVEEDOR){
  const f=fixture({reason}),[v]=await f.m.proyectarVentasReto(f.auth,[row])
  assert.equal(v.state,'approved');assert.equal(v.providerReview,true);assert.equal(v.verifiedGrossMinor,null);assert.equal(v.verifiedCommissionMinor,null);assert.equal(v.verifiedCommissionCurrency,null);assert.equal(v.providerReviewReason,undefined)
  assert.deepEqual(f.calls,[['reto_whop_sales_review_flags',{p_sale_ids:[id],p_owner:owner}]])
  const a=fixture({reason,admin:true}),[adminRow]=await a.m.proyectarVentasReto(a.auth,[row]);assert.equal(adminRow.providerReviewReason,reason);assert.equal(adminRow.nombre,'Fixture');assert.deepEqual(a.calls[0][1],{p_sale_ids:[id],p_owner:null});assert.doesNotMatch(JSON.stringify(adminRow),/pay_|aff_|user_/)
 }
 const f=fixture(),[ok]=await f.m.proyectarVentasReto(f.auth,[row]);assert.equal(ok.verifiedGrossMinor,170000);assert.equal(ok.verifiedCommissionMinor,51000);assert.equal(ok.providerReview,undefined)
})
test('missing/foreign/malformed provider review read is not fabricated revenue; manual Whop declarations unchanged',async()=>{
 for(const options of [{error:{}},{bad:[]},{bad:[{sale_id:owner,reason:'clear'}]},{bad:[{sale_id:id,reason:'untrusted text'}]},{bad:[{sale_id:id,reason:'clear'},{sale_id:id,reason:'clear'}]}]){
  const f=fixture(options);await assert.rejects(f.m.proyectarVentasReto(f.auth,[row]),/provider review/)
 }
 const missing=fixture({reason:'import_unverified',noCredit:true}),[held]=await missing.m.proyectarVentasReto(missing.auth,[row]);assert.equal(held.providerReview,true);assert.equal(held.verifiedGrossMinor,null)
 const manual=fixture(),[m]=await manual.m.proyectarVentasReto(manual.auth,[{...row,origin:'manual',state:'reversed'}]);assert.equal(m.verifiedGrossMinor,170000);assert.equal(m.providerReview,undefined);assert.deepEqual(manual.calls,[])
})
test('configured Whop ingestion cannot read totals through an absent quarantine schema',async()=>{
 const m=load('src/lib/reto-business-server.ts',{'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{},'./supabase/admin':{},'./reto-affiliate-gate-server':{},'./test-accounts':{},'./catalogo-test-pilot':{},'./reto-catalogo':rules,'./reto-experience':{},'./reto-business':business})
 let n=0;const db={rpc:async(name)=>{n++;assert.equal(name,'reto_whop_financial_reads_ready');return {data:true}}}
 assert.equal(await m.comprobarLecturaFinancieraWhopReto(db,{}),true);assert.equal(n,0)
 for(const flag of ['SOCIAS_RETO_WHOP_SYNC_ENABLED','SOCIAS_RETO_WHOP_INBOX_ENABLED','SOCIAS_RETO_WHOP_AUTO_WORKER_ENABLED','SOCIAS_RETO_WHOP_AUTO_QUARANTINE_READY']){
  assert.equal(await m.comprobarLecturaFinancieraWhopReto(db,{[flag]:'true'}),true)
  assert.equal(await m.comprobarLecturaFinancieraWhopReto({rpc:async()=>({error:{}})},{[flag]:'true'}),false)
 }
})
test('held history cards disclose no original amounts or false approval; admin fixed reason displayed',async()=>{
 const f=fixture({reason:'refund_or_dispute',admin:true}),[v]=await f.m.proyectarVentasReto(f.auth,[row])
 const C=load('src/components/reto/RetoVentasCliente.tsx',{'next/navigation':{},'@/components/SuccessCelebration':{},'@/lib/reto-business':business,'@/components/pedidos/MisPedidos':{},'./ComisionesInternas':{default:()=>null},'./RetoVentas.module.css':{default:new Proxy({},{get:(_,k)=>String(k)})}}).TarjetaVentaReto
 const h=renderToStaticMarkup(React.createElement(C,{venta:v}));assert.match(h,/En revisión/);assert.match(h,/Devolución o disputa/);assert.match(h,/No se incluye en facturación/);assert.doesNotMatch(h,/Facturado|Comisión ganada|1.700|510/)
})
test('migration requires private baseline ACL/hashes and filters every existing total without touching ledger or activating worker',()=>{
 const sql=read('supabase/migrations/20261203031600_reto_whop_financial_read_quarantine.sql')
 assert.match(sql,/i\.owner_id is distinct from s\.owner_id/);assert.match(sql,/i\.proof_digest/);assert.match(sql,/j\.risk_reason='refund_or_dispute'/);assert.match(sql,/j\.status<>'done'/)
 assert.equal((sql.match(/s\.origin='manual' or \(s\.origin='whop' and public\.reto_whop_sale_review_reason\(s\.id\)='clear'\)/g)||[]).length,2)
 assert.match(sql,/public\.reto_business_test_totals\(uuid\)/);assert.match(sql,/md5\(p\.prosrc\)/);assert.match(sql,/revoke all on function[^;]+from public,anon,authenticated,service_role/);assert.match(sql,/not quarantine_ready/)
 assert.doesNotMatch(sql,/update public\.reto_whop_inbox_control|\b(?:insert into|update|delete from) public\.(reto_business_ledger|reto_business_sales|reto_business_reviews)/i)
})
