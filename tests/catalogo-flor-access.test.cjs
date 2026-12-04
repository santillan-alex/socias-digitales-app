/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>n==='server-only'?{}:Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const uid='synthetic-admin'
function guard(opts={}){
 const calls=[]
 const user={id:uid,email_confirmed_at:'confirmed',is_anonymous:false,...opts.user}
 const db={from(table){calls.push(table);assert.equal(table,'perfiles');return {select(fields){assert.equal(fields,'id,rol,estado');return this},eq(k,v){assert.deepEqual([k,v],['id',uid]);return this},async maybeSingle(){return {data:{id:uid,rol:'admin',estado:'activa',...opts.profile},error:opts.profileError?{}:null}}}}}
 return {calls,auth:load('src/lib/catalogo-flor-auth.ts',{'@/lib/admin-auth':{autorizarAdmin:async()=>{if(opts.throw)throw Error();return opts.denied?{error:{status:403}}:{user,supabase:db}}}}).autorizarCatalogoFlor}
}
const denied=[{denied:true},{user:{is_anonymous:true}},{user:{email_confirmed_at:null}},{profile:{estado:'pausada'}},{profile:{rol:'alumna'}},{profile:{id:'other'}},{profileError:true},{throw:true}]
test('root catalogue guard allows only current verified active administrator, no generic member or anonymous session',async()=>{
 for(const opts of denied)assert.equal(await guard(opts).auth(),false)
 const f=guard();assert.equal(await f.auth(),true);assert.deepEqual(f.calls,['perfiles'])
})
test('general SSR serves the same public projection without requiring a visitor, student or admin session',async()=>{
 for(const identity of ['visitor','student','active-admin']){
  const calls=[]
  const dto={catalogo:{estado:'lista',productos:[]},espejo:{estado:'lista',productos:[],consultadoEn:null}}
  const page=load('src/app/catalogo-flor/page.tsx',{'@/lib/catalogo-general-publico-server':{leerCatalogoGeneralPublico:async()=>{calls.push(identity);return dto}},'../catalogo/RetoCatalogoPublico':{default:()=>null},'@/lib/whop-single-checkout-server':{checkoutGeneralPublicProducts:async ids=>{assert.deepEqual(ids,[]);return []}}})
  assert.equal(page.dynamic,'force-dynamic');assert.equal(page.metadata.robots.index,false)
  const r=await page.default();assert.ok(React.isValidElement(r));assert.deepEqual(calls,[identity]);assert.deepEqual(r.props,{inicial:dto.catalogo,espejoInicial:dto.espejo,checkoutIdsInicial:[]})
 }
 assert.doesNotMatch(read('src/app/catalogo-flor/page.tsx'),/autorizar|catalogo-flor-auth|auth\.getUser/)
})
test('both Flor-only raw feed endpoints reject non-admin before data reads; internal authenticated refresh still works',async()=>{
 for(const allowed of [false,true]){
  const reads=[],auth={autorizarCatalogoFlor:async()=>allowed},response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
  const whop=load('src/app/api/whop-catalogo/route.ts',{'@/lib/catalogo-flor-auth':auth,'@/lib/whop-public-catalog-server':{leerEspejoWhopPublico:async()=>{reads.push('whop');return {estado:'lista',productos:[{id:'prod_internal'}]}}},'@/lib/whop-connection-server':{whopJson:response}})
  const reto=load('src/app/api/reto-catalogo/route.ts',{'@/lib/catalogo-flor-auth':auth,'@/lib/reto-catalogo-server':{ejecutarRetoCatalogoPublico:async(_r,f)=>f(),leerCatalogoRetoPublico:async()=>{reads.push('manual');return {estado:'lista',productos:[{id:'internal'}]}},responderRetoCatalogo:response}})
  for(const [route,url] of [[whop,'/api/whop-catalogo'],[reto,'/api/reto-catalogo']]){
   const r=await route.GET(new Request('https://app.sociasdigitales.com'+url));assert.equal(r.status,allowed?200:404);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(JSON.stringify(await r.json()).includes('internal'),allowed)
  }
  assert.deepEqual(reads,allowed?['whop','manual']:[])
 }
})
test('personal alias public page, published images and checkout routes are separate; student entries no longer share the common catalogue',()=>{
 for(const p of ['src/app/catalogo/[alias]/page.tsx','src/app/api/reto-catalogo/[id]/foto/route.ts','src/app/api/catalogo/[alias]/checkout/route.ts'])assert.doesNotMatch(read(p),/autorizarCatalogoFlor|catalogo-flor-auth/,p)
 for(const p of ['src/app/inicio/page.tsx','src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx','src/app/reto-diciembre/LegacyRetoClassroom.tsx'])assert.doesNotMatch(read(p),/href="\/catalogo(?:-flor)?"|CompartirCatalogoReto|Ver catálogo común/,p)
 const admin=read('src/app/admin/reto-catalogo/RetoCatalogoAdmin.tsx');assert.match(admin,/Vista interna del catálogo/);assert.doesNotMatch(admin,/CompartirCatalogoReto|Link para clientas/)
 const owner=read('src/app/afiliadas/catalogo-personal/SingleCodeOwner.tsx');assert.match(owner,/<a href=\{path\} target="_blank" rel="noopener noreferrer"/);assert.match(owner,/active&&reviewed&&path&&[\s\S]*?href="https:\/\/www\.andreani\.com\/\?tab=cotizar-envio" target="_blank" rel="noopener noreferrer"/)
})

test('the former root redirects to the same general public route without reading products',()=>{
 const destinations=[]
 const oldPage=load('src/app/catalogo/page.tsx',{'next/navigation':{redirect:(path)=>{destinations.push(path);throw Error('redirect')}}})
 assert.throws(()=>oldPage.default(),/redirect/)
 assert.deepEqual(destinations,['/catalogo-flor'])
 assert.equal(oldPage.metadata.robots.index,false)
 assert.doesNotMatch(read('src/app/catalogo/page.tsx'),/leerCatalogo|leerEspejo|auth\.getUser/)
 assert.doesNotMatch(read('src/app/catalogo/[alias]/page.tsx'),/catalogo-flor/)
})
test('existing verified administration shortcut remains; no forced redirection from a personal catalogue',()=>{
 const panel=read('src/app/admin/catalogos-personales/page.tsx'),catalogue=read('src/app/admin/reto-catalogo/RetoCatalogoAdmin.tsx')
 assert.doesNotMatch(panel,/['"]\/catalogo(?:-flor)?['"]|Ver catálogo interno/)
 assert.doesNotMatch(catalogue,/href="\/catalogo(?:-flor)?"|Ver catálogo interno/)
 assert.match(panel,/href&&cta&&<Link/)
 assert.match(panel,/Alias personales|Muestra personal/)
 const dashboard=read('src/app/admin/AdminDashboard.tsx'), adminPage=read('src/app/admin/page.tsx')
 assert.match(adminPage,/catalogoInternoHabilitado = Boolean\(!errorAuth && !user\.is_anonymous && user\.email_confirmed_at && perfil\.id === user\.id && perfil\.estado === 'activa'\)/)
 assert.match(adminPage,/catalogoInternoHabilitado=\{catalogoInternoHabilitado\}/)
 assert.match(dashboard,/catalogoInternoHabilitado && <a href="\/catalogo-flor" target="_blank" rel="noopener noreferrer"/)

})

test('the independent public reader projects only the authorized published fields and never a private plan or affiliate code',async()=>{
 const reto=load('src/lib/reto-catalogo.ts')
 const mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':load('src/lib/whop-connection.ts'),'./whop-photo':load('src/lib/whop-photo.ts')})
 const manual={estado:'lista',productos:[{id:'a0000000-0000-4000-8000-000000000001',nombre:'Cartera',descripcion:'Descripción de producto',marca:'Marca',opciones:'Única',categoria:'carteras',foto:true}]}
 const espejo={estado:'lista',consultadoEn:new Date().toISOString(),productos:[{id:'prod_fixture',nombre:'Cartera Whop',precioARS:'1000.00',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/cartera-whop'}]}
 assert.ok(reto.esCatalogoPublicoReto(manual));assert.ok(mirror.esMirrorPublico(espejo))
 function read(manualInput=manual,mirrorInput=espejo){return load('src/lib/catalogo-general-publico-server.ts',{'@/lib/reto-catalogo-server':{leerCatalogoRetoPublico:async()=>manualInput},'@/lib/whop-public-catalog-server':{leerEspejoWhopPublico:async()=>mirrorInput},'@/lib/reto-catalogo':reto,'@/lib/whop-public-catalog':mirror}).leerCatalogoGeneralPublico()}
 const projection=await read({...manual,owner_id:'never-leak-owner'})
 assert.deepEqual(projection,{catalogo:manual,espejo})
 const publicInvalid=await read({...manual,productos:[{...manual.productos[0],foto_ref:'never-leak'}]}, {...espejo,productos:[{...espejo.productos[0],variantId:'plan_private'}]})
 assert.equal(publicInvalid.catalogo.estado,'error');assert.equal(publicInvalid.espejo.estado,'error')
 assert.doesNotMatch(JSON.stringify(publicInvalid),/never-leak|plan_private/)
 const withCode=await read(manual,{...espejo,productos:[{...espejo.productos[0],productoUrl:'https://whop.com/mujerblack/cartera-whop?a=owner'}]})
 assert.equal(withCode.catalogo.estado,'lista');assert.equal(withCode.espejo.estado,'error')
})

test('public refresh is read-only, rejects unrecognized queries, preserves partial errors and leaves legacy private feeds intact',async()=>{
 let reads=0;let current={catalogo:{estado:'lista',productos:[]},espejo:{estado:'lista',productos:[],consultadoEn:null}}
 const route=load('src/app/api/catalogo/publico/route.ts',{'@/lib/catalogo-general-publico-server':{leerCatalogoGeneralPublico:async()=>{reads++;return current}},'@/lib/whop-single-checkout-server':{checkoutGeneralPublicProducts:async ids=>{assert.deepEqual(ids,[]);return []}}})
 for(const visitor of ['', 'student-session', 'admin-session']){
  const r=await route.GET(new Request('https://app.sociasdigitales.com/api/catalogo/publico',{headers:visitor?{cookie:'session='+visitor}:{}}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(await r.json(),{...current,checkoutIds:[]})
 }
 assert.equal((await route.GET(new Request('https://app.sociasdigitales.com/api/catalogo/publico?alias=otro'))).status,400)
 assert.equal(reads,3);assert.equal(route.POST,undefined)
 current={...current,espejo:{estado:'error',productos:[],consultadoEn:null}};assert.equal((await route.GET(new Request('https://app.sociasdigitales.com/api/catalogo/publico'))).status,200)
 current={...current,catalogo:{estado:'error',mensaje:'Ups'}};assert.equal((await route.GET(new Request('https://app.sociasdigitales.com/api/catalogo/publico'))).status,503)
 const client=read('src/app/catalogo/RetoCatalogoPublico.tsx');assert.match(client,/fetch\('\/api\/catalogo\/publico'/);assert.doesNotMatch(client,/fetch\('\/api\/(reto-catalogo|whop-catalogo)'/);assert.match(client,/<WhopMirrorCards[^>]*comprasGenerales/)
 assert.doesNotMatch(client,/checkoutAlias|affiliateCode|referenciaAfiliada/)
})
