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
test('Flor-only SSR denies guests/students before reading either catalogue; active admin retains internal preview',async()=>{
 for(const allowed of [false,true]){
  const calls=[]
  const page=load('src/app/catalogo-flor/page.tsx',{'next/navigation':{notFound:()=>{throw Error('notFound')}},'@/lib/catalogo-flor-auth':{autorizarCatalogoFlor:async()=>allowed},'@/lib/reto-catalogo-server':{leerCatalogoRetoPublico:async()=>{calls.push('manual');return {estado:'lista',productos:[]}}},'@/lib/whop-public-catalog-server':{leerEspejoWhopPublico:async()=>{calls.push('whop');return {estado:'lista',productos:[]}}},'../catalogo/RetoCatalogoPublico':{default:()=>null}})
  assert.equal(page.dynamic,'force-dynamic');assert.equal(page.metadata.robots.index,false)
  if(!allowed){await assert.rejects(()=>page.default(),/notFound/);assert.deepEqual(calls,[])}
  else{const r=await page.default();assert.ok(React.isValidElement(r));assert.deepEqual(calls.sort(),['manual','whop']);assert.equal(r.props.urlCompartir,undefined)}
 }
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

test('the former root returns notFound without disclosing the new private route or reading products',()=>{
 const oldPage=load('src/app/catalogo/page.tsx',{'next/navigation':{notFound:()=>{throw Error('notFound')}}})
 assert.throws(()=>oldPage.default(),/notFound/)
 assert.equal(oldPage.metadata.robots.index,false)
 assert.doesNotMatch(read('src/app/catalogo/page.tsx'),/catalogo-flor|redirect|leerCatalogo|leerEspejo/)
 assert.doesNotMatch(read('src/app/catalogo/[alias]/page.tsx'),/catalogo-flor/)
})
test('the internal Flor catalogue is visible only as a verified administration shortcut, not on student or public surfaces',()=>{
 const panel=read('src/app/admin/catalogos-personales/page.tsx'),catalogue=read('src/app/admin/reto-catalogo/RetoCatalogoAdmin.tsx')
 assert.doesNotMatch(panel,/['"]\/catalogo(?:-flor)?['"]|Ver catálogo interno/)
 assert.doesNotMatch(catalogue,/href="\/catalogo(?:-flor)?"|Ver catálogo interno/)
 assert.match(panel,/href&&cta&&<Link/)
 assert.match(panel,/Alias personales|Muestra personal/)
 const dashboard=read('src/app/admin/AdminDashboard.tsx'), adminPage=read('src/app/admin/page.tsx')
 assert.match(adminPage,/catalogoInternoHabilitado = Boolean\(!user\.is_anonymous && user\.email_confirmed_at && perfil\.id === user\.id && perfil\.estado === 'activa'\)/)
 assert.match(adminPage,/catalogoInternoHabilitado=\{catalogoInternoHabilitado\}/)
 assert.match(dashboard,/catalogoInternoHabilitado && <a href="\/catalogo-flor" target="_blank" rel="noopener noreferrer"/)

})
