const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(file,deps={},globals={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','module','exports',...Object.keys(globals),code)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),m,m.exports,...Object.values(globals));return m.exports
}
const id=n=>`10000000-1000-4000-8000-${String(n).padStart(12,'0')}`
const accounts=load('src/lib/test-accounts.ts'),results=load('src/lib/results.ts'),pilot=load('src/lib/ranking-pilot.ts')
const general=load('src/lib/ranking-general.ts',{'./results':results,'./test-accounts':accounts})
const domain=load('src/lib/ranking-usd.ts',{'./results':results,'./ranking-pilot':pilot})
const today=new Date('2026-12-05T15:00:00Z')
const saleInput={id:id(9),issuer:' Tienda-Digital ',reference:' abc_123 ',commission:'25,50',commission_date:'2026-12-01'}
test('exact USD cents, dates prospectively in ART and normalized opaque references, no PII or extra fields',()=>{
 assert.deepEqual(domain.validarEnvioRankingUsd(saleInput,today),{id:id(9),issuer:'tienda-digital',reference:'ABC_123',claimed_usd_cents:2550,commission_date:'2026-12-01'})
 for(const diff of [{commission:'25,555'},{commission:'0'},{commission:'10000000000'},{commission:'ARS25'},{commission_date:'2026-11-30'},{commission_date:'2026-12-06'},{commission_date:'2026-12-00'},{reference:'person@example.com'},{issuer:'tienda con espacios'},{owner_id:id(1)}])assert.equal(domain.validarEnvioRankingUsd({...saleInput,...diff},today),null)
 assert.equal(domain.hoyArgentina(new Date('2026-12-01T02:59:59Z')),'2026-11-30')
 assert.equal(domain.clavePruebaRankingUsd(id(1),id(9),'a'.repeat(64)),`ranking-usd/${id(1)}/${id(9)}/${'a'.repeat(64)}.webp`)
})
test('human review amount is explicit and may differ from claimed; rejection/reversal never specify points',()=>{
 assert.deepEqual(domain.validarRevisionRankingUsd({id:id(9),action:'approved',verified:'12,34',reference:'ABC_123',confirmed:true}),{id:id(9),action:'approved',verified:1234,reference:'ABC_123'})
 for(const action of ['rejected','reversed'])assert.deepEqual(domain.validarRevisionRankingUsd({id:id(9),action,verified:null,reference:null,confirmed:true}),{id:id(9),action,verified:null,reference:null})
 for(const x of [{action:'approved',verified:null},{action:'approved',verified:'0'},{action:'rejected',verified:'100'},{action:'approved',verified:'12.34',confirmed:false}])assert.equal(domain.validarRevisionRankingUsd({id:id(9),confirmed:true,reference:'ABC_123',...x}),null)
})
function server({flag=true,profile={id:id(1),rol:'alumna',estado:'activa',tipo_usuario:'gratuito',desafio_socias_habilitada:false,socias_farmaci_habilitada:false},afiliadas=null,reto=null,rows=[],proofOwner=id(1)}={}){
 const calls=[]
 const profileData={perfiles:profile,accesos_afiliadas:afiliadas,reto_diciembre_membresias:reto}
 const ownQuery=t=>({select(){calls.push(['session',t]);return this},eq(){return this},maybeSingle:async()=>({data:profileData[t]})})
 const proofDigest='b'.repeat(64),proof={id:id(9),owner_id:proofOwner,proof_key:domain.clavePruebaRankingUsd(proofOwner,id(9),proofDigest),receipt_digest:proofDigest}
 const service={from(table){return {select(){calls.push(['service',table]);return this},order(){return this},limit(){return this},eq(){return this},in(){return this},maybeSingle:async()=>({data:proof}),then(resolve){return resolve({data:table==='perfiles'?[]:rows,count:rows.length})}}},storage:{from(bucket){return{download:async key=>{calls.push(['download',bucket,key]);return{data:new Blob(['fixture'],{type:'image/webp'})}}}}}}
 const api=load('src/lib/ranking-usd-server.ts',{
 'server-only':{},sharp:{default:require('sharp')},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:profile?{id:profile.id}:null}})},from:ownQuery})},'./supabase/admin':{isAdminSupabaseConfigured:()=>true,createAdminClient:()=>{calls.push(['service-client']);return service}},'./test-accounts':accounts,'./ranking-general':general,'./ranking-usd':domain
 },{process:{env:{SOCIAS_RANKING_GENERAL_ENABLED:'true',SOCIAS_RANKING_USD_ENABLED:flag?'true':'false'}}})
 return{...api,calls}
}
const baseProfile={id:id(1),rol:'alumna',estado:'activa',tipo_usuario:'gratuito',desafio_socias_habilitada:false,socias_farmaci_habilitada:false}
test('all approved contexts can submit without legacy Resultados grant; pure free and revoked-only cannot',async()=>{
 for(const fixture of [{profile:{...baseProfile,tipo_usuario:'socia'}},{profile:{...baseProfile,tipo_usuario:'desafio',desafio_socias_habilitada:true,desafio_socias_estado:'habilitada'}},{profile:{...baseProfile,socias_farmaci_habilitada:true}},{reto:{usuaria_id:id(1),estado:'aprobada'}},{afiliadas:{usuaria_id:id(1),habilitada:true}}]){
  const s=server(fixture);const auth=await s.autorizarRankingUsd();assert.equal(auth.admin,false);assert.ok(auth.db)
  assert.doesNotMatch(JSON.stringify(s.calls),/accesos_resultados/)
 }
 for(const fixture of [{},{flag:false},{reto:{usuaria_id:id(1),estado:'revocada'}},{profile:{...baseProfile,estado:'pausada',tipo_usuario:'socia'}},{profile:null}]){
  const s=server(fixture),auth=await s.autorizarRankingUsd();assert.ok(auth.error);assert.ok(!s.calls.some(c=>c[0]==='service-client'))
 }
})
test('private proof only owned or Flor, unrelated owner denied before storage; sanitized image valid',async()=>{
 const s=server({profile:{...baseProfile,tipo_usuario:'socia'},proofOwner:id(2)})
 const auth=await s.autorizarRankingUsd();assert.equal((await s.abrirPruebaUsd(auth,id(9))).status,404);assert.ok(!s.calls.some(c=>c[0]==='download'))
 const own=server({profile:{...baseProfile,tipo_usuario:'socia'}}),ok=await own.abrirPruebaUsd(await own.autorizarRankingUsd(),id(9));assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store')
 const sharp=require('sharp'),png=await sharp({create:{width:24,height:16,channels:3,background:'#fff'}}).png().toBuffer()
 const san=await own.normalizarPruebaUsd(png,'image/png'),meta=await sharp(san).metadata()
 assert.equal(meta.format,'webp');assert.equal(meta.width,24);assert.equal(meta.height,16)
 await assert.rejects(own.normalizarPruebaUsd(png,'image/jpeg'))
 const digest=own.digestsRankingUsd('tienda','ABC',png)
 assert.equal(digest.referenceDigest.length,64);assert.equal(digest.receiptDigest.length,64)
})
const savedBase={id:id(9),owner_id:id(1),issuer:'tienda-digital',commission_date:'2026-12-01',claimed_usd_cents:2550,verified_usd_cents:null,state:'pending',submitted_at:'2026-12-01T05:00:00Z'}
test('student list DTO does not serialize owners, raw refs, digests or proof keys',async()=>{
 const s=server({profile:{...baseProfile,tipo_usuario:'socia'},rows:[{...savedBase,proof_key:'private',receipt_digest:'digest'}]})
 const auth=await s.autorizarRankingUsd(),dto=await s.leerVentasUsd(auth)
 assert.deepEqual(dto,[{id:id(9),issuer:'tienda-digital',commission_date:'2026-12-01',claimed_usd_cents:2550,verified_usd_cents:null,state:'pending',submitted_at:'2026-12-01T05:00:00Z'}])
})
function route({admin=false,duplicate=false,existing=null,rpcError=false,authError=false}={}){
 const calls=[];let saved=existing
 const digest='a'.repeat(64),ref='b'.repeat(64)
 const auth={admin,user:{id:admin?id(2):id(1)},db:{
  from(table){return{select(){return this},eq(){return this},maybeSingle:async()=>({data:duplicate?{id:id(99)}:null})}},
  storage:{from(bucket){return{upload:async(key,bytes,opts)=>{calls.push(['upload',bucket,key,opts]);return{error:null}}}}},
  rpc:async(name,args)=>{calls.push(['rpc',name,args]);if(name==='ranking_usd_submit')saved={...savedBase,reference_digest:ref,receipt_digest:digest,proof_key:args.p_proof_key};else saved={...savedBase,verified_usd_cents:args.p_verified_usd_cents,state:args.p_action};return{data:saved.state,error:rpcError?{}:null}}
 }}
 const real=server()
 const endpoint=load('src/app/api/ranking-usd/route.ts',{
 '@/lib/ranking-usd-server':{autorizarRankingUsd:async()=>authError?{error:Response.json({}, {status:403})}:auth,leerVentaUsd:async()=>saved,leerVentasUsd:async()=>[],resumenVentaUsd:real.resumenVentaUsd,rankingUsdJson:real.rankingUsdJson,normalizarPruebaUsd:async()=>Buffer.from('fixture'),digestsRankingUsd:()=>({referenceDigest:ref,receiptDigest:digest}),hashReferenciaRankingUsd:(_issuer,reference)=>reference==='ABC_123'?ref:'c'.repeat(64),coincideVentaUsd:real.coincideVentaUsd},
 '@/lib/ranking-usd':{...domain,validarEnvioRankingUsd:value=>domain.validarEnvioRankingUsd(value,today)},
 '@/lib/class-cover-server':{leerImagenAcotada:async req=>new Uint8Array(await req.arrayBuffer()),ImagenDemasiadoGrande:class extends Error{}},'@/lib/metrics':{origenMetricasPermitido:(origin,url)=>origin===new URL(url).origin},'@/lib/test-accounts':accounts
 })
 const submit=()=>{
  const form=new FormData();for(const [k,v] of Object.entries(saleInput))form.set(k,v);form.set('proof',new Blob(['fixture'],{type:'image/png'}),'fixture.png')
  return endpoint.POST(new Request('https://example.invalid/api/ranking-usd',{method:'POST',headers:{origin:'https://example.invalid'},body:form}))
 }
 const review=(input)=>endpoint.POST(new Request('https://example.invalid/api/ranking-usd',{method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json'},body:JSON.stringify(input)}))
 return{...endpoint,submit,review,calls}
}
test('new submission uploads canonical existing private bucket prefix, exact RPC args, readback and no duplicate upload',async()=>{
 const r=route(),res=await r.submit();assert.equal(res.status,200);assert.equal((await res.json()).venta.state,'pending')
 assert.equal(r.calls[0][1],'resultados');assert.equal(r.calls[0][2],domain.clavePruebaRankingUsd(id(1),id(9),'a'.repeat(64)))
 assert.deepEqual(r.calls[1],['rpc','ranking_usd_submit',{p_actor:id(1),p_id:id(9),p_commission_date:'2026-12-01',p_issuer:'tienda-digital',p_reference_digest:'b'.repeat(64),p_receipt_digest:'a'.repeat(64),p_proof_key:domain.clavePruebaRankingUsd(id(1),id(9),'a'.repeat(64)),p_claimed_usd_cents:2550}])
 assert.equal((await r.submit()).status,200);assert.equal(r.calls.length,2)
 const dupe=route({duplicate:true});assert.equal((await dupe.submit()).status,409);assert.deepEqual(dupe.calls,[])
 const uncertain=route({rpcError:true});assert.equal((await uncertain.submit()).status,200);assert.equal(uncertain.calls.length,2)
})
test('Flor approves explicit verified USD different from claim, exact session identity; learner cannot review',async()=>{
 const admin=route({admin:true,existing:{...savedBase,reference_digest:'b'.repeat(64)}}),cmd={id:id(9),action:'approved',verified:'12,34',reference:'ABC_123',confirmed:true}
 const wrong=route({admin:true,existing:{...savedBase,reference_digest:'b'.repeat(64)}});assert.equal((await wrong.review({...cmd,reference:'OTHER123'})).status,409);assert.deepEqual(wrong.calls,[])
 const result=await admin.review(cmd);assert.equal(result.status,200);assert.equal((await result.json()).venta.verified_usd_cents,1234)
 assert.deepEqual(admin.calls,[['rpc','ranking_usd_review',{p_actor:id(2),p_id:id(9),p_action:'approved',p_verified_usd_cents:1234}]])
 const learner=route();assert.equal((await learner.review(cmd)).status,415);assert.deepEqual(learner.calls,[])
})
