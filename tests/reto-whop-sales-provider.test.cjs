/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/reto-whop-sales-provider.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const SELLER='biz_wCQ2aqZn3wJXuV',PAY='pay_Fixture',MEM='mem_Fixture',PROD='prod_Fixture',PLAN='plan_Fixture',BUYER='user_Buyer',AFF='aff_Fixture',OWNER='user_Affiliate'
const now=new Date('2026-12-03T15:00:00.000Z'),env={VERCEL_ENV:'production',WHOP_ENVIRONMENT:'production',WHOP_API_KEY:'fixture-api-key-never-projected'}
const money=(amount,currency='ars',decimals=2)=>({amount,currency,decimals,display_decimals:2})
const pay=opts=>({id:PAY,account_id:SELLER,product_id:PROD,variant_id:PLAN,membership_id:MEM,user:{id:BUYER,name:'PRIVATE BUYER'},status:'paid',substatus:'succeeded',currency:'ars',presentment_total:money('12345.67'),refunded_amount:money('0.00'),presentment_refunded_amount:money('0.00'),tax_refunded_amount:money('0.00'),auto_refunded:false,refunded_at:null,dispute_alerted_at:null,dispute_created_at:null,created_at:'2026-12-02T02:59:00.000Z',paid_at:'2026-12-02T03:01:00.000Z',updated_at:'2026-12-02T03:02:00.000Z',customer_email:'private@example.invalid',metadata:{secret:'PRIVATE'},...opts})
const membership=opts=>({id:MEM,account:{id:SELLER},product_id:PROD,variant_id:PLAN,user_id:BUYER,affiliate:{id:AFF,user_id:OWNER,enabled:true,commission_source:'global',commission_percentage:'DO NOT USE'},member:{email:'private@example.invalid'},...opts})
const fee=(opts={})=>({type:'affiliate_program_fee',origin:'affiliate_fee',amount:money('321.98'),settlement_amount:money('321.98'),collected_at:'2026-12-02T03:01:01.000Z',label:'PRIVATE',...opts})
const fees=(data=[{type:'processing_fee',origin:'payment_processing_percentage_fee'},fee()],page={})=>({data,page_info:{has_next_page:false,has_previous_page:false,end_cursor:null,start_cursor:null,...page}})
const list=(data=[pay({})],page={})=>({data,page_info:{has_next_page:false,has_previous_page:false,total_count:data.length,total_count_capped:false,end_cursor:null,start_cursor:null,...page}})
const json=(x,status=200)=>Response.json(x,{status})
function fixture(opts={}){
 const paths=[];let payReads=0,identities=0,pages=0
 const deps={'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:SELLER},'./reto-business':{RETO_BUSINESS_MAX_MINOR:100_000_000_000},'./whop-connection-server':{comprobarConexionWhop:async()=>{identities++;return opts.identity??{estado:'verificado',cuenta:{id:SELLER}}},leerAcotado:async r=>opts.badJson?Promise.reject(Error('secret')):r.json()}}
 const m={exports:{}};new Function('require','module','exports',code)(n=>deps[n]??require(n),m,m.exports)
 const f=async(raw,req)=>{
  const u=new URL(raw);assert.equal(u.origin,'https://api.whop.com');assert.equal(req.method,'GET');assert.equal(req.redirect,'error');assert.equal(req.cache,'no-store');assert.equal(req.headers.Authorization,'Bearer '+env.WHOP_API_KEY);assert.equal(req.headers['Api-Version-Date'],'2026-11-30')
  paths.push(u.pathname+u.search)
  if(u.pathname==='/api/v1/payments'){pages++;return json(opts.pages?.[pages-1]??opts.list??list())}
  if(u.pathname==='/api/v1/payments/'+PAY){payReads++;return opts.payStatus?json({private:'private'},opts.payStatus):json(payReads>1&&opts.again?opts.again:opts.pay??pay({}))}
  if(u.pathname==='/api/v1/memberships/'+MEM)return opts.memberStatus?json({private:'private'},opts.memberStatus):json(opts.member??membership({}))
  if(u.pathname==='/api/v1/payments/'+PAY+'/fees')return opts.feeStatus?json({private:'private'},opts.feeStatus):json(opts.fees??fees())
  return json({},404)
 }
 return {m:m.exports,f,paths,get identities(){return identities},get payReads(){return payReads}}
}
const exact=(f,extra=env)=>f.m.leerVentaWhopReto(PAY,extra,f.f,now)
const scan=(f,extra=env,products)=>f.m.leerVentasWhopReto(extra,f.f,now,products)
const proof={paymentId:PAY,merchantId:SELLER,productId:PROD,variantId:PLAN,membershipId:MEM,affiliateId:AFF,affiliateUserId:OWNER,saleDate:'2026-12-02',grossCurrency:'ARS',grossMinor:1234567,commissionCurrency:'ARS',commissionMinor:32198,paidAt:'2026-12-02T03:01:00.000Z',updatedAt:'2026-12-02T03:02:00.000Z'}
test('exact paid proof returns only sanitized authoritative merchant/affiliate identities and actual collected integer cents',async()=>{
 const f=fixture(),result=await exact(f)
 assert.deepEqual(result,{estado:'verificada',venta:proof});assert.equal(f.identities,1);assert.equal(f.payReads,2)
 assert.deepEqual(f.paths.sort(),['/api/v1/memberships/'+MEM,'/api/v1/payments/'+PAY,'/api/v1/payments/'+PAY,'/api/v1/payments/'+PAY+'/fees'].sort())
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|private@|BUYER|Buyer|commission_percentage|fixture-api-key/)
})
test('exact proof supports USD and Córdoba-local paid date, not creation date or provider rounding',async()=>{
 const f=fixture({pay:pay({currency:'usd',presentment_total:money('19.01','usd'),refunded_amount:money('0','usd'),presentment_refunded_amount:money('0','usd'),tax_refunded_amount:money('0','usd'),paid_at:'2026-12-02T02:59:59.000Z'}),fees:fees([fee({amount:money('5.03','usd'),settlement_amount:money('5.03','usd')})])})
 const result=await exact(f);assert.equal(result.estado,'verificada');assert.equal(result.venta.saleDate,'2026-12-01');assert.equal(result.venta.grossCurrency,'USD');assert.equal(result.venta.grossMinor,1901);assert.equal(result.venta.commissionMinor,503)
})
test('incomplete or wrong payment identity, malformed amount or old/nonpaid charge fails closed',async()=>{
 for(const [delta,expected] of [[{id:'pay_Other'},'incompleto'],[{account_id:'biz_Other'},'incompleto'],[{product_id:null},'payment_incomplete'],[{variant_id:'plan_../../bad'},'payment_incomplete'],[{user:null},'payment_incomplete'],[{membership_id:null},'membership_unverified'],[{status:'pending',substatus:'pending'},'not_paid'],[{paid_at:'2026-11-30T12:00:00Z',created_at:'2026-11-29T12:00:00Z'},'out_of_edition'],[{paid_at:'2026-12-09T00:00:00Z'},'payment_incomplete'],[{paid_at:'2026-11-31T02:00:00Z'},'payment_incomplete'],[{presentment_total:money(123.45)},'payment_incomplete'],[{presentment_total:money('1e4')},'payment_incomplete'],[{presentment_total:money('123.456')},'payment_incomplete'],[{presentment_total:money('0001.00')},'payment_incomplete'],[{presentment_total:money('12.00','eur')},'payment_incomplete'],[{presentment_total:money('1000000001.00')},'payment_incomplete'],[{presentment_total:money('10.00','ars',3)},'payment_incomplete'],[{presentment_total:null},'payment_incomplete'],[{currency:'usd'},'currency_mismatch'],[{dispute_created_at:undefined},'payment_incomplete'],[{refunded_amount:null},'payment_incomplete']]){
  const f=fixture({pay:pay(delta)});const r=await exact(f);assert.equal(r.reason??r.estado,expected,JSON.stringify(delta));assert.equal(r.venta,undefined);assert.equal(f.paths.length,1)
 }
})
test('refunded, partial and disputed payments are holds, never proof or reversal authorization',async()=>{
 for(const delta of [{substatus:'refunded'},{substatus:'partially_refunded'},{substatus:'dispute_won'},{substatus:'resolution_under_review'},{auto_refunded:true},{refunded_at:'2026-12-02T10:00:00Z'},{dispute_alerted_at:'2026-12-02T10:00:00Z'},{dispute_created_at:'2026-12-02T10:00:00Z'},{refunded_amount:money('0.01')},{presentment_refunded_amount:money('0.01')},{tax_refunded_amount:money('0.01')}]){
  assert.deepEqual(await exact(fixture({pay:pay(delta)})),{estado:'revisar',paymentId:PAY,reason:'refund_or_dispute'})
 }
})
test('membership and affiliate identities must match merchant, buyer, product, variant; never self-referral or disabled affiliate',async()=>{
 for(const [member,expected] of [[membership({id:'mem_Another'}),'membership_unverified'],[membership({account:{id:'biz_Other'}}),'membership_unverified'],[membership({product_id:'prod_Other'}),'membership_unverified'],[membership({variant_id:'plan_Other'}),'membership_unverified'],[membership({user_id:'user_Other'}),'membership_unverified'],[membership({affiliate:null}),'affiliate_unverified'],[membership({affiliate:{...membership({}).affiliate,user_id:BUYER}}),'affiliate_unverified'],[membership({affiliate:{...membership({}).affiliate,id:'bad'}}),'affiliate_unverified'],[membership({affiliate:{...membership({}).affiliate,enabled:false}}),'affiliate_unverified'],[membership({affiliate:{...membership({}).affiliate,commission_source:'marketplace'}}),'affiliate_unverified']]){
  const f=fixture({member});assert.deepEqual(await exact(f),{estado:'revisar',paymentId:PAY,reason:expected})
 }
})
test('commission requires exactly one collected Affiliate Fee; no rates, no unrelated/uncollected/ambiguous fee, no mixed money',async()=>{
 const variants=[
 [fees([]),'commission_unverified'],[fees([fee(),fee()]),'commission_unverified'],[fees([fee({origin:'marketplace_affiliate_fee'})]),'commission_unverified'],[fees([fee(),fee({origin:'marketplace_affiliate_fee'})]),'commission_unverified'],[fees([fee({type:'whop_fee'})]),'commission_unverified'],[fees([fee({collected_at:null})]),'commission_unverified'],[fees([fee({collected_at:'2026-12-01T03:00:00Z'})]),'commission_unverified'],[fees([fee({amount:money('0.00')})]),'commission_unverified'],[fees([fee({amount:money('-9.00')})]),'commission_unverified'],[fees([fee({amount:money('50000.00'),settlement_amount:money('50000.00')})]),'commission_unverified'],[fees([fee({amount:money('321.99')})]),'commission_unverified'],[fees([fee({amount:money('321.98','usd'),settlement_amount:money('321.98','usd')})]),'currency_mismatch'],[fees([fee({settlement_amount:money('321.98','usd')})]),'currency_mismatch'],[fees([fee()],{has_next_page:true}),'commission_unverified'],[fees([fee()],{has_previous_page:true}),'commission_unverified']
 ]
 for(const [raw,reason] of variants)assert.deepEqual(await exact(fixture({fees:raw})),{estado:'revisar',paymentId:PAY,reason})
})
test('exact payment readback holds observed refund or changed evidence rather than granting stale credit',async()=>{
 for(const [again,reason] of [[pay({substatus:'partially_refunded'}),'refund_or_dispute'],[pay({updated_at:'2026-12-02T03:03:00Z'}),'provider_changed'],[pay({presentment_total:money('12500.00')}),'provider_changed']]){
  assert.deepEqual(await exact(fixture({again})),{estado:'revisar',paymentId:PAY,reason})
 }
})
test('production merchant identity and permissions, exact pay IDs and malformed/transport errors never expose raw responses',async()=>{
 for(const identity of [{estado:'verificado',cuenta:{id:'biz_Other'}},{estado:'sin_permiso'}]){
  const f=fixture({identity});assert.deepEqual(await exact(f),{estado:'denegado'});assert.deepEqual(f.paths,[])
 }
 for(const cfg of [{...env,VERCEL_ENV:'preview'},{...env,WHOP_API_KEY:'invalid key'},{...env,WHOP_ENVIRONMENT:'sandbox'}]){
  const f=fixture();assert.deepEqual(await exact(f,cfg),{estado:'denegado'});assert.equal(f.identities,0);assert.deepEqual(f.paths,[])
 }
 for(const opts of [{payStatus:403},{memberStatus:401},{feeStatus:403}])assert.deepEqual(await exact(fixture(opts)),{estado:'denegado'})
 assert.deepEqual(await exact(fixture({badJson:true})),{estado:'incompleto'})
 assert.deepEqual(await exact(fixture({memberStatus:404})),{estado:'revisar',paymentId:PAY,reason:'membership_unverified'})
 assert.deepEqual(await exact(fixture({feeStatus:404})),{estado:'revisar',paymentId:PAY,reason:'commission_unverified'})
 const f=fixture();assert.deepEqual(await f.m.leerVentaWhopReto('pay_../../unsafe',env,f.f,now),{estado:'incompleto'});assert.deepEqual(f.paths,[])
})
test('bounded listing validates exact merchant, includes all statuses, uses product filter and projects verified one plus held payment only',async()=>{
 const disputed=pay({id:'pay_Disputed',substatus:'dispute_under_review',created_at:'2026-12-02T04:00:00Z'})
 const f=fixture({list:list([disputed,pay({})])})
 const result=await scan(f,env,[PROD]);assert.deepEqual(result,{estado:'lista',ventas:[proof],revisar:[{paymentId:'pay_Disputed',reason:'refund_or_dispute'}]})
 const params=new URLSearchParams(f.paths[0].split('?')[1]);assert.equal(params.get('account_id'),SELLER);assert.equal(params.get('mode'),'account_sales');assert.equal(params.get('status'),null);assert.equal(params.get('created_after'),'2026-12-01T02:59:59.999Z');assert.deepEqual(params.getAll('product_ids'),[PROD]);assert.equal(f.identities,1)
})
test('listing refuses incomplete pagination, duplicate/foreign/out-of-filter records, wrong totals and permission errors without partial proofs',async()=>{
 const bad=[list([pay({account_id:'biz_Outside'})]),list([pay({product_id:'prod_Outside'})]),list([pay({}),pay({})]),list([pay({created_at:'2026-11-20T00:00:00Z'})]),list([pay({})],{total_count:2}),list([pay({})],{total_count:null}),list([pay({})],{total_count_capped:true}),list([pay({})],{total_count:99}),list([pay({})],{has_next_page:true,end_cursor:null,total_count:2})]
 for(const entries of bad){const f=fixture({list:entries});assert.deepEqual(await scan(f,env,[PROD]),{estado:'incompleto',ventas:[],revisar:[]});assert.equal(f.paths.length,1)}
 const duplicate=fixture({pages:[list([pay({})],{has_next_page:true,end_cursor:'c1',total_count:2}),list([pay({})],{total_count:2})]})
 assert.deepEqual(await scan(duplicate),{estado:'incompleto',ventas:[],revisar:[]});assert.equal(duplicate.paths.length,2)
 const denied=fixture({memberStatus:403});assert.deepEqual(await scan(denied),{estado:'denegado',ventas:[],revisar:[]})
 const f=fixture();for(const ids of [[],[PROD,PROD],['prod_/bad']])assert.deepEqual(await scan(f,env,ids),{estado:'incompleto',ventas:[],revisar:[]});assert.deepEqual(f.paths,[])
})
