/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const source=fs.readFileSync(path.join(__dirname,'../src/lib/whop-affiliate-checkout-contract.ts'),'utf8')
const m={exports:{}},seller='biz_wCQ2aqZn3wJXuV'
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n==='./whop-connection'?{WHOP_EXPECTED_BUSINESS:seller}:require(n),m,m.exports)
const r=m.exports,expected={accountId:seller,productId:'prod_fixture',variantId:'plan_fixture',identityId:'user_fixture',username:'fixture',affiliateCode:'fixture',priceARS:'130000'}
const enrollment={id:'apaf_fixture',user:{id:'user_fixture',username:'fixture'},product:{id:'prod_fixture'},status:'active'}
const variant={id:'plan_fixture',account:{id:seller},product:{id:'prod_fixture'},visibility:'visible',billing_type:'one_time',release_method:'buy_now',currency:'ars',initial_price_due:{currency:'ars',amount:'130000'},unlimited_stock:false,stock:1}
const receipt={id:'ch_fixture',account_id:seller,mode:'payment',affiliate_code:'fixture',redirect_url:null,purchase_url:'https://whop.com/checkout/ch_fixture/',variant:{id:'plan_fixture',visibility:'visible',billing_type:'one_time',release_method:'buy_now',currency:'ars',initial_price:'130000'}}
test('active single immutable enrollment, no duplicated or foreign identity',()=>{
 assert.equal(r.exactActiveEnrollment([enrollment],expected),true)
 for(const rows of [[],[enrollment,enrollment],[{...enrollment,status:'archived'}],[{...enrollment,user:{id:'user_other',username:'fixture'}}],[{...enrollment,product:{id:'prod_other'}}]])assert.equal(r.exactActiveEnrollment(rows,expected),false)
})
test('physical one-time exact price and stock must be independently verified',()=>{
 assert.equal(r.verifiedPhysicalVariant(variant,expected),true)
 for(const v of [{...variant,stock:0},{...variant,unlimited_stock:true},{...variant,currency:'usd'},{...variant,visibility:'hidden'},{...variant,account:{id:'biz_other'}},{...variant,initial_price_due:{currency:'ars',amount:'130001'}}])assert.equal(r.verifiedPhysicalVariant(v,expected),false)
})
test('provider checkout configuration echo and fresh identical retrieval; not proof of paid commission',()=>{
 assert.deepEqual(r.confirmedCheckout(receipt,receipt,expected),{id:'ch_fixture',purchaseUrl:receipt.purchase_url})
 for(const x of [{...receipt,affiliate_code:'other'},{...receipt,id:'ch_other'},{...receipt,redirect_url:'https://evil.invalid'},{...receipt,purchase_url:'https://whop.com.evil.invalid/checkout/ch_fixture/'},{...receipt,purchase_url:'https://whop.com/checkout/ch_fixture/?a=other'},{...receipt,variant:{...receipt.variant,id:'plan_other'}}])assert.equal(r.confirmedCheckout(receipt,x,expected),null)
})
