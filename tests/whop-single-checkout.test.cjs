/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',owner='00000000-0000-4000-8000-000000000001',productId='prod_fixture',variantId='plan_fixture',alias='maria',code='fixture-code',url='https://whop.com/checkout/ch_fixture/'
const reto=load('src/lib/reto-catalogo.ts'),photo=load('src/lib/whop-photo.ts'),conn={WHOP_EXPECTED_BUSINESS:seller},mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':conn,'./whop-photo':photo}),native=load('src/lib/whop-personal-native-links.ts',{'./whop-public-catalog':mirror,'./reto-catalogo':reto}),single=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':conn,'./whop-public-catalog':mirror,'./whop-personal-native-links':native,'./reto-catalogo':reto})
const rules=load('src/lib/whop-single-checkout.ts',{'./whop-connection':conn,'./whop-public-catalog':mirror})
const snapshot={key:'mujerblack',revision:7,observed_at:new Date().toISOString(),items:[{productId,variantId,title:'Cartera sintética',priceARS:'20000',productoUrl:'https://whop.com/mujerblack/cartera'}]}
const tuple=rules.checkoutTuple(snapshot,productId),binding={sellerId:seller,affiliateId:'aff_fixture',userId:'user_fixture',code}
const product={id:productId,account:{id:seller},visibility:'visible',global_affiliate_status:'enabled',global_affiliate_percentage:30,route:'cartera',default_variant:{id:variantId}}
const variant={id:variantId,account:{id:seller},product:{id:productId},visibility:'visible',release_method:'buy_now',billing_type:'one_time',currency:'ars',initial_price:20000,unlimited_stock:false,stock:2}
const config={id:'ch_fixture',account_id:seller,affiliate_code:code,mode:'payment',variant:{id:variantId},purchase_url:url}
test('single exact current physical stock/price/global rate and provider URL; rejects cart',()=>{
 assert.deepEqual(rules.parseCheckoutBuy({productId}),{productId});assert.equal(rules.parseCheckoutBuy({productId,quantity:2}),null);assert.equal(rules.parseCheckoutBuy({productIds:[productId]}),null)
 assert.equal(rules.isCurrentBuyable(tuple,product,variant),true)
 for(const v of [{...variant,stock:0},{...variant,stock:null},{...variant,unlimited_stock:true},{...variant,initial_price:19000},{...variant,currency:'usd'},{...variant,billing_type:'renewal'},{...variant,product:{id:'prod_other'}}])assert.equal(rules.isCurrentBuyable(tuple,product,v),false)
 assert.equal(rules.isCurrentBuyable(tuple,{...product,global_affiliate_status:'disabled'},variant),false)
 assert.deepEqual(rules.verifiedCheckoutResponse(config,tuple,binding),{id:'ch_fixture',url});for(const c of [{...config,account_id:'biz_other'},{...config,affiliate_code:'other'},{...config,variant:{id:'plan_other'}},{...config,mode:'setup'},{...config,purchase_url:'https://whop.com.evil.invalid/checkout/ch_fixture/'},{...config,purchase_url:url+'?a=other'}])assert.equal(rules.verifiedCheckoutResponse(c,tuple,binding),null)
})
test('provider adapter exact versioned single variant POST + GET readback and no retry on ambiguity',async()=>{
 let calls=[];const transport=async(u,o)=>{calls.push({u,o});return new Response(JSON.stringify(o.method==='POST'?config:config),{status:200})}
 const m=load('src/lib/whop-single-checkout-provider.ts',{'server-only':{},'./whop-connection':conn,'./whop-connection-server':{leerAcotado:r=>r.json()},'./whop-single-checkout':rules})
 const env={WHOP_API_KEY:'synthetic',SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED:'true'}
 assert.equal(await m.createProviderCheckout(tuple,binding,{},transport),null);assert.equal(calls.length,0)
 assert.deepEqual(await m.createProviderCheckout(tuple,binding,env,transport),{id:'ch_fixture',url})
 assert.equal(calls.length,2);assert.equal(calls[0].o.method,'POST');assert.equal(calls[1].o.method,'GET');assert.deepEqual(JSON.parse(calls[0].o.body),{account_id:seller,variant_id:variantId,affiliate_code:code,mode:'payment'});assert.equal(calls[0].o.headers['Idempotency-Key'],m.checkoutKey(tuple,binding))
 calls=[];assert.equal(await m.createProviderCheckout(tuple,binding,env,async(u,o)=>{calls.push({u,o});throw Error()}),null);assert.equal(calls.length,1)
 const v=await m.verifyCurrentCheckoutProduct(tuple,env,async(u)=>new Response(JSON.stringify(u.includes('/products/')?product:variant),{status:200}));assert.equal(v,true)
})
function setup(opts={}){
 let current=opts.row??null,creates=0,gets=0,providerReads=0;const bindingRow={owner_id:owner,seller_id:seller,code,reference:code,affiliate_id:'aff_fixture',whop_user_id:'user_fixture',showcase_revision:3,consent_version:2,state:'revisada',revision:2}
 const key='a'.repeat(64)
 function q(table){let filters={},change=null,insert=false;const x={select(){return x},eq(k,v){filters[k]=v;return x},insert(v){change=v;insert=true;return x},update(v){change=v;return x},async maybeSingle(){if(table==='catalogo_personal_aliases')return{data:{owner_id:owner,slug:alias,muestra_publica:true,revision_muestra:3,version_consentimiento_muestra:3},error:null};if(table==='whop_single_affiliate_connections')return{data:bindingRow,error:null};if(table==='whop_catalogo_public_snapshot')return{data:snapshot,error:null};if(change){if(insert&&current)return{data:null,error:{code:'23505'}};current={...current,...change,checkout_id:change.checkout_id??current?.checkout_id??null,purchase_url:change.purchase_url??current?.purchase_url??null};return {data:current,error:null}}return {data:current,error:null}}};return x}
 const m=load('src/lib/whop-single-checkout-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>({from:q,rpc:async()=>({data:opts.rateDenied!==true,error:null})})},'./reto-catalogo':reto,'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-personal':{aliasCatalogoPersonal:x=>x===alias},'./catalogo-personal-server':{leerMuestraPersonalPublica:async()=>opts.denied?null:{alias,productos:[]}},'./whop-single-affiliate-server':{singleCodeEnabled:()=>true,singleCodeOwnerEnabled:()=>opts.ownerDenied!==true,singleCodeGeneralEnabled:()=>opts.general===true},'./whop-single-affiliate':single,'./whop-single-affiliate-provider':{verificarAfiliacionWhop:async()=>{providerReads++;return opts.bindingDenied?null:binding}},'./whop-public-catalog':mirror,'./whop-single-checkout':rules,'./whop-single-checkout-provider':{checkoutKey:()=>key,verifyCurrentCheckoutProduct:async()=>!opts.stockDenied,createProviderCheckout:async()=>{creates++;return opts.ambiguous?null:{id:'ch_fixture',url}},retrieveProviderCheckout:async()=>{gets++;return{id:'ch_fixture',url}}}})
 return {m,get row(){return current},get creates(){return creates},get gets(){return gets},get providerReads(){return providerReads}}
}
test('cache miss reserves one POST; subsequent exact buy readback only; ambiguity never retries',async()=>{
 process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_CACHE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_PILOT_ALIAS=alias
 const a=setup();assert.deepEqual(await a.m.prepararCheckoutPersonal(alias,{productId}),{status:200,url});assert.equal(a.creates,1);assert.equal(a.row.state,'ready')
 assert.deepEqual(await a.m.prepararCheckoutPersonal(alias,{productId}),{status:200,url});assert.equal(a.creates,1);assert.equal(a.gets,1)
 const b=setup({ambiguous:true});assert.equal((await b.m.prepararCheckoutPersonal(alias,{productId})).status,503);assert.equal(b.row.state,'pending');assert.equal((await b.m.prepararCheckoutPersonal(alias,{productId})).status,409);assert.equal(b.creates,1)
 for(const o of [{denied:true},{bindingDenied:true},{stockDenied:true},{rateDenied:true}]){const x=setup(o);assert.notEqual((await x.m.prepararCheckoutPersonal(alias,{productId})).status,200);assert.equal(x.creates,0);if(o.rateDenied)assert.equal(x.providerReads,0)}
 process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY='false';const c=setup();assert.equal((await c.m.prepararCheckoutPersonal(alias,{productId})).status,403);assert.equal(c.creates,0)
})
test('private cache service-only; no provider writes from GET or render',()=>{
 const sql=read('supabase/whop-single-checkout-cache-proposed.sql');assert.match(sql,/enable row level security/);assert.match(sql,/revoke all.*from public,anon,authenticated,service_role/);assert.doesNotMatch(sql,/grant .*to (anon|authenticated)|security definer/)
 assert.doesNotMatch(read('src/app/api/catalogo/[alias]/checkout/route.ts'),/export async function GET/);assert.match(sql,/for update loop/);assert.match(sql,/reserve_whop_single_checkout_rate/);assert.match(read('src/lib/whop-single-checkout-server.ts'),/reserve_whop_single_checkout_rate[\s\S]*?verificarAfiliacionWhop/)
})
test('public CTA projection requires verified general gate, current private mirror and reviewed exact owner; no provider calls on render',async()=>{
 process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_CACHE_SCHEMA_READY='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY='true';process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_PILOT_ALIAS=alias;delete process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT;
 const s=setup({general:true});assert.deepEqual(await s.m.checkoutPublicProducts(alias,[productId]),[]);process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT='true';assert.deepEqual(await s.m.checkoutPublicProducts(alias,[productId,'prod_unknown',productId]),[productId]);assert.equal(s.creates,0);assert.equal(s.providerReads,0);assert.deepEqual(await setup({general:false}).m.checkoutPublicProducts(alias,[productId]),[]);assert.deepEqual(await setup({general:true,ownerDenied:true}).m.checkoutPublicProducts(alias,[productId]),[]);delete process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT;
})
