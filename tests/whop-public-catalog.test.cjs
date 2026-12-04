const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const photo=load('src/lib/whop-photo.ts'),account=load('src/lib/whop-connection.ts'),domain=load('src/lib/whop-public-catalog.ts',{'./whop-connection':account,'./whop-photo':photo}),id=account.WHOP_EXPECTED_BUSINESS
const product=(n)=>({productoId:'prod_fixture'+n,titulo:n===1?'Cartera de prueba':'Labial de prueba',varianteId:'plan_fixture'+n,precioARS:'504000.00',foto:'faltante'})
const now=new Date().toISOString(),inventory={estado:'lista',productos:[product(1),product(2),{...product(3),varianteId:null,precioARS:null}],cuenta:id,consultadoEn:now}
const sel={revision:null,ids:['prod_fixture1','prod_fixture2'],confirmado:true}
test('selected ARS products only, private source IDs not shown publicly, no invented photos',()=>{
 const items=domain.mirrorSelection(inventory,sel.ids);assert.equal(items.length,2)
 const snapshot=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items});assert.ok(domain.esMirrorPublico(snapshot.publico))
 assert.equal(snapshot.publico.productos[0].precioARS,'504000.00');assert.equal(snapshot.publico.productos[1].categoria,'maquillaje')
 assert.doesNotMatch(JSON.stringify(snapshot.publico),/variantId|plan_fixture|productId|image_url|secret/)
 assert.equal(snapshot.publico.productos[0].foto,'pendiente')
 for(const ids of [[],['prod_fixture3'],['prod_fixture1','prod_fixture1'],['prod_other']])assert.equal(domain.mirrorSelection(inventory,ids),null)
 assert.equal(domain.mirrorSelection({...inventory,cuenta:'biz_other'},sel.ids),null)
 assert.equal(domain.mirrorSelection({...inventory,estado:'error'},sel.ids),null)
 for(const body of [{...sel,confirmado:false},{...sel,ids:['prod_a','prod_a']},{...sel,revision:0},{...sel,price:'0'}])assert.equal(domain.parseMirrorSelection(body),null)
})
test('stale/invalid snapshot unavailable; selected set and timestamp no partial projection',()=>{
 const items=domain.mirrorSelection(inventory,sel.ids),stale=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:'2020-01-01T00:00:00.000Z',items})
 assert.equal(stale.publico.estado,'error');assert.deepEqual(stale.publico.productos,[])
 for(const x of [{key:'other',revision:1,observed_at:now,items},{key:'mujerblack',revision:1,observed_at:now,items:[...items,items[0]]},{key:'mujerblack',revision:1,observed_at:now,items:[{...items[0],priceARS:'0'}]},{key:'mujerblack',revision:1,observed_at:now,items:[{...items[0],secret:'secret'}]}])assert.equal(domain.mirrorSnapshot(x),null)
})
function fakeDb(initial=null){
 let row=initial,readCount=0,writeCount=0
 const db={from(table){assert.equal(table,'whop_catalogo_public_snapshot');let operation='select',value=null,expected
  const chain={select(){return chain},eq(k,v){if(k==='revision')expected=v;return chain},insert(v){operation='insert';value=v;return chain},update(v){operation='update';value=v;return chain},async maybeSingle(){if(operation==='select'){readCount++;return {data:row,error:null}}
   writeCount++;if(operation==='insert'&&row||operation==='update'&&row?.revision!==expected)return {data:null,error:{code:'conflict'}}
   row=operation==='insert'?value:{...row,...value}
   // Simulate PostgreSQL jsonb reordering keys on readback.
   const data={...row,items:row.items.map(x=>({priceARS:x.priceARS,productId:x.productId,title:x.title,variantId:x.variantId}))};return {data,error:null}
  }};return chain}}
 return {db,counts:()=>({readCount,writeCount}),get:()=>row}
}
test('gate, complete provider read, atomic compare-and-set, independent public read, no provider on public page',async()=>{
 const f=fakeDb();let calls=0,state=inventory
 const server=load('src/lib/whop-public-catalog-server.ts',{'server-only':{},'./supabase/admin':{createAdminClient:()=>f.db},'./whop-inventory-server':{leerInventarioWhop:async()=>{calls++;return state}},'./whop-connection':account,'./whop-inventory-soldout':load('src/lib/whop-inventory-soldout.ts',{'./whop-connection':account}),'./whop-single-checkout-provider':{comprobarDisponibilidadEspejo:async()=>{throw Error('ordinary rows must not make native availability calls')}},'./whop-public-catalog':domain})
 const before=process.env.SOCIAS_WHOP_ESPEJO_HABILITADO
 try{delete process.env.SOCIAS_WHOP_ESPEJO_HABILITADO;assert.equal((await server.publicarEspejoWhop(sel)).status,404);assert.deepEqual(await server.leerEspejoWhopPublico(),domain.EMPTY_MIRROR);assert.equal(calls,0);assert.equal(f.counts().readCount,0)
 process.env.SOCIAS_WHOP_ESPEJO_HABILITADO='true'
 assert.equal((await server.publicarEspejoWhop(sel)).status,200);assert.equal(calls,1)
 assert.equal((await server.leerEspejoWhopPublico()).productos.length,2);assert.equal(calls,1)
 assert.equal((await server.publicarEspejoWhop(sel)).status,409);assert.equal(calls,1);assert.equal(f.counts().writeCount,1)
 state={...inventory,estado:'error',productos:[]};assert.equal((await server.publicarEspejoWhop({...sel,revision:1})).status,422);assert.equal(f.counts().writeCount,1);assert.equal(f.get().revision,1)
 state=inventory;assert.equal((await server.publicarEspejoWhop({...sel,revision:1,ids:['prod_fixture2']})).status,200);assert.equal(f.get().revision,2);assert.equal(f.get().items.length,1)
 }finally{if(before===undefined)delete process.env.SOCIAS_WHOP_ESPEJO_HABILITADO;else process.env.SOCIAS_WHOP_ESPEJO_HABILITADO=before}
})
test('admin-only route, same-origin explicit confirmation; no buyer mutation, SQL grants only service',async()=>{
 let status=403,calls=0
 const route=load('src/app/api/admin/afiliadas/productos/whop/mirror/route.ts',{'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status}),whopJson:(b,s=200)=>Response.json(b,{status:s})},'@/lib/whop-public-catalog-server':{leerEstadoEspejoWhop:async()=>({status:200}),publicarEspejoWhop:async x=>{calls++;return {status:domain.parseMirrorSelection(x)?200:400}}},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}})
 const url='https://example.invalid/api/admin/afiliadas/productos/whop/mirror',post=(o='https://example.invalid',input=sel)=>new Request(url,{method:'POST',headers:{origin:o,'content-type':'application/json'},body:JSON.stringify(input)})
 assert.equal((await route.GET(new Request(url))).status,403);assert.equal((await route.POST(post())).status,403);status=200
 assert.equal((await route.POST(post('https://other.invalid'))).status,403);assert.equal(calls,0)
 assert.equal((await route.POST(post())).status,200);assert.equal(calls,1)
 const sql=read('supabase/whop-public-catalog-snapshot-proposed.sql');assert.match(sql,/enable row level security/);assert.match(sql,/revoke all.*public,anon,authenticated,service_role/);assert.match(sql,/grant select,insert,update.*to service_role/);assert.doesNotMatch(sql,/grant.*to (anon|authenticated|public)|drop table|delete from/i)
})
test('public card renders real price and photo pending without checkout or commission claims',()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':domain,'@/lib/whop-photo':photo}).default
 const {publico}=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items:domain.mirrorSelection(inventory,sel.ids)})
 const html=render(React.createElement(cards,{productos:publico.productos}))
 assert.match(html,/504.000/);assert.match(html,/Foto pendiente/);assert.doesNotMatch(html,/Comprar|href=|plan_fixture|data-whop-affiliate/)
})

test('actual public gallery reference round-trips, old snapshots remain compatible and untrusted URLs are rejected',()=>{
 const url='https://img-v2-prod.whop.com/verified-photo.jpg'
 const next={...inventory,productos:[{...product(1),foto:'informada',fotoUrl:url},product(2)]}
 const items=domain.mirrorSelection(next,sel.ids)
 assert.equal(items[0].fotoUrl,url);assert.equal(items[1].fotoUrl,undefined)
 const {publico}=domain.mirrorSnapshot({key:'mujerblack',revision:2,observed_at:now,items})
 assert.ok(domain.esMirrorPublico(publico));assert.equal(publico.productos[0].foto,'disponible');assert.equal(publico.productos[1].foto,'pendiente')
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':domain,'@/lib/whop-photo':photo}).default
 const html=render(React.createElement(cards,{productos:publico.productos}));assert.match(html,/verified-photo.jpg/);assert.match(html,/referrerPolicy="no-referrer"/);assert.match(html,/Foto pendiente/)
 for(const bad of [null,'https://img-v2-prod.whop.com/img?secret=123','https://example.invalid/image.png']){
  assert.equal(domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items:[{...items[0],fotoUrl:bad}]}),null)
 }
})

test('personal sample rechecks consent after mirror and never exposes private DTO',async()=>{
 const {leerMuestraConEspejo}=load('src/lib/catalogo-personal-espejo.ts',{'./whop-public-catalog':domain})
 const display={alias:'lucas-ventas',productos:[]}
 const mirror=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items:domain.mirrorSelection(inventory,sel.ids)}).publico
 let reads=0,provider=0
 assert.equal(await leerMuestraConEspejo(display.alias,async()=>null,async()=>{provider++;return mirror}),null)
 assert.equal(provider,0)
 assert.equal(await leerMuestraConEspejo(display.alias,async()=>++reads===1?display:null,async()=>mirror),null)
 assert.equal(reads,2)
 assert.deepEqual(await leerMuestraConEspejo(display.alias,async()=>display,async()=>mirror),{catalogo:display,espejo:mirror})
 assert.equal((await leerMuestraConEspejo(display.alias,async()=>display,async()=>({...mirror,productos:[{...mirror.productos[0],variantId:'private'}]}))).espejo.estado,'error')
 assert.equal(photo.whopFotoPublica('https://assets-2-prod.whop.com/example.webp'),'https://assets-2-prod.whop.com/example.webp')
 assert.equal(photo.whopFotoPublica('https://assets-2-prod.whop.com.example.invalid/example.webp'),null)
})

test('general catalog may link exact provider product slug, personal catalog cannot expose unaffiliated route',async()=>{
 const url='https://whop.com/mujerblack/cartera-michael-kors-jet-set-negra'
 const src={...inventory,productos:[{...product(1),productoUrl:url},product(2)]}
 const items=domain.mirrorSelection(src,sel.ids)
 const mirror=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items}).publico
 assert.equal(mirror.productos[0].productoUrl,url);assert.ok(domain.esMirrorPublico(mirror))
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':domain,'@/lib/whop-photo':photo}).default
 const general=render(React.createElement(cards,{productos:mirror.productos,comprasGenerales:true,checkoutProductIds:[mirror.productos[0].id]}));assert.match(general,/>Comprar en Whop<\/button>/);assert.doesNotMatch(general,/href="https:\/\/whop/)
 assert.doesNotMatch(render(React.createElement(cards,{productos:mirror.productos})),/href=|<button\b|>Comprar(?: en Whop)?<|aria-label="Comprar/)
 const {leerMuestraConEspejo}=load('src/lib/catalogo-personal-espejo.ts',{'./whop-public-catalog':domain})
 const display={alias:'lucas-ventas',productos:[]}
 assert.doesNotMatch(JSON.stringify(await leerMuestraConEspejo(display.alias,async()=>display,async()=>mirror)),/productoUrl|https:\/\/whop\.com/)
 for(const bad of [url+'?a=lucas',url+'/checkout/plan_fixture','https://whop.com.evil.invalid/mujerblack/foo','https://whop.com/otro/foo']){
  assert.equal(domain.mirrorSelection({...src,productos:[{...product(1),productoUrl:bad},product(2)]},sel.ids),null)
 }
})

test('periodic reconciliation keeps approved IDs independent of availability, no new automatic product or partial refresh',()=>{
 const sync=load('src/lib/whop-catalog-reconcile.ts',{'./whop-connection':account,'./whop-public-catalog':domain})
 const base=sync.reconciliarCatalogoWhop(sel.ids,inventory);assert.deepEqual(base.selectedIds,sel.ids);assert.equal(base.items.length,2)
 const missing=sync.reconciliarCatalogoWhop(sel.ids,{...inventory,productos:[product(2),product(4)]})
 assert.deepEqual(missing.selectedIds,sel.ids);assert.deepEqual(missing.missingIds,['prod_fixture1']);assert.equal(missing.items[0].productId,'prod_fixture2')
 const none=sync.reconciliarCatalogoWhop(sel.ids,{...inventory,productos:[]});assert.equal(none.items.length,0);assert.deepEqual(none.missingIds,sel.ids)
 assert.equal(sync.reconciliarCatalogoWhop(sel.ids,{...inventory,estado:'error'}),null)
 assert.equal(sync.reconciliarCatalogoWhop(sel.ids,{...inventory,cuenta:'biz_other'}),null)
 assert.equal(sync.reconciliarCatalogoWhop(['prod_fixture1','prod_fixture1'],inventory),null)
})

test('Bebe source photo only for exact selected product variant, including with native gallery',()=>{
 const photoPath='/catalogo/mujerblack/400289522215-bebe-black-refinada.webp',productId='prod_eeuUeoVOKAiEu',variantId='plan_j2uxnLCwK8EVd'
 const item={productId,variantId,title:'Crossbody Bebe Black',priceARS:'100000',productoUrl:'https://whop.com/mujerblack/crossbody-bebe-black'}
 const project=(...items)=>domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items})
 const publicItem=project(item).publico.productos[0]
 assert.equal(publicItem.fotoUrl,photoPath);assert.equal(publicItem.foto,'disponible');assert.ok(domain.esMirrorPublico(project(item).publico))
 assert.equal(publicItem.productoUrl,item.productoUrl)
 for(const mismatched of [{...item,variantId:'plan_other'},{...item,productId:'prod_other'}])assert.equal(project(mismatched).publico.productos[0].foto,'pendiente')
 const provider='https://img-v2-prod.whop.com/verified-photo.jpg';assert.equal(project({...item,fotoUrl:provider}).publico.productos[0].fotoUrl,photoPath)
 assert.equal(project({...item,fotoUrl:photoPath}),null);assert.equal(domain.fotoCatalogoPublica(photoPath,'prod_other'),null)
 assert.equal(domain.fotoCatalogoPublica(photoPath+'?x=1',productId),null)
 const stale=domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:'2020-01-01T00:00:00Z',items:[item]});assert.deepEqual(stale.publico.productos,[])
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':domain,'@/lib/whop-photo':photo}).default
 const html=render(React.createElement(cards,{productos:[publicItem],comprasGenerales:true,checkoutProductIds:[publicItem.id]}));assert.ok(html.includes('src="'+photoPath+'"'));assert.match(html,/>Comprar en Whop<\/button>/);assert.doesNotMatch(html,/href="https:\/\/whop/)
 const asset=fs.readFileSync(path.join(__dirname,'../public',photoPath));assert.ok(asset.length<=250000);assert.equal(asset.toString('ascii',8,12),'WEBP');assert.equal(require('node:crypto').createHash('sha1').update(`blob ${asset.length}\0`).update(asset).digest('hex'),'3e9592acda0f73cd5aa521ebce5f8c62b95932b6')
})

test('all approved photos are exact public selected provider pairs, no cross-product inheritance',()=>{
 const rows=[{"product":"prod_aBT6k6SN3eUv0","variant":"plan_p3IVuCCRLfNxb","path":"/catalogo/mujerblack/192877938255-mk-jet-set-marron-refinada.webp","sha":"0d4da753d8e0519a5291bab1df66c9f858ab54f7"},{"product":"prod_4wJZ6zC8BE7Kb","variant":"plan_HJDEnjyiCyJSy","path":"/catalogo/mujerblack/400282769341-guess-rodney-refinada.webp","sha":"bc6fdedf8790f6dec5933be60645cfffc5bddcb5"},{"product":"prod_JqRcf4sErA8At","variant":"plan_ci0roLJszWBNb","path":"/catalogo/mujerblack/400278935755-tommy-jackie-bw-refinada.webp","sha":"be070b46a09b2b1b032418d5194cf05354b4bac1"},{"product":"prod_C0kIn8PxBwH0V","variant":"plan_pY5yNeaZ54HoC","path":"/catalogo/mujerblack/400280314024-tommy-brielle-black-noir-refinada.webp","sha":"3eb23dff3369f53791366fcc44ea9bf7932fa83f"}]
 const project=items=>domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items})
 const items=rows.map(x=>({productId:x.product,variantId:x.variant,title:'Fixture photo',priceARS:'1000',productoUrl:'https://whop.com/mujerblack/fixture'}))
 const snapshot=project(items);assert.ok(domain.esMirrorPublico(snapshot.publico))
 rows.forEach((r,i)=>{
  assert.equal(snapshot.publico.productos[i].fotoUrl,r.path)
  assert.equal(project([{...items[i],variantId:'plan_other'}]).publico.productos[0].foto,'pendiente')
  assert.equal(project([{...items[i],productId:'prod_other'}]).publico.productos[0].foto,'pendiente')
  assert.equal(domain.fotoCatalogoPublica(r.path,rows[(i+1)%rows.length].product),null)
  assert.equal(project([{...items[i],fotoUrl:'https://img-v2-prod.whop.com/native.jpg'}]).publico.productos[0].fotoUrl,r.path)
  assert.equal(project([{...items[i],fotoUrl:r.path}]),null)
  const asset=fs.readFileSync(path.join(__dirname,'../public',r.path));assert.ok(asset.length<=250000);assert.equal(asset.toString('ascii',8,12),'WEBP');assert.equal(require('node:crypto').createHash('sha1').update(`blob ${asset.length}\0`).update(asset).digest('hex'),r.sha)
 })
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const cards=load('src/components/reto-catalogo/WhopMirrorCards.tsx',{'@/lib/whop-public-catalog':domain,'@/lib/whop-photo':photo}).default
 const html=render(React.createElement(cards,{productos:snapshot.publico.productos,comprasGenerales:true}));rows.forEach(r=>assert.ok(html.includes('src="'+r.path+'"')))
})

test('internal and non-Reto Whop records cannot enter the public retail mirror',()=>{
 for(const id of ['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg']){
  const row={...product(1),productoId:id};assert.equal(domain.mirrorSelection({...inventory,productos:[row]},[id]),null)
 }
 const row={...product(1),titulo:'PRUEBA INTERNA NUEVA'};assert.equal(domain.mirrorSelection({...inventory,productos:[row]},[row.productoId]),null)
})
