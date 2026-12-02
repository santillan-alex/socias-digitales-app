/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',owner='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',A='prod_fixtureA',B='prod_fixtureB',now=Date.now(),code='fixture-code'
const reto=load('src/lib/reto-catalogo.ts'),photo=load('src/lib/whop-photo.ts'),conn={WHOP_EXPECTED_BUSINESS:seller},mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':conn,'./whop-photo':photo}),native=load('src/lib/whop-personal-native-links.ts',{'./whop-public-catalog':mirror,'./reto-catalogo':reto})
const rules=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':conn,'./whop-public-catalog':mirror,'./whop-personal-native-links':native,'./reto-catalogo':reto})
const internal=load('src/lib/whop-single-affiliate-internal.ts',{'server-only':{},'./whop-connection':conn,'./whop-personal-native-links':native,'./whop-single-affiliate':rules})
const product=(id,variant,slug)=>({productId:id,variantId:variant,title:'Foto sintética',priceARS:'20000',productoUrl:'https://whop.com/mujerblack/'+slug})
const snapshot={key:'mujerblack',revision:7,observed_at:new Date(now).toISOString(),items:[product(A,'plan_fixtureA','cartera-a'),product(B,'plan_fixtureB','cartera-b')]}
const reference=snapshot.items[0].productoUrl+'?a='+code,input={action:'submit',expected:null,consentVersion:2,reference}
const api={data:[{id:'aff_fixture',company:{id:seller},status:'active',user:{id:'user_fixture',username:code}}],page_info:{has_next_page:false}}
const binding={sellerId:seller,affiliateId:'aff_fixture',userId:'user_fixture',code}
test('one original reference or code; provider exact active unique seller/user binding',()=>{
 assert.deepEqual(rules.parseSingleReference(reference),{reference,code});assert.deepEqual(rules.parseSingleReference(code),{reference:code,code});assert.equal(rules.parseSingleCodeInput({...input,ownerId:owner}),null);assert.equal(rules.parseSingleCodeInput({...input,consentVersion:1}),null)
 assert.equal(rules.validateReferenceInSnapshot(reference,snapshot,now).proof.variantId,'plan_fixtureA');assert.equal(rules.validateReferenceInSnapshot(reference.replace('cartera-a','missing'),snapshot,now),null)
 assert.deepEqual(rules.exactAffiliateFromProvider(api,code),binding)
 for(const x of [{...api,page_info:{has_next_page:true}},{...api,data:[...api.data,...api.data]},{...api,data:[{...api.data[0],status:'archived'}]},{...api,data:[{...api.data[0],company:{id:'biz_other'}}]},{...api,data:[{...api.data[0],user:{id:'user_fixture',username:code+'-other'}}]}])assert.equal(rules.exactAffiliateFromProvider(x,code),null)
})
test('official read-only global affiliate lookup, strict seller and gate',async()=>{
 let calls=[];const transport=async(url,opts)=>{calls.push({url,opts});return new Response(JSON.stringify(api),{status:200})}
 const provider=load('src/lib/whop-single-affiliate-provider.ts',{'server-only':{},'./whop-connection':conn,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id:seller}}),leerAcotado:r=>r.json()},'./whop-single-affiliate':rules})
 assert.equal(await provider.verificarAfiliacionWhop(code,{WHOP_API_KEY:'synthetic'},transport),null);assert.equal(calls.length,0)
 assert.deepEqual(await provider.verificarAfiliacionWhop(code,{WHOP_API_KEY:'synthetic',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true'},transport),binding);assert.equal(calls.length,1);assert.equal(calls[0].opts.method,'GET');const u=new URL(calls[0].url);assert.equal(u.pathname,'/api/v1/affiliates');assert.equal(u.searchParams.get('query'),code);assert.equal(u.searchParams.get('account_id'),seller)
 assert.equal(await provider.leerManifestWhopNativoVerificado(),null)
})
test('manifest accepts only exact provider-sourced seller/affiliate/user/code/variant/URL tuples; no fabricated fallback',()=>{
 const assets=snapshot.items.map(p=>({productId:p.productId,variantId:p.variantId,url:p.productoUrl+'?a='+code})),manifest={...binding,assets}
 assert.deepEqual(rules.projectVerifiedNativeManifest(binding,manifest,snapshot,now),{[A]:assets[0].url,[B]:assets[1].url})
 for(const m of [{...manifest,userId:'user_other'},{...manifest,affiliateId:'aff_other'},{...manifest,assets:[{...assets[0],variantId:'plan_other'}]},{...manifest,assets:[{...assets[0],url:assets[0].url.replace(code,'other')}]},{...manifest,assets:[assets[0],assets[0]]}])assert.deepEqual(rules.projectVerifiedNativeManifest(binding,m,snapshot,now),{})
 assert.equal(rules.automaticAffiliateCheckoutAvailable(),false)
})
function setup(opts={}){
 let current=opts.row??null,calls=[];const user={id:opts.admin?admin:owner,email:'synthetic@example.invalid',email_confirmed_at:'x',is_anonymous:opts.anonymous}
 function q(table){let filters={},change=null,ins=false;const x={select(){return x},eq(k,v){filters[k]=v;return x},order(){return x},limit(){return x},update(v){change=v;return x},insert(v){change=v;ins=true;return x},async maybeSingle(){if(table==='perfiles')return {data:{id:admin,estado:'activa'},error:null};if(table==='catalogo_personal_aliases')return {data:{owner_id:owner,slug:'maria',muestra_publica:true,version_consentimiento_muestra:3,revision_muestra:3},error:null};if(table==='whop_catalogo_public_snapshot')return {data:opts.changed?{...snapshot,items:snapshot.items.slice(1)}:snapshot,error:null};return {data:current&&current.owner_id===filters.owner_id?current:null,error:null}},then(resolve){if(change){calls.push(change);if(ins&&!current||current&&filters.owner_id===current.owner_id&&filters.revision===current.revision)current={...current,...change};return resolve({error:null})}return resolve({data:current?[current]:[],error:null})}};return x}
 const db={auth:{getUser:async()=>({data:{user},error:null})},from:q},service={from:q}
 const m=load('src/lib/whop-single-affiliate-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>service},'./admin-auth':{autorizarAdmin:async()=>opts.admin?{user,supabase:db}:{error:{status:403}}},'./catalogo-personal-server':{muestraPersonalHabilitada:()=>true,leerMiMuestra:async()=>({elegible:opts.eligible!==false,muestra:{alias:'maria',revision:3,publica:true}}),leerMuestraPersonalPublica:async()=>opts.publicDenied?null:{alias:'maria',productos:[]}},'./catalogo-personal':{aliasCatalogoPersonal:x=>x==='maria'},'./whop-connection':conn,'./whop-public-catalog':mirror,'./reto-catalogo':reto,'./test-accounts':{esCuentaPrueba:()=>opts.test===true},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>opts.testAllowed===true},'./whop-single-affiliate':rules,'./whop-single-affiliate-provider':{verificarVinculacionWhop:async current=>opts.providerDenied?null:current,diagnosticarVinculacionWhop:async(_code,source)=>opts.nativeProof?{ok:true,binding:{...binding,affiliateId:'apaf_fixture',proofKind:'product_affiliate',proofProductId:source??A}}:opts.providerDenied?{ok:false,reason:'no_exact_match'}:{ok:true,binding}},'./whop-single-affiliate-internal':internal})
 return {m,calls,get row(){return current}}
}
test('one connection owned and consented; full withdrawal while disabled',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner
 for(const opts of [{anonymous:true},{eligible:false},{test:true}]){const s=setup(opts);assert.notEqual((await s.m.guardarMiCodigoWhop(input)).status,200);assert.equal(s.calls.length,0)}
 const s=setup();assert.equal((await s.m.guardarMiCodigoWhop(input)).status,200);assert.equal(s.row.code,code);assert.equal(s.row.affiliate_id,null)
 process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='false';assert.equal((await s.m.guardarMiCodigoWhop(input)).status,403);assert.equal((await s.m.guardarMiCodigoWhop({action:'withdraw',expected:1})).status,200);assert.equal(s.row.code,null);assert.equal(s.row.reference,null);assert.equal(s.row.whop_user_id,null)
})
test('Flor explicit owner binding + provider identity; current product and consent rechecked',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner
 const s=setup();await s.m.guardarMiCodigoWhop(input);const e={ownerId:owner,expected:1,decision:'revisada',confirmed:true}
 for(const opts of [{admin:false},{admin:true,changed:true},{admin:true,publicDenied:true},{admin:true,providerDenied:true}]){const r=setup({...opts,row:s.row});assert.notEqual((await r.m.revisarCodigoWhop(e)).status,200);assert.equal(r.calls.length,0)}
 const r=setup({admin:true,row:s.row});assert.equal((await r.m.revisarCodigoWhop(e)).status,200);assert.equal(r.row.whop_user_id,'user_fixture');assert.equal(r.row.affiliate_id,'aff_fixture');assert.equal(rules.automaticAffiliateCheckoutAvailable(),false)
})
test('private exact A/B assets require exact owner gate and matching native URLs; never public',()=>{
 const a='https://whop.com/mujerblack/prueba-interna-a-no-vender?a=synthetic',b='https://whop.com/mujerblack/prueba-interna-b-no-vender?a=synthetic'
 const env={SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID:owner,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A:a,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B:b}
 assert.deepEqual(internal.internalPilotForOwner(owner,'synthetic',env).map(x=>x.variantId),['plan_PBNsRiBM6CtHw','plan_WfXisau6HybsW']);assert.equal(internal.internalPilotForOwner(admin,'synthetic',env),null);assert.equal(internal.internalPilotForOwner(owner,'other',env),null);assert.equal(internal.internalPilotForOwner(owner,'synthetic',{...env,SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B:a}),null)
 assert.equal(rules.validateReferenceInSnapshot(a,snapshot,now),null)
})
test('private same-db schema and commercial feature remains closed',()=>{
 const sql=read('supabase/whop-single-affiliate-proposed.sql');assert.match(sql,/enable row level security/);assert.match(sql,/revoke all.*from public,anon,authenticated,service_role/);assert.match(sql,/whop_single_reviewed_user_unique/);assert.doesNotMatch(sql,/grant .*to (anon|authenticated)|security definer/)
 assert.doesNotMatch(read('src/lib/whop-single-affiliate-server.ts'),/api\.whop\.com|fetch\(|checkout_configurations/)
})

test('one field is confined to exact configured pilot owner, deny missing/wrong owner',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=admin;
 const s=setup();assert.equal((await s.m.leerMiCodigoWhop()).enabled,false);assert.equal((await s.m.guardarMiCodigoWhop(input)).status,403);assert.equal(s.calls.length,0);
 const r=setup({admin:true});assert.equal((await r.m.revisarCodigoWhop({ownerId:owner,expected:1,decision:'revisada',confirmed:true})).status,403);assert.equal(r.calls.length,0);
 delete process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID;assert.equal((await r.m.leerCodigosWhopAdmin()).status,403);assert.equal((await s.m.guardarMiCodigoWhop(input)).status,403);
})

test('sanitized review diagnoses provider and stale state without persisting rejected result',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;
 const s=setup();await s.m.guardarMiCodigoWhop(input);const e={ownerId:owner,expected:1,decision:'revisada',confirmed:true};const r=setup({admin:true,providerDenied:true,row:s.row});assert.equal((await r.m.revisarCodigoWhop(e)).diagnostic,'whop_no_exact_match');assert.equal(r.calls.length,0);assert.equal((await setup({admin:true,publicDenied:true,row:s.row}).m.revisarCodigoWhop(e)).diagnostic,'showcase_stale');assert.equal((await r.m.revisarCodigoWhop({...e,expected:2})).diagnostic,'stale');
 const provider=load('src/lib/whop-single-affiliate-provider.ts',{'server-only':{},'./whop-connection':conn,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id:seller}}),leerAcotado:r=>r.json()},'./whop-single-affiliate':rules});const env={WHOP_API_KEY:'synthetic',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true'};
 assert.deepEqual(await provider.diagnosticarAfiliacionWhop(code,env,async()=>new Response('opaque secret body',{status:403})),{ok:false,reason:'http',httpStatus:403});assert.deepEqual(await provider.diagnosticarAfiliacionWhop(code,env,async()=>new Response(JSON.stringify({data:[],page_info:{has_next_page:false}}))),{ok:false,reason:'no_exact_match'});assert.deepEqual(await provider.diagnosticarAfiliacionWhop(code,env,async()=>new Response(JSON.stringify({data:[],page_info:{has_next_page:true}}))),{ok:false,reason:'incomplete'});assert.deepEqual(await provider.diagnosticarAfiliacionWhop(code,env,async()=>new Response('garbage')),{ok:false,reason:'invalid_response'});
})

test('exact active product evidence approves a native source without inventing a global affiliate ID',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;
 const pending=setup();assert.equal((await pending.m.guardarMiCodigoWhop(input)).status,200);
 const flor=setup({admin:true,row:pending.row,nativeProof:true});const saved=await flor.m.revisarCodigoWhop({ownerId:owner,expected:1,decision:'revisada',confirmed:true});
 assert.equal(saved.status,200);assert.equal(flor.row.state,'revisada');assert.equal(flor.row.affiliate_id,'apaf_fixture');assert.equal(flor.row.proof_kind,'product_affiliate');assert.equal(flor.row.proof_product_id,A);
 assert.deepEqual(saved.record.binding,{...binding,affiliateId:'apaf_fixture',proofKind:'product_affiliate',proofProductId:A});
 const own=setup({row:flor.row});process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='false';assert.equal((await own.m.guardarMiCodigoWhop({action:'withdraw',expected:2})).status,200);assert.equal(own.row.proof_kind,null);assert.equal(own.row.proof_product_id,null);assert.equal(own.row.affiliate_id,null);
});

test('manual native proof is private exact owner, consent and revision only and does not approve affiliation',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A='https://whop.com/mujerblack/prueba-interna-a-no-vender?a='+code;process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B='https://whop.com/mujerblack/prueba-interna-b-no-vender?a='+code;process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION='1';
 const src=setup();await src.m.guardarMiCodigoWhop({action:'submit',expected:null,consentVersion:2,reference:code});const s=setup({row:src.row,providerDenied:true});assert.equal((await s.m.leerMiCodigoWhop()).pilotAvailable,true);assert.deepEqual((await s.m.leerMiPilotoWhop()).map(x=>x.url),[process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A,process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B]);assert.equal(s.row.state,'pendiente');assert.equal(s.calls.length,0);assert.equal(await setup({row:{...src.row,showcase_revision:2}}).m.leerMiPilotoWhop(),null);assert.equal(await setup({row:src.row,eligible:false}).m.leerMiPilotoWhop(),null);process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION='2';assert.equal(await s.m.leerMiPilotoWhop(),null);process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION='1';await s.m.guardarMiCodigoWhop({action:'withdraw',expected:1});assert.equal(await s.m.leerMiPilotoWhop(),null);delete process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_ENABLED;delete process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION;
})

test('public manual QA proof requires separate exact public gate, explicit revision, current showcase and consent; withdrawal disables immediately',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_A='https://whop.com/mujerblack/prueba-interna-a-no-vender?a='+code;process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_ASSET_B='https://whop.com/mujerblack/prueba-interna-b-no-vender?a='+code;process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_REVISION='1';process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_ALIAS='maria';process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_SHOWCASE_REVISION='3';
 const s=setup();await s.m.guardarMiCodigoWhop({action:'submit',expected:null,consentVersion:2,reference:code});assert.equal(await s.m.leerPilotoWhopPublico('maria'),null);process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_ENABLED='true';assert.equal((await s.m.leerPilotoWhopPublico('maria')).length,2);assert.equal(await s.m.leerPilotoWhopPublico('otra'),null);assert.equal(await setup({row:s.row,publicDenied:true}).m.leerPilotoWhopPublico('maria'),null);process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_SHOWCASE_REVISION='2';assert.equal(await s.m.leerPilotoWhopPublico('maria'),null);process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_SHOWCASE_REVISION='3';await s.m.guardarMiCodigoWhop({action:'withdraw',expected:1});assert.equal(await s.m.leerPilotoWhopPublico('maria'),null);delete process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_PUBLIC_ENABLED;delete process.env.SOCIAS_WHOP_SINGLE_CODE_NATIVE_MANUAL_REVIEW_ENABLED;
})
test('explicit general gate permits eligible owner but not anonymous or excluded accounts',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=admin;process.env.SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED='false';const s=setup();assert.equal((await s.m.guardarMiCodigoWhop(input)).status,403);
 process.env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED='true';assert.equal((await s.m.guardarMiCodigoWhop(input)).status,200);const r=setup({admin:true,row:s.row});assert.equal((await r.m.revisarCodigoWhop({ownerId:owner,expected:1,decision:'revisada',confirmed:true})).status,200);assert.equal((await setup({test:true}).m.guardarMiCodigoWhop(input)).status,403);assert.equal((await setup({anonymous:true}).m.guardarMiCodigoWhop(input)).status,401);delete process.env.SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT;
})

test('complete copied native URL is accepted and canonicalized; no duplicate or foreign query, host or path',async()=>{
 assert.deepEqual(rules.parseSingleReferenceInput('  '+reference+'\n'),{reference,code});assert.deepEqual(rules.parseSingleCodeInput({...input,reference:'  '+reference+'\n'}),input);assert.deepEqual(rules.parseSingleReferenceInput(code),{reference:code,code});
 for(const invalid of [reference+'&a=other',reference+'&x=1',reference+'#fragment',reference.replace('https://','http://'),reference.replace('whop.com','whop.com.evil.invalid'),reference.replace('whop.com','whop.com:443'),reference.replace('mujerblack','other-store'),reference.replace('?a=','?%61='),reference.replace('fixture-code','fixture%2Dcode'),reference+' '+reference])assert.equal(rules.parseSingleReferenceInput(invalid),null);
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;const s=setup();assert.equal((await s.m.guardarMiCodigoWhop({...input,reference:reference.replace('cartera-a','unknown')})).status,422);assert.equal(s.calls.length,0);assert.equal((await s.m.guardarMiCodigoWhop({...input,reference:' '+reference+' '})).status,200);assert.equal(s.row.reference,reference);assert.equal(s.row.code,code);assert.equal(s.row.state,'pendiente');assert.equal(s.row.affiliate_id,null);
})

test('test commercial exception is explicit while existing own connection can still be read and withdrawn after disabling it',async()=>{
 process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_PILOT_ENABLED='true';process.env.SOCIAS_WHOP_SINGLE_CODE_INTERNAL_OWNER_ID=owner;
 const denied=setup({test:true});assert.equal((await denied.m.guardarMiCodigoWhop(input)).status,403);assert.equal(denied.calls.length,0);
 const allowed=setup({test:true,testAllowed:true});assert.equal((await allowed.m.guardarMiCodigoWhop(input)).status,200);
 const inactive=setup({test:true,row:allowed.row});assert.equal((await inactive.m.leerMiCodigoWhop()).enabled,false);assert.equal((await inactive.m.leerMiCodigoWhop()).record.reference.code,code);assert.equal((await inactive.m.guardarMiCodigoWhop({action:'withdraw',expected:1})).status,200);assert.equal(inactive.row.state,'retirada');
});
test('native DTO discriminates real apaf proof and rejects mixed or retained proof fields',()=>{
 const row={owner_id:owner,seller_id:seller,code,reference,affiliate_id:'apaf_fixture',whop_user_id:'user_fixture',proof_kind:'product_affiliate',proof_product_id:A,showcase_revision:3,consent_version:2,state:'revisada',revision:2};
 assert.equal(rules.singleCodeDto(row,owner).binding.affiliateId,'apaf_fixture');
 for(const patch of [{proof_kind:'legacy_affiliate'},{affiliate_id:'aff_fixture'},{proof_product_id:null},{proof_product_id:'prod_wrong',affiliate_id:'aff_fixture'},{state:'pendiente',affiliate_id:null,whop_user_id:null}])assert.equal(rules.singleCodeDto({...row,...patch},owner),null);
 const legacy={...row,affiliate_id:'aff_fixture',proof_kind:'legacy_affiliate',proof_product_id:null};assert.deepEqual(rules.singleCodeDto(legacy,owner).binding,binding);
});
