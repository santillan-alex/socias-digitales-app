/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/reto-whop-sales-provider.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function loadRules(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const catalogRules=loadRules('src/lib/reto-catalogo.ts'),businessRules=loadRules('src/lib/reto-business.ts',{'./reto-catalogo':catalogRules}),commissionRules=loadRules('src/lib/reto-comisiones-internas.ts',{'./reto-catalogo':catalogRules,'./reto-business':businessRules})
const SELLER='biz_wCQ2aqZn3wJXuV',PAY='pay_Fixture',MEM='mem_Fixture',PROD='prod_Fixture',PLAN='plan_Fixture',BUYER='user_Buyer',AFF='aff_Fixture',OWNER='user_Affiliate'
const OTHER_PAY='pay_DiagOther',OTHER_MEM='mem_DiagOther'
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
 const deps={'./reto-comisiones-internas':commissionRules,'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:SELLER},'./reto-business':{RETO_BUSINESS_MAX_MINOR:100_000_000_000},'./whop-connection-server':{comprobarConexionWhop:async()=>{identities++;return opts.identity??{estado:'verificado',cuenta:{id:SELLER}}},leerAcotado:async r=>opts.badJson?Promise.reject(Error('secret')):r.json()}}
 const m={exports:{}};new Function('require','module','exports',code)(n=>deps[n]??require(n),m,m.exports)
 const f=async(raw,req)=>{
  const u=new URL(raw);assert.equal(u.origin,'https://api.whop.com');assert.equal(req.method,'GET');assert.equal(req.redirect,'error');assert.equal(req.cache,'no-store');assert.equal(req.headers.Authorization,'Bearer '+env.WHOP_API_KEY);assert.equal(req.headers['Api-Version-Date'],'2026-11-30')
  paths.push(u.pathname+u.search)
  if(opts.diag&&u.pathname==='/api/v1/payments/'+OTHER_PAY)return json(pay({id:OTHER_PAY,membership_id:OTHER_MEM}))
  if(opts.diag&&u.pathname==='/api/v1/memberships/'+OTHER_MEM)return json(membership({id:OTHER_MEM,affiliate:{id:AFF,user_id:BUYER,enabled:true,commission_source:'global'}}))
  if(opts.diag&&u.pathname==='/api/v1/payments/'+OTHER_PAY+'/fees')return json(fees([]))
  if(u.pathname==='/api/v1/payments'){pages++;return json(opts.pages?.[pages-1]??opts.list??list())}
  if(u.pathname==='/api/v1/payments/'+PAY){payReads++;return opts.payStatus?json({private:'private'},opts.payStatus):json(payReads>1&&opts.again?opts.again:opts.pay??pay({}))}
  if(u.pathname==='/api/v1/memberships/'+MEM)return opts.memberStatus?json({private:'private'},opts.memberStatus):json(opts.member??membership({}))
  if(u.pathname==='/api/v1/payments/'+PAY+'/fees')return opts.feeStatus?json({private:'private'},opts.feeStatus):json(opts.fees??fees())
  if(u.pathname.startsWith('/api/v1/products/')){const id=u.pathname.split('/').at(-1);return json({id,account:{id:SELLER},global_affiliate_status:'enabled',global_affiliate_percentage:30,member_affiliate_status:'disabled',member_affiliate_percentage:null,...opts.productRates?.[id]})}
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
test('the documented signed affiliate fee represents a positive exact payout magnitude, never mixed sign or negative gross',async()=>{
 const signed=fees([fee({amount:money('-321.98'),settlement_amount:money('-321.98')})])
 assert.deepEqual(await exact(fixture({fees:signed})),{estado:'verificada',venta:proof})
 for(const feeLine of [fee({amount:money('-321.98'),settlement_amount:money('321.98')}),fee({amount:money('321.98'),settlement_amount:money('-321.98')}),fee({amount:money('-0.00'),settlement_amount:money('-0.00')}),fee({amount:money('-321.99'),settlement_amount:money('-321.98')}),fee({amount:money('-321.98'),settlement_amount:money('-321.98','usd')})]){
  const r=await exact(fixture({fees:fees([feeLine])}));assert.equal(r.estado,'revisar');assert.equal(r.venta,undefined)
 }
 assert.equal((await exact(fixture({pay:pay({presentment_total:money('-12345.67')})}))).reason,'payment_incomplete')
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
 [fees([]),'commission_unverified'],[fees([fee(),fee()]),'commission_unverified'],[fees([fee({origin:'marketplace_affiliate_fee'})]),'commission_unverified'],[fees([fee(),fee({origin:'marketplace_affiliate_fee'})]),'commission_unverified'],[fees([fee({type:'unknown_fee_family'})]),'commission_unverified'],[fees([fee({collected_at:null})]),'commission_unverified'],[fees([fee({collected_at:'2026-12-01T03:00:00Z'})]),'commission_unverified'],[fees([fee({amount:money('0.00')})]),'commission_unverified'],[fees([fee({amount:money('-9.00')})]),'commission_unverified'],[fees([fee({amount:money('50000.00'),settlement_amount:money('50000.00')})]),'commission_unverified'],[fees([fee({amount:money('321.99')})]),'commission_unverified'],[fees([fee({amount:money('321.98','usd'),settlement_amount:money('321.98','usd')})]),'currency_mismatch'],[fees([fee({settlement_amount:money('321.98','usd')})]),'currency_mismatch'],[fees([fee()],{has_next_page:true}),'commission_unverified'],[fees([fee()],{has_previous_page:true}),'commission_unverified']
 ]
 for(const [raw,reason] of variants)assert.deepEqual(await exact(fixture({fees:raw})),{estado:'revisar',paymentId:PAY,reason})
})
test('direct specific affiliate origin is authoritative across documented broad fee families only',async()=>{
 for(const type of ['affiliate_program_fee','other_fee','whop_fee','processing_fee']){
  const result=await exact(fixture({fees:fees([fee({type,origin:'affiliate_fee'})])}));assert.deepEqual(result,{estado:'verificada',venta:proof},type)
 }
 for(const line of [fee({type:'unknown_fee',origin:'affiliate_fee'}),fee({type:'other_fee',origin:'marketplace_affiliate_fee'}),fee({type:'whop_fee',origin:'whop_processing_fee'}),fee({type:'affiliate_program_fee',origin:'application_fee'})]){
  assert.deepEqual(await exact(fixture({fees:fees([line])})),{estado:'revisar',paymentId:PAY,reason:'commission_unverified'})
 }
 assert.deepEqual(await exact(fixture({fees:fees([fee({type:'other_fee'}),fee({type:'whop_fee'})])})),{estado:'revisar',paymentId:PAY,reason:'commission_unverified'})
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


const diagEnv={...env,SOCIAS_RETO_WHOP_SYNC_ENABLED:'true',SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY:'true',SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED:'false',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true',SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:PAY+','+OTHER_PAY}
test('pilot diagnostics reads two configured exact IDs only, aggregates fee shapes by eligible membership, and reveals no IDs, amounts, buyer or fee text',async()=>{
 const f=fixture({diag:true,fees:fees([fee({amount:money('-321.98'),settlement_amount:money('-321.98')})])}),r=await f.m.diagnosticarComisionesPilotoWhopReto(diagEnv,f.f,now)
 assert.deepEqual(r,{estado:'lista',checked:2,affiliateVerified:{payments:1,shapes:{fee_lista_completa:1,fee_afiliada_unica:1,fee_familia_afiliada:1,fee_origen_directo:1,amount_negativo:1,settlement_negativo:1,fecha_valida:1,monedas_coinciden:1,signos_coinciden:1,magnitudes_coinciden:1,comision_verificada:1}},notVerified:{payments:1,shapes:{affiliate_no_verificada:1,fee_lista_completa:1,fee_afiliada_ausente:1}}})
 assert.equal(f.paths.length,6);assert.deepEqual(f.paths.sort(),['/api/v1/payments/'+PAY,'/api/v1/memberships/'+MEM,'/api/v1/payments/'+PAY+'/fees','/api/v1/payments/'+OTHER_PAY,'/api/v1/memberships/'+OTHER_MEM,'/api/v1/payments/'+OTHER_PAY+'/fees'].sort())
 assert.doesNotMatch(JSON.stringify(r),/pay_Fixture|mem_|user_|aff_|321\.98|PRIVATE|private@|fixture-api-key/)
})
test('fee diagnostic distinguishes actual malformed/foreign sign/time evidence without expanding any import rule',async()=>{
 for(const [raw,shape] of [
  [fees([fee({collected_at:null})]),'fecha_ausente'],
  [fees([fee({collected_at:'2026-12-02T03:01:01.123456Z'})]),'fecha_precision_extendida'],
  [fees([fee({collected_at:'2026-12-01T03:00:00Z'})]),'fecha_antes_del_pago'],
  [fees([fee({origin:'marketplace_affiliate_fee'})]),'fee_origen_marketplace'],
  [fees([fee({amount:money('-321.98'),settlement_amount:money('321.98')})]),'signos_distintos'],
  [fees([fee({amount:money('1.234','ars',3)})]),'amount_precision_no_dos'],
  [fees([fee()],{has_previous_page:true}),'fee_lista_incompleta'],
  [fees([fee(),fee()]),'fee_afiliada_multiple'],
 ]){
  const f=fixture({diag:true,fees:raw}),r=await f.m.diagnosticarComisionesPilotoWhopReto(diagEnv,f.f,now)
  assert.equal(r.affiliateVerified.shapes[shape],1,shape);assert.equal(r.affiliateVerified.payments,1)
 }
})
test('pilot diagnostic identifies only exact documented broad fee family using fixed counts, never raw unknown value',async()=>{
 for(const [type,shape,ok] of [['whop_fee','fee_familia_whop',true],['processing_fee','fee_familia_procesamiento',true],['other_fee','fee_familia_otra',true],['SECRET_UNRECOGNIZED_PROVIDER_PAYLOAD','fee_familia_no_admitida',false]]){
  const f=fixture({diag:true,fees:fees([fee({type,origin:'affiliate_fee'})])}),r=await f.m.diagnosticarComisionesPilotoWhopReto(diagEnv,f.f,now)
  assert.equal(r.affiliateVerified.shapes.fee_familia_distinta,1);assert.equal(r.affiliateVerified.shapes[shape],1)
  assert.equal(r.affiliateVerified.shapes[ok?'comision_verificada':'comision_en_revision'],1)
  assert.doesNotMatch(JSON.stringify(r),/SECRET_UNRECOGNIZED_PROVIDER_PAYLOAD/)
 }
})
test('pilot fee diagnosis is disabled unless exact two distinct IDs and explicit production pilot flags, never arbitrary scan',async()=>{
 for(const patch of [{VERCEL_ENV:'preview'},{SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED:'true'},{SOCIAS_RETO_WHOP_SYNC_LIVE_ENABLED:undefined},{SOCIAS_RETO_WHOP_SYNC_SCHEMA_READY:'false'},{SOCIAS_RETO_WHOP_SYNC_ENABLED:'false'},{SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'false'},{SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:PAY},{SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:PAY+','+PAY},{SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:PAY+','+OTHER_PAY+',pay_Third'},{SOCIAS_RETO_WHOP_SYNC_PILOT_PAYMENT_IDS:'pay_../unsafe,'+PAY}]){
  const f=fixture({diag:true});assert.equal((await f.m.diagnosticarComisionesPilotoWhopReto({...diagEnv,...patch},f.f,now)).estado,'deshabilitado');assert.deepEqual(f.paths,[]);assert.equal(f.identities,0)
 }
})
test('admin fee diagnostic route is read-only, requires verified admin authorization and accepts no supplied IDs',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../src/app/api/admin/reto-whop-sales-sync/diagnostico/route.ts'),'utf8'),js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 let allowed=false,calls=0;const m={exports:{}},deps={'@/lib/reto-business-sales-server':{autorizarVentasReto:async scope=>{assert.equal(scope,'admin');return allowed?{admin:true}:{error:Response.json({error:'denied'},{status:403})}},ventasRetoJson:(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})},'@/lib/reto-whop-sales-provider':{diagnosticarComisionesPilotoWhopReto:async()=>{calls++;return {estado:'lista',checked:2,affiliateVerified:{payments:1,shapes:{}},notVerified:{payments:1,shapes:{}}}}}}
 new Function('require','module','exports',js)(n=>deps[n]??require(n),m,m.exports)
 const req=(query='')=>new Request('https://app.sociasdigitales.com/api/admin/reto-whop-sales-sync/diagnostico'+query)
 assert.equal((await m.exports.GET(req())).status,403);assert.equal(calls,0)
 allowed=true;assert.equal((await m.exports.GET(req('?paymentId=pay_other'))).status,400);assert.equal(calls,0)
 const r=await m.exports.GET(req());assert.equal(r.status,200);assert.equal(calls,1);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(m.exports.POST,undefined)
})

test('internal exceptional commission requires exact distinct buyer, multiple paid physical pairs, explicit affiliate null and complete known non-affiliate fees',async()=>{
 const lines=[{product_id:PROD,variant_id:PLAN,quantity:1},{product_id:'prod_Second',variant_id:'plan_Second',quantity:2},{product_id:'prod_Third',variant_id:'plan_Third',quantity:1}],basePay=pay({line_items:lines}),baseMember=membership({affiliate:null}),baseFees=fees([{type:'processing_fee',origin:'payment_processing_percentage_fee'},{type:'whop_fee',origin:'whop_processing_fee'}]),lookup=(opts={},subject=OWNER)=>{const f=fixture({pay:basePay,member:baseMember,fees:baseFees,...opts});return f.m.leerPagoWhopSinComisionInterna(PAY,subject,1234567,env,f.f,now)}
 assert.deepEqual(await lookup(),{paymentId:PAY,grossMinor:1234567,paidAt:'2026-12-02T03:01:00.000Z',updatedAt:'2026-12-02T03:02:00.000Z',lines:['prod_Fixture:plan_Fixture:1','prod_Second:plan_Second:2','prod_Third:plan_Third:1'],rateBps:3000,providerGrossUSDMinor:null})
 for(const opts of [{productRates:{prod_Second:{global_affiliate_percentage:40}}},{productRates:{prod_Third:{global_affiliate_percentage:null}}},{productRates:{prod_Third:{member_affiliate_status:'enabled',member_affiliate_percentage:40}}},{productRates:{prod_Third:{account:{id:'biz_other'}}}},{member:membership({affiliate:undefined})},{member:membership({affiliate:{id:AFF,user_id:OWNER,enabled:false}})},{member:membership({affiliate:{id:AFF,user_id:BUYER,enabled:true}})},{fees:fees([])},{fees:fees([fee()])},{fees:fees([fee({type:'other_fee',origin:'affiliate_fee'})])},{fees:fees([{type:'whop_fee',origin:'unknown'}])},{fees:fees(baseFees.data,{has_next_page:true})},{pay:pay({line_items:lines.slice(0,1)})},{pay:pay({line_items:[lines[0],lines[0]]})},{pay:pay({line_items:lines,substatus:'refunded'})},{again:pay({line_items:lines.slice(0,2)})}])assert.equal(await lookup(opts),null)
 assert.equal(await lookup({},BUYER),null)
})

test('optional authoritative Whop charge-time USD is captured only with exact same ARS total, all line sums and no tax/surcharge/discount; never changes computation',async()=>{
 const lines=[{product_id:PROD,variant_id:PLAN,quantity:1,subtotal:money('5000.00'),discount_amount:money('0.00')},{product_id:'prod_Second',variant_id:'plan_Second',quantity:1,subtotal:money('7345.67'),discount_amount:null}],raw=pay({line_items:lines,usd_total:money('129.58','usd'),subtotal:money('12345.67'),total:money('12345.67'),amount_charged:money('12345.67'),tax_amount:null,presentment_tax_amount:null,surcharge:null,promo_code_id:null})
 async function run(over={},again){const f=fixture({pay:{...raw,...over},again,member:membership({affiliate:null}),fees:fees([{type:'processing_fee',origin:'payment_processing_percentage_fee'}])});return f.m.leerPagoWhopSinComisionInterna(PAY,OWNER,1234567,env,f.f,now)}
 assert.equal((await run()).providerGrossUSDMinor,12958)
 for(const over of [{usd_total:null},{usd_total:money('129.58','ars')},{usd_total:money('129.58','usd',3)},{tax_amount:money('1.00')},{presentment_tax_amount:undefined},{surcharge:money('1.00')},{promo_code_id:'promo_fixture'},{subtotal:money('12345.68')},{amount_charged:money('12345.68')},{line_items:[{...lines[0],subtotal:money('4999.99')},lines[1]]}])assert.equal((await run(over)).providerGrossUSDMinor,null)
 assert.equal((await run({}, {...raw,usd_total:money('129.59','usd')})).providerGrossUSDMinor,null)
})
