const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function load(file,mocks={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(mocks,n)?mocks[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),photo=load('src/lib/whop-photo.ts'),seller=account.WHOP_EXPECTED_BUSINESS
const domain=load('src/lib/whop-public-catalog.ts',{'./whop-connection':account,'./whop-photo':photo})
const inventoryDomain=load('src/lib/whop-inventory.ts',{'./whop-connection':account,'./whop-photo':photo})
const helper=load('src/lib/whop-inventory-soldout.ts',{'./whop-connection':account})
const checkout=load('src/lib/whop-single-checkout.ts',{'./whop-connection':account,'./whop-public-catalog':domain})
const reconciler=load('src/lib/whop-catalog-reconcile.ts',{'./whop-connection':account,'./whop-public-catalog':domain})
const provider=load('src/lib/whop-single-checkout-provider.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':{leerAcotado:r=>r.json()},'./whop-single-checkout':checkout})
const now=new Date().toISOString(),old=(n,agotado=false)=>({productId:'prod_fixture'+n,variantId:'plan_fixture'+n,title:'Cartera '+n,priceARS:'15000.00',productoUrl:'https://whop.com/mujerblack/bolso-'+n,fotoUrl:'https://img-v2-prod.whop.com/fixture-'+n+'.jpg',...(agotado?{agotado:true}:{})})
const row=(n,over={})=>({productoId:'prod_fixture'+n,varianteId:'plan_fixture'+n,titulo:'Cartera '+n,precioARS:'15000.00',foto:'faltante',productoUrl:'https://whop.com/mujerblack/bolso-'+n,...over})
const result=productos=>({estado:'lista',cuenta:seller,productos,consultadoEn:now})
const rawSnapshot=items=>({key:'mujerblack',revision:2,observed_at:now,items})
const ids=[old(1).productId,old(2).productId]
const tuple={sellerId:seller,productId:old(1).productId,variantId:old(1).variantId,productUrl:old(1).productoUrl,priceARS:old(1).priceARS}
test('sold-out snapshot preserves exact private tuple but projects only marker, photo and safe display data; checkout unavailable',()=>{
 const sold=old(1,true),available=old(2),raw=rawSnapshot([sold,available])
 const projected=domain.mirrorSnapshot(raw).publico
 assert.equal(domain.esMirrorPublico(projected),true)
 assert.equal(projected.productos[0].agotado,true)
 assert.equal(projected.productos[0].fotoUrl,sold.fotoUrl)
 assert.equal(projected.productos[0].precioARS,sold.priceARS)
 assert.equal(projected.productos[0].productoUrl,undefined)
 assert.equal(projected.productos[1].productoUrl,available.productoUrl)
 assert.equal(projected.productos[1].agotado,undefined)
 assert.equal(raw.items[0].productoUrl,sold.productoUrl)
 assert.equal(checkout.checkoutTuple(raw,ids[0]),null)
 assert.deepEqual(checkout.checkoutProductIds(raw,ids,160),[ids[1]])
 assert.ok(checkout.checkoutTuple(raw,ids[1]))
 for(const invalid of [null,'true',1,{}])assert.equal(domain.mirrorSnapshot(rawSnapshot([{...sold,agotado:invalid}])),null)
 assert.equal(domain.esMirrorPublico({...projected,productos:[{...projected.productos[0],productoUrl:sold.productoUrl}]}),false)
})
test('default missing or stock hint alone never approves: exact prior plan zero verified keeps item and photo',async()=>{
 const prev=[old(1),old(2),old(3),old(4),old(5),old(7)]
 const inv=result([
  row(1,{varianteId:null,precioARS:null,productoUrl:undefined}),
  row(2),
  row(3,{varianteId:null,precioARS:null,productoUrl:undefined}),
  row(5,{varianteId:'plan_changed',stockCeroInformado:true}),
  row(6,{varianteId:null,precioARS:null,productoUrl:undefined}),
  row(7,{stockCeroInformado:true}),
 ])
 const called=[]
 const enriched=await helper.completarStockEspejo(inv,prev,async t=>{called.push(t);return t.productId===old(3).productId?'sin_comprobar':'agotado'})
 assert.deepEqual(called.map(t=>[t.productId,t.variantId]),[[old(1).productId,old(1).variantId],[old(3).productId,old(3).variantId],[old(7).productId,old(7).variantId]])
 const rows=enriched.productos
 assert.equal(rows[0].agotado,true);assert.equal(rows[0].varianteId,old(1).variantId);assert.equal(rows[0].fotoUrl,old(1).fotoUrl)
 assert.deepEqual(rows[1],inv.productos[1])
 assert.equal(rows[2].agotado,undefined);assert.equal(rows[2].varianteId,null)
 assert.equal(rows[3].varianteId,null);assert.equal(rows[4].varianteId,null)
 assert.equal(rows[5].agotado,true)
 assert.equal(inventoryDomain.esResultadoInventario(enriched),true)
 assert.ok(!rows.some(p=>p.productoId===old(4).productId)) // no missing/hidden resurrection
 const out=reconciler.reconciliarCatalogoWhop(prev.map(p=>p.productId),enriched)
 assert.deepEqual(out.items.map(p=>p.productId),[old(1).productId,old(2).productId,old(7).productId])
 assert.deepEqual(out.missingIds,[old(3).productId,old(4).productId,old(5).productId])
 assert.deepEqual(out.items[0],{...old(1),agotado:true})
 assert.equal(domain.mirrorSelection(enriched,[old(3).productId]),null)
})
test('previous sold-out marker clears only after current native exact positive verification, never new plan or error',async()=>{
 const previous=[old(1,true)]
 for(const [newRow,status,eligible] of [
  [row(1,{precioARS:'15000'}),'disponible',true],
  [row(1),'agotado',true],
  [row(1),'sin_comprobar',true],
  [row(1),'no_elegible',false],
  [row(1,{varianteId:'plan_replacement'}),'disponible',false],
  [row(1,{precioARS:'15001.00'}),'disponible',true],
  [row(1,{precioARS:'15001.00'}),'sin_comprobar',true],
  [row(1,{productoUrl:'https://whop.com/mujerblack/otro'}),'disponible',false],
 ]){
  const enriched=await helper.completarStockEspejo(result([newRow]),previous,async()=>status)
  assert.equal(inventoryDomain.esProductoComercialReto(enriched.productos[0]),eligible)
  const selected=domain.mirrorSelection(enriched,[old(1).productId])
  if(eligible){assert.equal(selected[0].variantId,old(1).variantId);assert.equal(selected[0].agotado,status==='agotado'||status==='sin_comprobar'?true:undefined);assert.equal(selected[0].priceARS,status==='sin_comprobar'?old(1).priceARS:newRow.precioARS)}
  else assert.equal(selected,null)
 }
 let called=0
 const notReady={...result([]),estado:'incompleto'}
 assert.equal(await helper.completarStockEspejo(notReady,previous,async()=>{called++;return 'agotado'}),notReady)
 assert.equal(called,0)
})
test('native stock verifier uses read-only exact requests; product must still be public, plan hidden by zero permitted, unknown/unlimited/mismatched price/IDs not sold out',async()=>{
 const baseProduct={id:tuple.productId,account:{id:seller},visibility:'visible',route:'bolso-1',default_variant:null}
 const baseVariant={id:tuple.variantId,account:{id:seller},product:{id:tuple.productId},visibility:'visible',release_method:'buy_now',billing_type:'one_time',currency:'ars',initial_price:15000,unlimited_stock:false,stock:0}
 const env={WHOP_API_KEY:'mock-test-only',SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED:'true'}
 for(const [p,v,expected] of [
  [baseProduct,baseVariant,'agotado'],
  [baseProduct,{...baseVariant,visibility:'hidden'},'agotado'],
  [{...baseProduct,default_variant:{id:tuple.variantId}},{...baseVariant,stock:1},'disponible'],
  [{...baseProduct,visibility:'hidden'},baseVariant,'no_elegible'],
  [{...baseProduct,default_variant:{id:'plan_changed'}},baseVariant,'no_elegible'],
  [baseProduct,{...baseVariant,stock:'0'},'sin_comprobar'],
  [baseProduct,{...baseVariant,stock:null},'sin_comprobar'],
  [baseProduct,{...baseVariant,unlimited_stock:true},'no_elegible'],
  [baseProduct,{...baseVariant,product:{id:'prod_other'}},'no_elegible'],
  [baseProduct,{...baseVariant,initial_price:15001},'no_elegible'],
  [baseProduct,{...baseVariant,billing_type:'renewal'},'no_elegible'],
  [baseProduct,{...baseVariant,currency:'usd'},'no_elegible'],
 ]){
  const calls=[];const transport=async(url,opt)=>{calls.push([url,opt.method]);return Response.json(url.endsWith('/products/'+tuple.productId)?p:v)}
  assert.equal(await provider.comprobarDisponibilidadEspejo(tuple,env,transport),expected)
  assert.deepEqual(calls,[['https://api.whop.com/api/v1/products/'+tuple.productId,'GET'],['https://api.whop.com/api/v1/variants/'+tuple.variantId,'GET']])
 }
 assert.equal(await provider.comprobarDisponibilidadEspejo(tuple,env,async()=>{throw Error('offline')}),'sin_comprobar')
})
test('admin manual publication rechecks sold-out rows with prior plan, round-trip marker verified, public route never reads provider',async t=>{
 let stored=rawSnapshot([old(1),old(2)]),writes=0,providerReads=0,stock='agotado',rows=result([row(1,{varianteId:null,precioARS:null,productoUrl:undefined}),row(2)])
 const db={from(){let value=null,revision=null;const q={select(){return q},eq(k,v){if(k==='revision')revision=v;return q},update(v){value=v;return q},async maybeSingle(){
  if(!value)return {data:stored,error:null}
  if(revision!==stored.revision)return {data:null,error:{}}
  writes++;stored={...stored,...value};return {data:stored,error:null}
 }};return q}}
 const s=load('src/lib/whop-public-catalog-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>db},'./whop-inventory-server':{leerInventarioWhop:async()=>rows},'./whop-connection':account,'./whop-inventory-soldout':helper,'./whop-single-checkout-provider':{comprobarDisponibilidadEspejo:async t=>{assert.equal(t.variantId,old(1).variantId);assert.equal(t.priceARS,rows.productos[0].precioARS??old(1).priceARS);providerReads++;return stock}},'./whop-public-catalog':domain})
 t.mock.method(Date,'now',()=>new Date(now).valueOf())
 const enabled=process.env.SOCIAS_WHOP_ESPEJO_HABILITADO;process.env.SOCIAS_WHOP_ESPEJO_HABILITADO='true'
 try{
  const preview=await s.leerInventarioWhopParaEspejo()
  assert.equal(preview.productos[0].agotado,true);assert.equal(writes,0);assert.equal(providerReads,1)
  assert.equal((await s.publicarEspejoWhop({confirmado:true,revision:2,ids})).status,200)
  assert.deepEqual(stored.items[0],old(1,true));assert.equal(writes,1);assert.equal(providerReads,2)
  assert.equal((await s.leerEspejoWhopPublico()).productos[0].agotado,true)
  assert.equal(providerReads,2)
  stock='sin_comprobar';assert.equal((await s.publicarEspejoWhop({confirmado:true,revision:3,ids})).status,200);assert.equal(stored.items[0].agotado,true);assert.equal(writes,2)
  stock='no_elegible';assert.equal((await s.publicarEspejoWhop({confirmado:true,revision:4,ids})).status,422);assert.equal(writes,2)
  stock='disponible';rows=result([row(1,{precioARS:'15001.00'}),row(2)])
  assert.equal((await s.publicarEspejoWhop({confirmado:true,revision:4,ids})).status,200)
  assert.equal(stored.items[0].agotado,undefined);assert.equal(stored.items[0].priceARS,'15001.00');assert.equal(writes,3)
 }finally{if(enabled===undefined)delete process.env.SOCIAS_WHOP_ESPEJO_HABILITADO;else process.env.SOCIAS_WHOP_ESPEJO_HABILITADO=enabled}
})
