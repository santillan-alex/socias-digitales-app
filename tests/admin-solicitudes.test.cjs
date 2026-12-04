/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), React = require('react'), { renderToStaticMarkup } = require('react-dom/server')
const read = p => fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={}) {
  const m={exports:{}}
  new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>deps[name]??require(name),m,m.exports)
  return m.exports
}
const reglas=load('src/lib/admin-solicitudes.ts')
const cuentas=load('src/lib/test-accounts.ts')
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const fecha='2026-12-01T13:00:00.000Z'
const rows={
 solicitudes_socias_farmasi:[{usuaria_id:id(1),solicitada_at:fecha,perfil:{nombre:'Farmasi prueba'}}],
 reto_diciembre_membresias:[{usuaria_id:id(1),solicitada_at:fecha,perfil:[{nombre:'Reto prueba',estado:'activa',rol:'alumna'}]}],
 perfiles:[{id:id(2),created_at:fecha,nombre:'Desafío prueba'}]
}
function reader(opts={}){
 const calls=[]
 const db={from(table){
  const call={table,filters:[]},q={select(fields,options){Object.assign(call,{fields,options});return q},eq(k,v){call.filters.push(['eq',k,v]);return q},neq(k,v){call.filters.push(['neq',k,v]);return q},not(k,op,v){call.filters.push(['not',k,op,v]);return q},order(k){call.filters.push(['order',k]);return q},in(k,v){call.filters.push(['in',k,v]);return q},range(from,to){call.range=[from,to];return q},then(resolve){calls.push(call);const source=(opts.rows?.[table]??rows[table]??[]).filter(row=>call.filters.every(([method,field,op,values])=>method!=='not'||op!=='in'||!values.slice(1,-1).split(',').includes(row[field])));return resolve({error:opts.error===table?{}:null,count:opts.badCount===table?null:source.length,data:call.options.head?null:source.slice(...(call.range?[call.range[0],call.range[1]+1]:[0]))})}}
  return q
 }}
 const api=load('src/lib/admin-solicitudes-server.ts',{'server-only':{},'./admin-auth':{},'./supabase/admin':{createAdminClient:()=>({auth:{admin:{getUserById:async uid=>{calls.push({auth:uid});return {data:{user:opts.identityError?null:{id:uid,email:'synthetic@example.invalid',email_confirmed_at:opts.unconfirmed?null:fecha}},error:opts.identityError??null}}}}})},'./reto-diciembre-server':{retoDiciembreHabilitado:()=>opts.enabled!==false},'./reto-experience':{inscripcionGratuitaRetoGeneral:()=>opts.free===true},'./test-accounts':cuentas,'./admin-solicitudes':reglas})
 const auth={supabase:db,user:opts.anonymous?{is_anonymous:true}:{id:id(100)}};return {calls,read:(...params)=>api.leerSolicitudesUnificadas(auth,...params),prep:g=>api.leerPreparacionSolicitudes(auth,g)}
}
test('real pending selectors preserve cohort scope, bounded and independent; duplicate account counts as two requests',async()=>{
 const r=reader(),result=await r.read()
 assert.equal(reglas.totalSolicitudes(result),3)
 assert.equal(result.farmasi.filas[0].id,result['reto-diciembre'].filas[0].id)
 assert.deepEqual(r.calls.map(x=>x.range),[[0,19],[0,19],[0,19]])
 assert.deepEqual(r.calls.find(x=>x.table==='reto_diciembre_membresias').filters.slice(0,2),[['eq','estado','pendiente'],['not','usuaria_id','in',cuentas.FILTRO_CUENTAS_PRUEBA]])
 assert.deepEqual(r.calls.find(x=>x.table==='perfiles').filters.slice(0,5),[['not','id','in',cuentas.FILTRO_CUENTAS_PRUEBA],['neq','rol','admin'],['eq','tipo_usuario','desafio'],['eq','desafio_socias_estado','pendiente'],['eq','desafio_socias_habilitada',false]])
 assert.ok(r.calls.every(x=>x.options.count==='exact')); assert.ok(r.calls.every(x=>!x.fields.includes('email')))
})
test('all explicit QA accounts are excluded from Reto, Farmasi and Desafío exact head counts',async()=>{
 const qa=cuentas.CUENTAS_PRUEBA_IDS.map(usuaria_id=>({usuaria_id,solicitada_at:fecha,perfil:{nombre:'QA'}}))
 const fixtures=[...qa,...rows.reto_diciembre_membresias]
 const r=reader({rows:{reto_diciembre_membresias:fixtures,solicitudes_socias_farmasi:[...qa,...rows.solicitudes_socias_farmasi],perfiles:[...cuentas.CUENTAS_PRUEBA_IDS.map(id=>({id,created_at:fecha,nombre:'QA'})),...rows.perfiles]}}),g=await r.read('reto-diciembre')
 assert.equal(g['reto-diciembre'].total,1);assert.deepEqual(g['reto-diciembre'].filas.map(row=>row.id),[id(1)])
 const heads=await r.read('todas',1,true);assert.equal(heads['reto-diciembre'].total,1);assert.equal(heads.farmasi.total,1);assert.equal(heads.desafio.total,1);assert.equal(reglas.totalSolicitudes(heads),3)
 assert.ok(r.calls.filter(c=>c.table==='reto_diciembre_membresias').every(c=>c.filters.some(f=>f[0]==='not'&&f[1]==='usuaria_id'&&f[3]===cuentas.FILTRO_CUENTAS_PRUEBA)))
})
test('failed or unchecked count is unknown; Reto disabled is omitted from total and never queried',async()=>{
 const r=reader({enabled:false,error:'perfiles'}),result=await r.read()
 assert.equal(result['reto-diciembre'].estado,'deshabilitado')
 assert.equal(reglas.totalSolicitudes(result),null)
 assert.equal(result.farmasi.total,1)
 assert.ok(!r.calls.some(x=>x.table==='reto_diciembre_membresias'))
 const disabled=await reader({enabled:false}).read();assert.equal(reglas.totalSolicitudes(disabled),2)
 const anonymous=reader({anonymous:true});assert.equal(reglas.totalSolicitudes(await anonymous.read()),null);assert.equal(anonymous.calls.length,0)
 const failed=await reader({badCount:'solicitudes_socias_farmasi'}).read();assert.equal(failed.farmasi.estado,'error')
})
test('one filter reads only bounded results for selected type; others use exact head count',async()=>{
 const farmasi=Array.from({length:43},(_,i)=>({usuaria_id:id(i+1),solicitada_at:fecha,perfil:{nombre:'Alumna '+i}}))
 const r=reader({rows:{solicitudes_socias_farmasi:farmasi}}),g=await r.read('farmasi',2)
 assert.equal(g.farmasi.total,43); assert.equal(g.farmasi.filas.length,20);assert.equal(g.farmasi.filas[0].id,id(21))
 assert.equal(g.desafio.filas.length,0);assert.equal(g.desafio.total,1)
 assert.deepEqual(r.calls[0].range,[20,39]);assert.ok(r.calls.slice(1).every(x=>x.options.head))
 assert.equal(reglas.filtroSolicitud(['farmasi']),'todas');assert.equal(reglas.paginaSolicitud('10000'),1);assert.equal(reglas.urlSolicitudes('reto-diciembre',2),'/admin/solicitudes?tipo=reto-diciembre&pagina=2')
 const head=reader();await head.read('todas',1,true);assert.ok(head.calls.every(x=>x.options.head))
})
test('route authorizes before reads, excludes anonymous, and is private dynamic',async()=>{
 const denied=[{error:{status:401}},{error:{status:403}},{user:{is_anonymous:true}}]
 for(const auth of denied){
  let reads=0
  const page=load('src/app/admin/solicitudes/page.tsx',{'next/navigation':{redirect:href=>{throw {href}}},'@/lib/admin-auth':{autorizarAdmin:async()=>auth},'@/lib/admin-solicitudes':reglas,'@/lib/admin-solicitudes-server':{leerSolicitudesUnificadas:async()=>{reads++}},'./BandejaSolicitudes':{default:()=>null}})
  await assert.rejects(page.default({searchParams:Promise.resolve({})}),e=>typeof e.href==='string');assert.equal(reads,0);assert.equal(page.dynamic,'force-dynamic');assert.equal(page.metadata.robots.index,false)
 }
})
function render(grupos,filtro='todas',pagina=1){
 const View=load('src/app/admin/solicitudes/BandejaSolicitudes.tsx',{'next/link':{default:({children,...p})=>React.createElement('a',p,children)},'@/lib/admin-solicitudes':reglas,'./AprobarSolicitud':{default:({fila})=>React.createElement('span',{'data-reto-approve':fila.id},reglas.listaParaAprobar('reto-diciembre',fila.preparacion)?'Lista para aprobar':'Pendiente de preparar')}}).default
 return renderToStaticMarkup(React.createElement(View,{grupos,filtro,pagina}))
}
test('SSR single queue displays all types, private existing action links, distinct pending/empty/unknown, responsive wrap',async()=>{
 const g=await reader().read(),html=render(g)
 assert.match(html,/Solicitudes de acceso/);assert.match(html,/Farmasi prueba/);assert.match(html,/Reto prueba/);assert.match(html,/Desafío prueba/)
 for(const href of ['/admin/invitar#solicitudes-farmasi','/admin/reto-diciembre','/admin/desafio'])assert.ok(html.includes(`href="${href}"`))
 assert.match(html,/flex-wrap/);assert.match(html,/min-w-0/);assert.match(html,/min-h-11/)
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1)
 const filtered=render(await reader().read('farmasi'),'farmasi');assert.match(filtered,/Farmasi prueba/);assert.doesNotMatch(filtered,/Reto prueba/)
 const bad=render(await reader({enabled:false,error:'perfiles',rows:{solicitudes_socias_farmasi:[]}}).read());assert.match(bad,/No hay solicitudes pendientes/);assert.match(bad,/No pudimos verificar/);assert.match(bad,/Este módulo no está habilitado/)
 const source=read('src/lib/admin-solicitudes-server.ts');assert.doesNotMatch(source,/\.insert\(|\.update\(|\.rpc\(|listUsers/);assert.doesNotMatch(read('src/app/admin/solicitudes/BandejaSolicitudes.tsx'),/fetch\(|method:|<button/)
})
test('general free edition excludes enrollment from pending approvals; both other program queues remain exact',async()=>{
 const r=reader({free:true}),g=await r.read(),h=render(g)
 assert.deepEqual(g['reto-diciembre'],{estado:'inscripcion_libre',total:0,filas:[]});assert.equal(reglas.totalSolicitudes(g),g.farmasi.total+g.desafio.total)
 assert.doesNotMatch(h,/Reto prueba|Aprobar Reto Diciembre|Aprobá las inscripciones del Reto Diciembre|tipo=reto-diciembre/);assert.match(h,/Ver inscriptas al Reto Diciembre/);assert.match(h,/href="\/admin\/reto-diciembre#inscripciones"/)
 assert.match(h,/Farmasi prueba/);assert.match(h,/Desafío prueba/)
})
test('dashboard and invitations contain discoverable unified entry and exact counts instead of historical roster inference',()=>{
 assert.match(read('src/app/admin/page.tsx'),/leerSolicitudesUnificadas\(\{ supabase, user \}, 'todas', 1, true\)/)
 assert.match(read('src/app/admin/AdminDashboard.tsx'),/href: '\/admin\/solicitudes'/)
 assert.match(read('src/app/admin/invitar/InvitarCliente.tsx'),/href="\/admin\/solicitudes"/)
 assert.match(read('src/lib/admin-sections.ts'),/href: '\/admin\/solicitudes'/)
})

test('Reto readiness uses only pending selected identity IDs, verifies survey and active state, never exposes email',async()=>{
 const surveys=[{usuaria_id:id(1),completado_at:fecha}]
 const r=reader({rows:{bienvenida_perfiles:surveys}}),g=await r.prep(await r.read())
 assert.deepEqual(g['reto-diciembre'].filas[0].preparacion,{cuentaActiva:true,correoConfirmado:true,encuestaCompleta:true,flujoWhop:false})
 assert.equal(reglas.listaParaAprobar('reto-diciembre',g['reto-diciembre'].filas[0].preparacion),true)
 assert.equal(reglas.listaParaAprobar('farmasi',g['reto-diciembre'].filas[0].preparacion),false)
 assert.deepEqual(r.calls.filter(x=>x.auth),[{auth:id(1)}]);assert.ok(!JSON.stringify(g).includes('synthetic@example.invalid'))
 const pending=reader({unconfirmed:true,rows:{bienvenida_perfiles:surveys}}),p=await pending.prep(await pending.read())
 assert.equal(reglas.listaParaAprobar('reto-diciembre',p['reto-diciembre'].filas[0].preparacion),false)
 const unknown=reader({identityError:true,error:'bienvenida_perfiles'}),u=await unknown.prep(await unknown.read())
 assert.equal(u['reto-diciembre'].filas[0].preparacion.correoConfirmado,null);assert.equal(u['reto-diciembre'].filas[0].preparacion.encuestaCompleta,null)
 assert.match(render(g),/Lista para aprobar/)
})
test('Reto only action is explicit confirmation, fixed existing endpoint, duplicate guard & no blind retry',()=>{
 const source=read('src/app/admin/solicitudes/AprobarSolicitud.tsx')
 assert.match(source,/window.confirm\(/);assert.match(source,/lock.current/);assert.match(source,/listaParaAprobar/);assert.match(source,/disabled=\{ocupado\|\|!lista\}/)
 assert.match(source,/fetch\('\/api\/admin\/reto-diciembre'/);assert.match(source,/JSON.stringify\(\{action:'aprobar',id:fila.id\}\)/);assert.match(source,/data.estado!=='aprobada'/)
 assert.match(source,/Recargar y comprobar/);assert.doesNotMatch(source,/\/api\/admin\/farmaci|\/api\/admin\/desafio|revocar/)
})
