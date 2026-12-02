/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>deps[n]??require(n));return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',connection={WHOP_EXPECTED_BUSINESS:seller},claim=load('src/lib/whop-affiliate-claim.ts',{'./whop-connection':connection}),checkout=load('src/lib/whop-affiliate-checkout-contract.ts',{'./whop-connection':connection}),rules=load('src/lib/whop-native-affiliate.ts',{'./whop-connection':connection,'./whop-affiliate-claim':claim,'./whop-affiliate-checkout-contract':checkout})
const expected={ownerId:'00000000-0000-4000-8000-000000000001',consentRevision:1,consentGranted:true,claimRevision:2,claimState:'pendiente',productId:'prod_fixture',variantId:'plan_fixture',productSlug:'cartera-fixture',priceARS:'130000',identityId:'user_fixture',username:'fixture',claimedCode:'copiedfixture'}
const url='https://whop.com/mujerblack/cartera-fixture?a=copiedfixture'
const variant={id:'plan_fixture',product:{id:'prod_fixture'},account:{id:seller},visibility:'visible',billing_type:'one_time',release_method:'buy_now',currency:'ars',initial_price_due:{currency:'ars',amount:'130000'},unlimited_stock:false,stock:1}
const product={id:'prod_fixture',route:'cartera-fixture',account:{id:seller,route:'mujerblack'},visibility:'visible',variants:[variant]}
const row={id:'apaf_fixture',status:'active',product:{id:'prod_fixture'},user:{id:'user_fixture',username:'fixture',email:'synthetic@example.invalid'},total_reward_amount_usd:{amount:'999.99'}}
const page=(rows=[row],next=null,total=rows.length)=>({data:rows,page_info:{has_next_page:next!==null,end_cursor:next},total_count:total})
test('owner consent, copied code and exact current product route/variant/stock independently checked',()=>{
 assert.equal(rules.exactNativeProduct(product,url,expected),true)
 for(const e of [{...expected,consentGranted:false},{...expected,consentRevision:0},{...expected,claimState:'retirada'},{...expected,claimedCode:'other'},{...expected,productSlug:'other'},{...expected,productId:'prod_other'},{...expected,priceARS:'130001'}])assert.equal(rules.exactNativeProduct(product,url,e),false)
 for(const p of [{...product,account:{id:'biz_other',route:'mujerblack'}},{...product,route:'other'},{...product,variants:[{...variant,stock:0}]},{...product,variants:[variant,variant]},{...product,visibility:'hidden'}])assert.equal(rules.exactNativeProduct(p,url,expected),false)
 assert.equal(rules.nativeLinkMatches('https://whop.com/mujerblack/other/../cartera-fixture?a=copiedfixture',expected),false)
 assert.equal(rules.nativeLinkMatches('https://whop.com/mujerblack/cartera-fixture?a=fixture',expected),false)
 assert.equal(rules.nativeAffiliateCommercialAvailable(),false)
})
test('only necessary enrollment identifiers projected, no inferred code ownership or reward',()=>{
 const p=rules.parseAffiliatePage(page())
 assert.deepEqual(p.rows,[{id:'apaf_fixture',identityId:'user_fixture',username:'fixture',productId:'prod_fixture',status:'active'}])
 assert.equal(rules.exactNativeEnrollment(p.rows,expected),'apaf_fixture')
 assert.equal(rules.exactNativeEnrollment(p.rows,{...expected,identityId:'user_other'}),null)
 assert.equal(rules.exactNativeEnrollment(p.rows,{...expected,username:'fixture-other'}),null)
 assert.equal(rules.exactNativeEnrollment([...p.rows,{...p.rows[0],id:'apaf_other'}],expected),null)
 assert.equal(rules.parseAffiliatePage(page([row,row])),null)
})
function setup(responses,opts={}){
 const calls=[],env={SOCIAS_WHOP_NATIVE_AFFILIATE_REVIEW_ENABLED:opts.enabled===false?'false':'true',WHOP_API_KEY:'synthetic_key'}
 const server=load('src/lib/whop-native-affiliate-server.ts',{'server-only':{},'./whop-connection':connection,'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:opts.accountBad?'cuenta_distinta':'verificado',cuenta:{id:opts.accountBad?'biz_other':seller}}),leerAcotado:r=>r.json()},'./whop-catalog-probe':{WHOP_PRODUCT_VERSION:'2026-08-21-1'},'./whop-native-affiliate':rules})
 const fetchMock=async(url,init)=>{calls.push({url,method:init.method,redirect:init.redirect,cache:init.cache});const x=responses.shift();if(x===undefined)throw Error('unexpected');return new Response(JSON.stringify(x.body??x),{status:x.status??200,headers:{'content-type':'application/json'}})}
 return {calls,run:(e=expected,u=url)=>server.revisarAfiliacionNativa(e,u,env,fetchMock)}
}
test('gate off or invalid consent never reaches provider; wrong merchant cannot read products',async()=>{
 for(const [opts,e,state] of [[{enabled:false},expected,'deshabilitado'],[{}, {...expected,consentGranted:false},'dato_invalido'],[{accountBad:true},expected,'cuenta_no_verificada']]){const s=setup([],opts);assert.equal((await s.run(e)).estado,state);assert.equal(s.calls.length,0)}
})
test('GET only official paths, exact product and enrollment, no native URL fetch, no commercial permission',async()=>{
 const s=setup([product,page()]);assert.deepEqual(await s.run(),{estado:'evidencia_afiliacion',publicacionAutorizada:false,enrollmentId:'apaf_fixture'})
 assert.equal(s.calls.length,2)
 assert.equal(s.calls[0].url,'https://api.whop.com/api/v1/products/prod_fixture')
 const u=new URL(s.calls[1].url)
 assert.equal(u.origin,'https://api.whop.com');assert.equal(u.pathname,'/api/v1/product_affiliates');assert.equal(u.searchParams.get('account_id'),seller);assert.equal(u.searchParams.get('query'),'fixture');assert.equal(u.searchParams.get('product_ids'),'prod_fixture');assert.equal(u.searchParams.get('status'),'active');assert.ok(s.calls.every(c=>c.method==='GET'&&c.redirect==='error'&&c.cache==='no-store'))
})
test('missing scope and uncertain pagination fail closed; exact username cannot resolve prefix impostor',async()=>{
 for(const [rest,state] of [[[product,{status:403,body:{error:'denied'}}],'sin_permiso'],[[product,page([],null,0)],'sin_afiliacion'],[[product,page([{...row,user:{id:'user_impostor',username:'fixture-other'}}])],'sin_afiliacion'],[[product,page([row],'cursor',2),page([row],null,2)],'incompleto'],[[product,page([row],null,2)],'incompleto'],[[product,page([row],null,null)],'incompleto'],[[product,page([{...row,product:{id:'prod_other'}}])],'incompleto']]){
 const s=setup(rest);const r=await s.run();assert.equal(r.estado,state);assert.equal(r.publicacionAutorizada,false);assert.equal(r.enrollmentId,null)
 }
 const s=setup([product,page([{...row,id:'apaf_prefix',user:{id:'user_prefix',username:'fixture-other'}}],'cursor',2),page([row],null,2)])
 assert.equal((await s.run()).estado,'evidencia_afiliacion')
})
