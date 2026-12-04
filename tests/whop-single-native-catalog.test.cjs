/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const owner='06bb7999-997b-49c8-ba80-b8d05bca4a84',seller='biz_wCQ2aqZn3wJXuV',alias='alex-prueba',code='fixture-code'
const reto=load('src/lib/reto-catalogo.ts'),photo=load('src/lib/whop-photo.ts'),conn={WHOP_EXPECTED_BUSINESS:seller}
const mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':conn,'./whop-photo':photo})
const native=load('src/lib/whop-personal-native-links.ts',{'./whop-public-catalog':mirror,'./reto-catalogo':reto})
const single=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':conn,'./whop-public-catalog':mirror,'./whop-personal-native-links':native,'./reto-catalogo':reto})
const rules=load('src/lib/whop-single-checkout.ts',{'./whop-connection':conn,'./whop-public-catalog':mirror})
function nativeEnv(t){const keys=['SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED','SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED','SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY','SOCIAS_WHOP_CHECKOUT_CONFIG_CACHE_SCHEMA_READY','SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED','SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT'];const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));for(const k of keys)process.env[k]='true';t.after(()=>{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]})}
function fixture(options={}){
 const items=Array.from({length:options.count??2},(_,i)=>({productId:'prod_item'+i,variantId:'plan_item'+i,title:'Producto '+i,priceARS:'20000',productoUrl:'https://whop.com/mujerblack/item-'+i}))
 const snapshot={key:'mujerblack',revision:7,observed_at:new Date().toISOString(),items},calls=[]
 const binding={sellerId:seller,affiliateId:'apaf_source',userId:'user_fixture',code,proofKind:'product_affiliate',proofProductId:'prod_item0'}
 const row={owner_id:owner,seller_id:seller,code,reference:items[0].productoUrl+'?a='+code,affiliate_id:options.pending?null:binding.affiliateId,whop_user_id:options.pending?null:binding.userId,proof_kind:options.pending?null:'product_affiliate',proof_product_id:options.pending?null:'prod_item0',showcase_revision:3,consent_version:2,state:options.pending?'pendiente':'revisada',revision:2}
 let revoked=false;const cache=new Map();let creates=0
 const db={from(table){let selection,filters={},change=null,insert=false;const q={select(fields){selection=fields;return q},eq(k,v){filters[k]=v;return q},insert(v){change=v;insert=true;return q},update(v){change=v;return q},async maybeSingle(){calls.push(table);if(table==='catalogo_personal_aliases')return{data:{owner_id:options.wrongOwner?'00000000-0000-4000-8000-000000000001':owner,slug:alias,muestra_publica:!revoked,revision_muestra:3,version_consentimiento_muestra:3},error:null};if(table==='whop_single_affiliate_connections')return{data:Object.fromEntries(selection.split(',').map(k=>[k,row[k]])),error:null};if(table==='whop_catalogo_public_snapshot')return{data:snapshot,error:null};if(table==='whop_single_checkout_cache'){const key=filters.cache_key??change?.cache_key;let value=cache.get(key)??null;if(change){if(insert&&value)return{data:null,error:{}};value={...value,...change,checkout_id:change.checkout_id??value?.checkout_id??null,purchase_url:change.purchase_url??value?.purchase_url??null};cache.set(key,value)}return{data:value,error:null}}throw Error('unexpected table')}};return q},async rpc(name){calls.push(name);assert.ok(['reserve_whop_single_checkout_rate','reserve_whop_general_checkout_rate'].includes(name));return {data:!options.rateDenied,error:null}}}
 const service=load('src/lib/whop-single-checkout-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>db},'./reto-catalogo':reto,'./catalogo-personal':{aliasCatalogoPersonal:x=>x===alias},'./catalogo-personal-server':{leerMuestraPersonalPublica:async()=>options.private||revoked?null:{alias,productos:[]}},'./whop-single-affiliate-server':{singleCodeEnabled:()=>true,singleCodeOwnerEnabled:id=>id===owner&&!options.ownerDenied,singleCodeGeneralEnabled:()=>true},'./whop-single-affiliate':single,'./whop-single-affiliate-provider':{verificarAfiliacionWhop:()=>{throw Error('Legacy is not a prerequisite for native membership')},async diagnosticarPermisoProductoWhop(b,id){calls.push('permission:'+id);assert.deepEqual(b,binding);if(options.revoke)revoked=true;return {ok:!options.permissionDenied,reason:options.permissionDenied?'target_archived':'ready'}}},'./whop-public-catalog':mirror,'./whop-single-checkout':rules,'./whop-single-checkout-provider':{async diagnosticarProductoNativo(tuple,_env,_fetch,direct){calls.push('current:'+tuple.productId);return {ok:!options.stockDenied,reason:options.stockDenied?'sold_out':'ready',...(direct&&!options.stockDenied?{url:'https://whop.com/'+tuple.productUrl.split('/').pop()+'/checkout/'+tuple.variantId}: {})}},createProviderCheckout(tuple,b){creates++;assert.deepEqual(b,binding);return {id:'ch_'+tuple.variantId.slice(5),url:'https://whop.com/checkout/ch_'+tuple.variantId.slice(5)+'/'}},retrieveProviderCheckout(tuple,b,configId){assert.deepEqual(b,binding);return{id:configId,url:'https://whop.com/checkout/'+configId+'/'}},checkoutKey(tuple,b){assert.deepEqual(b,binding);return tuple.variantId}}})
 return {module:service,calls,items,snapshot,binding,get creates(){return creates}}
}
test('reviewed product-only identity produces exact configured direct checkout for two different approved variants, no native route',async t=>{
 nativeEnv(t);const f=fixture()
 for(const p of f.items)assert.deepEqual(await f.module.prepararCheckoutPersonal(alias,{productId:p.productId}),{status:200,url:'https://whop.com/checkout/ch_'+p.variantId.slice(5)+'/'})
 assert.equal(f.calls.filter(c=>c.startsWith('permission:')).length,2)
 assert.equal(f.creates,2);assert.ok(f.calls.some(c=>c.includes('cache')))
})
test('public cards cover the full authorized mirror beyond the old 60 limit without provider calls on render',async t=>{
 nativeEnv(t);const f=fixture({count:139}),ids=f.items.map(p=>p.productId)
 assert.deepEqual(await f.module.checkoutPublicProducts(alias,[...ids,ids[0],'prod_unknown']),ids)
 assert.equal(f.calls.filter(c=>c==='whop_catalogo_public_snapshot').length,1)
 assert.equal(f.calls.some(c=>c.startsWith('permission:')||c.startsWith('current:')),false)
})
test('missing approval, private/revoked catalog, wrong owner or disabled gate cannot produce a link',async t=>{
 nativeEnv(t)
 for(const option of [{pending:true},{private:true},{wrongOwner:true},{ownerDenied:true}]){
  const f=fixture(option);assert.deepEqual(await f.module.checkoutPublicProducts(alias,['prod_item0']),[]);assert.notEqual((await f.module.prepararCheckoutPersonal(alias,{productId:'prod_item0'})).status,200);assert.equal(f.calls.some(c=>c.startsWith('permission:')),false)
 }
 process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED='false'
 const f=fixture();assert.deepEqual(await f.module.checkoutPublicProducts(alias,['prod_item0']),[]);assert.equal((await f.module.prepararCheckoutPersonal(alias,{productId:'prod_item0'})).status,403)
})
test('permission, availability, rate limit and revocation during verification fail before exposing a destination',async t=>{
 nativeEnv(t)
 for(const option of [{permissionDenied:true},{stockDenied:true},{rateDenied:true},{revoke:true}]){
  const f=fixture(option),r=await f.module.prepararCheckoutPersonal(alias,{productId:'prod_item0'});assert.notEqual(r.status,200);assert.equal(r.url,undefined)
  if(option.rateDenied)assert.equal(f.calls.some(c=>c.startsWith('permission:')),false)
 }
})
test('buyer cannot supply beneficiary, code, price or redirect; former native URL syntax remains source-scoped but cannot be fallback',async t=>{
 nativeEnv(t);const f=fixture()
 for(const extra of [{code:'other'},{ownerId:owner},{price:1},{url:'https://evil.invalid'}])assert.equal((await f.module.prepararCheckoutPersonal(alias,{productId:'prod_item0',...extra})).status,400)
 const tuple=rules.checkoutTuple(f.snapshot,'prod_item0')
 for(const bad of ['https://evil.invalid/item-0','https://whop.com.evil.invalid/mujerblack/item-0','https://whop.com/other/item-0','https://whop.com/mujerblack/item-0?a=other','https://whop.com/mujerblack/item-0#x'])assert.equal(rules.personalNativeProductURL({...tuple,productUrl:bad},f.binding),null)
 assert.equal(rules.personalNativeProductURL(tuple,{...f.binding,code:'bad&code'}),null)
})
test('native availability adapter only reads the exact product and variant and never enables provider writes',async()=>{
 const f=fixture(),tuple=rules.checkoutTuple(f.snapshot,'prod_item0'),calls=[]
 const product={id:tuple.productId,account:{id:seller},visibility:'visible',global_affiliate_status:'disabled',route:'item-0',default_variant:{id:tuple.variantId}}
 const variant={id:tuple.variantId,account:{id:seller},product:{id:tuple.productId},visibility:'visible',release_method:'buy_now',billing_type:'one_time',currency:'ars',initial_price:20000,unlimited_stock:false,stock:2}
 const transport=async(u,o)=>{calls.push({u,method:o.method});assert.equal(o.method,'GET');assert.equal(o.headers['Api-Version-Date'],'2026-12-01');return Response.json(u.includes('/products/')?product:variant)}
 const m=load('src/lib/whop-single-checkout-provider.ts',{'server-only':{},'./whop-connection':conn,'./whop-connection-server':{leerAcotado:r=>r.json()},'./whop-single-checkout':rules})
 const env={WHOP_API_KEY:'synthetic',SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED:'true'}
 assert.equal(await m.verifyCurrentNativeProduct(tuple,env,transport),true)
 assert.equal(calls.length,2);assert.equal(await m.createProviderCheckout(tuple,f.binding,env,transport),null);assert.equal(calls.length,2)
})

test('general direct returns provider URL without any affiliate, cache or provider config creation; full projection and fail-closed',async t=>{
 nativeEnv(t);const f=fixture({count:139}),ids=f.items.map(x=>x.productId)
 assert.deepEqual(await f.module.checkoutGeneralPublicProducts(ids),ids)
 assert.equal(f.calls.some(x=>x.startsWith('current:')),false)
 const result=await f.module.prepararCheckoutGeneral({productId:ids[0]});assert.deepEqual(result,{status:200,url:'https://whop.com/item-0/checkout/plan_item0'})
 assert.equal(f.creates,0);assert.equal(f.calls.some(x=>x.includes('cache')||x.startsWith('permission:')||x==='catalogo_personal_aliases'),false)
 assert.equal((await f.module.prepararCheckoutGeneral({productId:ids[0],code:'other'})).status,400)
 for(const opts of [{stockDenied:true},{rateDenied:true}])assert.notEqual((await fixture(opts).module.prepararCheckoutGeneral({productId:'prod_item0'})).status,200)
 process.env.SOCIAS_WHOP_CHECKOUT_CONFIG_VERIFIED_ROLLOUT='false';assert.equal((await f.module.prepararCheckoutGeneral({productId:ids[0]})).status,403)
})
test('only exactly zero validated stock means sold_out even if default_variant null; general read requires trusted returned plan URL',async()=>{
 const f=fixture(),tuple=rules.checkoutTuple(f.snapshot,'prod_item0'),product={id:tuple.productId,account:{id:seller},visibility:'visible',route:'item-0',default_variant:{id:tuple.variantId}}
 let p=product,v={id:tuple.variantId,account:{id:seller},product:{id:tuple.productId},visibility:'visible',release_method:'buy_now',billing_type:'one_time',currency:'ars',initial_price:20000,unlimited_stock:false,stock:2,purchase_url:'https://whop.com/item-0/checkout/plan_item0'}
 const m=load('src/lib/whop-single-checkout-provider.ts',{'server-only':{},'./whop-connection':conn,'./whop-connection-server':{leerAcotado:r=>r.json()},'./whop-single-checkout':rules}),env={WHOP_API_KEY:'synthetic',SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED:'true'},transport=async(u,o)=>{assert.equal(o.method,'GET');return Response.json(u.includes('/products/')?p:v)}
 assert.deepEqual(await m.diagnosticarProductoNativo(tuple,env,transport,true),{ok:true,reason:'ready',url:v.purchase_url})
 for(const bad of ['https://whop.com/evasive/checkout/plan_item0','https://whop.com/item-0/checkout/plan_other','https://whop.com/item-0/checkout/plan_item0?a=other','https://whop.com.evil.invalid/item-0/checkout/plan_item0','https://whop.com/mujerblack/item-0']){const old=v.purchase_url;v.purchase_url=bad;assert.deepEqual(await m.diagnosticarProductoNativo(tuple,env,transport,true),{ok:false,reason:'purchase_url'});v.purchase_url=old}
 p={...p,default_variant:null};v.stock=0;assert.deepEqual(await m.diagnosticarProductoNativo(tuple,env,transport,true),{ok:false,reason:'sold_out'})
 v.product={id:'prod_other'};assert.equal((await m.diagnosticarProductoNativo(tuple,env,transport,true)).reason,'variant_identity');v.product={id:tuple.productId}
 v.stock=null;assert.equal((await m.diagnosticarProductoNativo(tuple,env,transport,true)).reason,'default_variant');p=product;assert.equal((await m.diagnosticarProductoNativo(tuple,env,transport,true)).reason,'stock')
})
