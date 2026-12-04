/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const rules=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':rules}),owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',sessionId='00000000-0000-4000-8000-000000000005',adminId='00000000-0000-4000-8000-000000000004'
const normalized=Buffer.from('synthetic-normalized-receipt'),digest='a'.repeat(64),refHash=value=>value==='Sale_123'?'b'.repeat(64):'c'.repeat(64)
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
class TooLarge extends Error{}
function httpFixture(opts={}){
 let row=opts.row??null,uploads=0,rpcs=0,proofCalls=0;const duplicateQueries=[]
 const auth={user:{id:opts.admin?adminId:owner},admin:opts.admin===true,test:opts.test===true,db:{from(){const filters={};duplicateQueries.push(filters);const q={select(){return q},eq(k,v){filters[k]=v;return q},async maybeSingle(){const candidate=opts.duplicateRow;return {data:candidate?Object.entries(filters).every(([k,v])=>candidate[k]===v)?{id:candidate.id}:null:opts.duplicate?{id:other}:null,error:null}}};return q},storage:{from(){return {async upload(){uploads++;return {error:opts.uploadError?{statusCode:'503'}:opts.collision?{statusCode:'409'}:null}},async download(){return {data:new Blob([opts.wrongCollision?'wrong':normalized],{type:'image/webp'}),error:null}}}}},async rpc(name,args){rpcs++;if(name==='reto_business_submit_manual'){if(!opts.rpcError||opts.committed)row={id:args.p_id,owner_id:args.p_actor,origin:'manual',is_test:auth.test,provider:args.p_provider,reference_digest:args.p_reference_digest,sale_date:args.p_sale_date,gross_currency:args.p_gross_currency,claimed_gross_minor:args.p_gross_minor,commission_currency:args.p_commission_currency,claimed_commission_minor:args.p_commission_minor,receipt_digest:args.p_receipt_digest,proof_key:args.p_proof_key,state:'pending',revision:1};return {data:opts.rpcError?null:'pending',error:opts.rpcError?{}:null}}if(!opts.stale&&row.revision===args.p_revision)row={...row,state:args.p_action,revision:row.revision+1,verifiedGrossMinor:args.p_gross_minor===null?row.verifiedGrossMinor:args.p_gross_minor+(opts.badReadback?1:0),verifiedCommissionMinor:args.p_commission_minor,verifiedCommissionCurrency:args.p_commission_currency,reviewRejectionReason:args.p_reason};return {data:opts.stale?'conflict':args.p_action,error:null}}}}
 const coincide=(a,b)=>Object.entries(b).every(([k,v])=>a[k]===v)
 const m=load('src/lib/reto-business-sales-http.ts',{'./reto-catalogo':rules,'./supabase/server':{createClient:async()=>({auth:{getClaims:async()=>({data:{claims:{sub:opts.badSession?other:auth.user.id,session_id:sessionId}},error:null})}})},'server-only':{},'./class-cover-server':{leerImagenAcotada:async(req,max)=>{const bytes=new Uint8Array(await req.arrayBuffer());if(bytes.length>max)throw new TooLarge();return bytes},ImagenDemasiadoGrande:TooLarge},'./reto-business-sales-server':{autorizarVentasReto:async()=>opts.freshDenied?{error:json({error:'Access changed'},403)}:auth,ventasRetoJson:json,leerVentaReto:async(_a,saleId)=>row?.id===saleId?row:null,proyectarVentasReto:async(_a,rows)=>rows.map(x=>({...x})),prepararPruebaReto:async()=>{proofCalls++;if(opts.invalidImage)throw Error('invalid');return {normalized,referenceDigest:refHash('Sale_123'),receiptDigest:digest}},coincideEnvioReto:coincide},'./reto-prizes-server':{reconciliarPremiosReto:async()=>true},'./reto-business-server':{hashReferenciaNegocioReto:(_p,r)=>refHash(r)},'./reto-business':{...business,validarVentaManualReto:v=>business.validarVentaManualReto(v,new Date('2026-12-02T12:00:00Z'))}})
 return {m,auth,duplicateQueries,get row(){return row},get uploads(){return uploads},get rpcs(){return rpcs},get proofCalls(){return proofCalls}}
}
function request(fields={}){const data={id,provider:'hotmart',reference:'Sale_123',sale_date:'2026-12-01',gross:'1700',currency:'ARS',commission:'',commission_currency:'',...fields},form=new FormData();for(const [k,v]of Object.entries(data))form.set(k,String(v));form.set('proof',new Blob(['synthetic-original'],{type:'image/png'}),'proof.png');return new Request('https://app.sociasdigitales.com/api/reto-diciembre/ventas',{method:'POST',headers:{origin:'https://app.sociasdigitales.com'},body:form})}
test('manual intake is exact, own, image-bounded and preserves idempotency across ambiguous outcomes',async()=>{
 const f=httpFixture(),first=await f.m.enviarVentaReto(f.auth,request());assert.equal(first.status,200);assert.equal(f.row.state,'pending');assert.equal(f.row.owner_id,owner);assert.equal(f.row.claimed_gross_minor,170000);assert.equal(f.row.claimed_commission_minor,null);assert.equal(f.uploads,1);assert.equal(f.rpcs,1)
 assert.equal((await f.m.enviarVentaReto(f.auth,request())).status,200);assert.equal(f.uploads,1);assert.equal(f.rpcs,1)
 assert.equal((await f.m.enviarVentaReto(f.auth,request({gross:'1800'}))).status,409)
 const ambiguous=httpFixture({rpcError:true,committed:true});assert.equal((await ambiguous.m.enviarVentaReto(ambiguous.auth,request())).status,200);assert.equal(ambiguous.row.state,'pending')
 const failed=httpFixture({rpcError:true});assert.equal((await failed.m.enviarVentaReto(failed.auth,request())).status,503);assert.equal(failed.uploads,1);assert.equal(failed.row,null)
})
test('no overposting, duplicate reference, revoked access or invalid receipt can create a sale',async()=>{
 for(const fields of [{owner_id:other},{is_test:true},{state:'approved'},{puntos:999}]){const f=httpFixture();assert.equal((await f.m.enviarVentaReto(f.auth,request(fields))).status,400);assert.equal(f.rpcs,0);assert.equal(f.uploads,0)}
 for(const [opts,status]of [[{duplicate:true},409],[{freshDenied:true},403],[{invalidImage:true},422],[{uploadError:true},503],[{collision:true,wrongCollision:true},409]]){const f=httpFixture(opts);assert.equal((await f.m.enviarVentaReto(f.auth,request())).status,status);assert.equal(f.row,null);assert.equal(f.rpcs,0)}
 const collision=httpFixture({collision:true});assert.equal((await collision.m.enviarVentaReto(collision.auth,request())).status,200)
 const f=httpFixture(),huge=new Request('https://app.sociasdigitales.com/api/reto-diciembre/ventas',{method:'POST',headers:{'content-type':'multipart/form-data; boundary=x'},body:new Uint8Array(business.RETO_BUSINESS_MAX_PROOF+32001)});assert.equal((await f.m.enviarVentaReto(f.auth,huge)).status,413)
 assert.equal(f.m.origenVentasReto(new Request('https://app.sociasdigitales.com/api/reto-diciembre/ventas',{method:'POST',headers:{origin:'https://evil.invalid'}})),false)
})
test('QA and real submissions have separate duplicate scopes; duplicates within the same scope are still rejected',async()=>{
 const candidate={id:other,provider:'hotmart',reference_digest:refHash('Sale_123'),receipt_digest:digest,is_test:true}
 const real=httpFixture({duplicateRow:candidate});assert.equal((await real.m.enviarVentaReto(real.auth,request())).status,200);assert.equal(real.uploads,1);assert.equal(real.row.is_test,false);assert.ok(real.duplicateQueries.every(q=>q.is_test===false))
 const qa=httpFixture({test:true,duplicateRow:{...candidate,is_test:false}});assert.equal((await qa.m.enviarVentaReto(qa.auth,request())).status,200);assert.equal(qa.row.is_test,true);assert.ok(qa.duplicateQueries.every(q=>q.is_test===true))
 for(const testScope of [false,true]){const f=httpFixture({test:testScope,duplicateRow:{...candidate,is_test:testScope}});assert.equal((await f.m.enviarVentaReto(f.auth,request())).status,409);assert.equal(f.uploads,0);assert.equal(f.rpcs,0)}
})
test('manual review requires authenticated admin, exact receipt reference, CAS and confirmed verified readback',async()=>{
 const pending=httpFixture();await pending.m.enviarVentaReto(pending.auth,request());const row=pending.row
 const cmd={id,revision:1,action:'approved',confirmed:true,gross:'1700',reference:'Sale_123',commission:null,commission_currency:null,reason:null,verifiedExternally:true}
 const review=(m,c=cmd)=>new Request('https://app.sociasdigitales.com/api/admin/reto-diciembre/ventas',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c)})
 const noAdmin=httpFixture({row});assert.equal((await noAdmin.m.revisarVentaReto(noAdmin.auth,review(noAdmin.m))).status,403)
 const wrong=httpFixture({admin:true,row});assert.equal((await wrong.m.revisarVentaReto(wrong.auth,review(wrong.m,{...cmd,reference:'Other_123'}))).status,409);assert.equal(wrong.rpcs,0)
 const f=httpFixture({admin:true,row});assert.equal((await f.m.revisarVentaReto(f.auth,review(f.m))).status,200);assert.equal(f.row.state,'approved');assert.equal(f.row.verifiedGrossMinor,170000);assert.equal(f.row.verifiedCommissionMinor,null)
 for(const opts of [{stale:true},{badReadback:true}]){const f=httpFixture({admin:true,row,...opts});assert.equal((await f.m.revisarVentaReto(f.auth,review(f.m))).status,409)}
 const reverse={...cmd,revision:2,action:'reversed',gross:null,reference:null,verifiedExternally:false};assert.equal((await f.m.revisarVentaReto(f.auth,review(f.m,reverse))).status,200);assert.equal(f.row.revision,3)
})
function serviceFixture(opts={}){
 const user={id:owner,email:'fixture@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false,...opts.user},row={id,owner_id:owner,origin:'manual',is_test:opts.test===true,provider:'whop',reference_digest:refHash('Sale_123'),sale_date:'2026-12-01',gross_currency:'ARS',claimed_gross_minor:170000,commission_currency:null,claimed_commission_minor:null,receipt_digest:digest,proof_key:business.clavePruebaNegocioReto(owner,id,digest),state:'pending',revision:1,submitted_at:'2026-12-01T12:00:00Z',...opts.row}
 let downloads=0,affiliationReads=0
 function from(table){let filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},in(k,v){filters[k]=v;return q},async maybeSingle(){if(table==='perfiles')return {data:{id:owner,rol:opts.admin?'admin':'alumna',estado:opts.inactive?'pausada':'activa'},error:null};return {data:row.owner_id===filters.owner_id||!filters.owner_id?row:null,error:null}},then(resolve){
  if(table==='reto_business_reviews'){
   const data=opts.reviews??[];return resolve({data,count:data.length,error:null})
  }
  if(table==='perfiles'&&filters.id){const data=[{id:row.owner_id,nombre:'Socia prueba'}];return resolve({data,count:data.length,error:null})}
  return resolve({data:[],count:0,error:null})
 }};return q}
 const auth={user,admin:false,test:opts.test===true,db:{from,storage:{from:()=>({download:async()=>{downloads++;return {data:new Blob([normalized],{type:'image/webp'}),error:null}}})}}}
 const m=load('src/lib/reto-business-sales-server.ts',{'./reto-experience':{retoExperienciaNuevaPara:()=>opts.nonPilot!==true},'server-only':{},'node:crypto':require('node:crypto'),'./supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user},error:null})},from})},'./supabase/admin':{createAdminClient:()=>auth.db,isAdminSupabaseConfigured:()=>true},'./reto-affiliate-gate-server':{leerMiAfiliacionReto:async()=>{affiliationReads++;return {estado:opts.denied?'sin_acceso':opts.affiliation??'verificada'}}},'./test-accounts':{esCuentaPrueba:()=>opts.test===true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>opts.testAllowed===true},'./reto-catalogo':rules,'./ranking-usd-server':{normalizarPruebaUsd:opts.normalize??(async()=>normalized)},'./reto-business-server':{hashReferenciaNegocioReto:refHash},'./reto-business':business})
 return {m,auth,row,get affiliationReads(){return affiliationReads},get downloads(){return downloads}}
}
test('sales authorization isolates real Reto, active administrators and the explicitly permitted QA intake',async()=>{
 process.env.SOCIAS_RETO_BUSINESS_ENABLED='true';process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='true'
 for(const opts of [{nonPilot:true},{user:{email_confirmed_at:null}},{user:{is_anonymous:true}},{inactive:true},{denied:true},{test:true},{admin:true}])assert.ok((await serviceFixture(opts).m.autorizarVentasReto()).error)
 assert.equal((await serviceFixture({test:true,testAllowed:true}).m.autorizarVentasReto()).test,true)
 assert.equal((await serviceFixture({admin:true}).m.autorizarVentasReto('admin')).admin,true)
 assert.equal((await serviceFixture().m.autorizarVentasReto('admin')).error.status,403)
})
test('proof responses use a validated private key, same owner and noncacheable bytes, never a public storage URL',async()=>{
 const f=serviceFixture(),r=await f.m.abrirPruebaReto(f.auth,id);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('content-type'),'image/webp');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(f.downloads,1)
 for(const row of [{owner_id:other},{proof_key:'https://evil.invalid/receipt'},{receipt_digest:'bad'}]){const f=serviceFixture({row});assert.equal((await f.m.abrirPruebaReto(f.auth,id)).status,404);assert.equal(f.downloads,0)}
 assert.equal(f.m.coincideEnvioReto({claimed_commission_minor:null},{claimed_commission_minor:0}),false)
})
test('receipt digest uses actual canonical WebP bytes, so PNG metadata changes do not create a new receipt identity',async()=>{
 const sharp=require('sharp'),crypto=require('node:crypto')
 const normalize=load('src/lib/ranking-usd-server.ts',{'server-only':{},sharp:{default:sharp},'next/navigation':{},'./supabase/server':{},'./supabase/admin':{},'./test-accounts':{},'./ranking-general':{},'./ranking-usd':{RANKING_USD_MAX_PROOF:business.RETO_BUSINESS_MAX_PROOF}}).normalizarPruebaUsd
 const a=await sharp({create:{width:4,height:4,channels:3,background:'#ffffff'}}).png().toBuffer(),b=await sharp(a).withMetadata({exif:{IFD0:{Artist:'synthetic-regression'}}}).png().toBuffer(),different=await sharp({create:{width:4,height:4,channels:3,background:'#0000ff'}}).png().toBuffer()
 assert.notDeepEqual(a,b)
 const f=serviceFixture({normalize}),one=await f.m.prepararPruebaReto('whop','Sale_123',a,'image/png'),two=await f.m.prepararPruebaReto('whop','Sale_123',b,'image/png'),third=await f.m.prepararPruebaReto('whop','Other_123',different,'image/png')
 assert.deepEqual(one.normalized,two.normalized);assert.equal(one.receiptDigest,two.receiptDigest);assert.equal(one.receiptDigest,crypto.createHash('sha256').update(one.normalized).digest('hex'));assert.notEqual(one.receiptDigest,third.receiptDigest)
})
test('new routes are same-origin, bounded and leave all protected data and QA out of exports and ranking',()=>{
 for(const file of ['src/app/api/reto-diciembre/ventas/route.ts','src/app/api/admin/reto-diciembre/ventas/route.ts'])assert.match(read(file),/origenVentasReto\(request\)/)
 const css=read('src/components/reto/RetoVentas.module.css');assert.match(css,/min-height:44px/);assert.match(css,/font-size:16px/);assert.doesNotMatch(css,/backdrop-filter|overflow-x:hidden/)
 const sql=read('supabase/migrations/20261202211956_reto_business_revenue_ledger.sql');assert.match(sql,/not s.is_test/);assert.match(sql,/is_test=\(owner_id=/);assert.match(sql,/reto_business_test_totals/)
 assert.match(read('src/components/reto/RetoVentasCliente.tsx'),/Cuenta de prueba · fuera del ranking/)
})

test('new sales endpoints deny nonpilot owners and admin targets before returning sales or private proofs',async()=>{
 const own=serviceFixture({nonPilot:true});assert.equal((await own.m.autorizarVentasReto()).error.status,403)
 const admin=serviceFixture({admin:true,nonPilot:true});admin.auth.admin=true;assert.equal((await admin.m.autorizarVentasReto('admin')).admin,true);assert.equal(await admin.m.leerVentaReto(admin.auth,id),null);assert.equal((await admin.m.abrirPruebaReto(admin.auth,id)).status,404);assert.equal(admin.downloads,0)
 await assert.rejects(admin.m.proyectarVentasReto(admin.auth,[admin.row]),/Invalid history/)
})

test('QA own sales and receipt authorization also require approved verified affiliation, not only the test pilot',async()=>{
 process.env.SOCIAS_RETO_BUSINESS_ENABLED='true';process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='true'
 for(const affiliation of ['pendiente','sin_conectar','sin_acceso','error']){for(const scope of ['own','proof']){const f=serviceFixture({test:true,testAllowed:true,affiliation});assert.equal((await f.m.autorizarVentasReto(scope)).error.status,403);assert.equal(f.affiliationReads,1);assert.equal(f.downloads,0)}}
 const active=serviceFixture({test:true,testAllowed:true});assert.equal((await active.m.autorizarVentasReto('own')).test,true);assert.equal(active.affiliationReads,1)
})

test('manual Whop screenshot claims and approvals are denied before file, ledger or review writes',async()=>{
 const f=httpFixture();assert.equal((await f.m.enviarVentaReto(f.auth,request({provider:'whop'}))).status,409);assert.equal(f.proofCalls,0);assert.equal(f.uploads,0);assert.equal(f.rpcs,0)
 const ordinary=httpFixture();await ordinary.m.enviarVentaReto(ordinary.auth,request())
 const row={...ordinary.row,provider:'whop'},body={id,revision:1,action:'approved',confirmed:true,gross:'1700',reference:'Sale_123',commission:null,commission_currency:null,reason:null,verifiedExternally:true}
 const review=x=>new Request('https://app.sociasdigitales.com/api/admin/reto-diciembre/ventas',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)})
 const admin=httpFixture({admin:true,row});assert.equal((await admin.m.revisarVentaReto(admin.auth,review(body))).status,409);assert.equal(admin.rpcs,0)
 const rejection={...body,action:'rejected',gross:null,reference:null,reason:'No se verificó la operación.',verifiedExternally:false}
 const denied=httpFixture({admin:true,row,badSession:true});assert.equal((await denied.m.revisarVentaReto(denied.auth,review(rejection))).status,403);assert.equal(denied.rpcs,0)
 assert.equal((await admin.m.revisarVentaReto(admin.auth,review({...rejection,reason:null}))).status,400);assert.equal(admin.rpcs,0)
 assert.equal((await admin.m.revisarVentaReto(admin.auth,review(rejection))).status,200);assert.equal(admin.row.state,'rejected');assert.equal(admin.row.reviewRejectionReason,rejection.reason)
 assert.equal((await admin.m.revisarVentaReto(admin.auth,review({...rejection,reason:'Motivo diferente.'}))).status,409)
})
test('only already-authorized own/admin rejected sale reason is projected, old reason null remains readable',async()=>{
 for(const reason of ['No se verificó la operación.',null]){
  const x=serviceFixture({row:{state:'rejected',revision:2},reviews:[{sale_id:id,revision:2,rejection_reason:reason}]})
  const dto=(await x.m.proyectarVentasReto(x.auth,[x.row]))[0]
  assert.equal(dto.reviewRejectionReason,reason);assert.equal(dto.actor_id,undefined);assert.equal(dto.proof_key,undefined)
 }
 for(const reviews of [[],[{sale_id:other,revision:2,rejection_reason:'Ajena'}],[{sale_id:id,revision:1,rejection_reason:'Anterior'}],[{sale_id:id,revision:2,rejection_reason:'bad\nline'}]]){
  const x=serviceFixture({row:{state:'rejected',revision:2},reviews});await assert.rejects(x.m.proyectarVentasReto(x.auth,[x.row]),/review/i)
 }
 const foreign=serviceFixture({row:{state:'rejected',revision:2,owner_id:other},reviews:[{sale_id:id,revision:2,rejection_reason:'Ajena'}]});await assert.rejects(foreign.m.proyectarVentasReto(foreign.auth,[foreign.row]),/Invalid history/)
 const pending=serviceFixture();assert.equal((await pending.m.proyectarVentasReto(pending.auth,[pending.row]))[0].reviewRejectionReason,undefined)
})
