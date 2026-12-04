/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const root=path.join(__dirname,'..'),source=p=>fs.readFileSync(path.join(root,p),'utf8')
const load=(p,dep={},globals={})=>{const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(source(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>dep[n]??require(n),m,m.exports,...Object.values(globals));return m.exports}
const mod=load('src/lib/reto-mensaje-diario.ts'),now=new Date('2026-12-04T14:00:00Z'),fecha='2026-12-04'
test('31 mensajes únicos, saludo toma nombre y horario argentino, y cambio a medianoche Argentina',()=>{
 const messages=new Set()
 let previous=null
 for(let n=1;n<=31;n++){const d=new Date(`2026-12-${String(n).padStart(2,'0')}T14:00:00Z`),m=mod.construirMensajeDiarioReto('Ana Pérez',d)
  assert.equal(m.saludo,'Buenos días, Ana.');assert.ok(m.mensaje);assert.ok(m.mensaje.length<=60);assert.ok(mod.accionMensajeReto(m.accion));assert.notEqual(m.mensaje,previous);previous=m.mensaje;messages.add(m.mensaje)
 }
 assert.equal(messages.size,31)
 const antes=mod.construirMensajeDiarioReto('Ana',new Date('2026-12-04T02:59:59Z')),despues=mod.construirMensajeDiarioReto('Ana',new Date('2026-12-04T03:00:00Z'));assert.equal(antes.fecha,'2026-12-03');assert.equal(despues.fecha,fecha);assert.notEqual(antes.mensaje,despues.mensaje)
 assert.match(mod.construirMensajeDiarioReto('Ana',new Date('2026-12-04T18:00:00Z')).saludo,/Buenas tardes/);assert.match(mod.construirMensajeDiarioReto('Ana',new Date('2026-12-04T23:00:00Z')).saludo,/Buenas noches/)
 assert.equal(mod.construirMensajeDiarioReto('Ana',new Date('2027-01-01T18:00:00Z')).accion,null)
 assert.equal(mod.nombreMensajeReto('A\u0000B'),'Socia')
})
test('programación exacta activa, sin exponer datos de terceros ni aceptar campos extra',()=>{
 const row={fecha,apertura:'¡Vamos juntas!',mensaje:'Elegí una acción para hoy.',accion:'agenda',activo:true,revision:3}
 assert.equal(mod.construirMensajeDiarioReto('Ana',now,row).mensaje,row.mensaje);assert.match(mod.construirMensajeDiarioReto('Ana',now,row).saludo,/Ana. ¡Vamos juntas!/)
 for(const bad of [{...row,activo:false},{...row,fecha:'2026-12-05'}])assert.equal(mod.construirMensajeDiarioReto('Ana',now,bad).mensaje,mod.respaldoMensajeReto(fecha).mensaje)
 assert.deepEqual(mod.validarEdicionMensajeReto({...row,revision:0}),{...row,revision:0})
 for(const bad of [{...row,fecha:'2027-01-01'},{...row,apertura:'<irrelevante>\n'},{...row,accion:'https://example.com'},{...row,mensaje:' '},{...row,revision:-1},{...row,usuariaId:'other'},{...row,mensaje:'x'.repeat(241)}])assert.equal(mod.validarEdicionMensajeReto(bad),null)
})
test('admin editor visible, programación independiente de agenda y tablas comerciales',()=>{
 const hooks={...React,useState:x=>[typeof x==='function'?x():x,()=>{}],useEffect:()=>{},useRef:x=>({current:x})}
 const C=load('src/app/admin/reto-diciembre/RetoMensajeDiarioAdmin.tsx',{'@/lib/reto-mensaje-diario':mod,react:hooks}).default
 const html=renderToStaticMarkup(React.createElement(C));assert.match(html,/Saludo del día/);assert.match(html,/Cargando saludos/)
 assert.match(source('src/app/admin/reto-diciembre/RetoAdmin.tsx'),/<RetoMensajeDiarioAdmin\/>/);assert.match(source('src/app/admin/reto-diciembre/RetoWorkflowNav.tsx'),/#saludos-diarios/)
 assert.match(source('src/app/reto-diciembre/page.tsx'),/mensajeDiario=activa\?await leerMensajeDiarioReto\(perfilVerificado.nombre\):undefined/)
 assert.match(source('src/app/reto-diciembre/page.tsx'),/agendaNegocio=agendaError\?.*habilitada:false.*habilitada:true.*habilitada:false/)
 const sql=source('supabase/migrations/20261204120500_reto_mensajes_diarios.sql');assert.match(sql,/enable row level security/i);assert.match(sql,/revoke all .*anon,authenticated,service_role/i);assert.match(sql,/p_expected/);assert.doesNotMatch(sql,/\b(?:update|insert into|delete from)\s+public\.(?:reto_business|reto_whop|whop_)/i)
})
test('server and route: require exact live administrator, reject foreign origin/extra fields, preserve readback and public-safe fallback',async()=>{
 const adminId='00000000-0000-4000-8000-000000000010',session='00000000-0000-4000-8000-000000000020',calls=[],row={fecha:'2026-12-31',apertura:'Juntas',mensaje:'Mensaje de cierre.',accion:'agenda',activo:true,revision:1}
 const create=(opts={})=>{
  const db={rpc:async(name,args)=>{calls.push({name,args});return {data:name.startsWith('leer')?opts.list??{status:'ok',mensajes:[row]}:opts.save??{status:'ok',...row},error:null}},from:()=>({select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:opts.daily??null,error:null})})})})})}
  const ac={supabase:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{id:adminId,rol:opts.role??'admin',estado:opts.active===false?'inactiva':'activa'},error:null})})})}),auth:{getClaims:async()=>({data:{claims:{sub:opts.otherSub?'00000000-0000-4000-8000-000000000012':adminId,session_id:session}},error:null})}},user:{id:adminId,email:'fixture@example.invalid',email_confirmed_at:'2026-12-01',is_anonymous:false}}
  const server=load('src/lib/reto-mensaje-diario-server.ts',{'server-only':{},'./admin-auth':{autorizarAdmin:async()=>opts.unauth?{error:new Response(null,{status:401})}:ac},'./supabase/admin':{createAdminClient:()=>db,isAdminSupabaseConfigured:()=>true},'./reto-catalogo':{idReto:x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)},'./reto-diciembre-server':{retoDiciembreHabilitado:()=>true},'./reto-mensaje-diario':mod})
  const route=load('src/app/api/admin/reto-diciembre/mensaje-diario/route.ts',{'@/lib/whop-connection-server':{whopJson:(v,s)=>new Response(JSON.stringify(v),{status:s,headers:{'Cache-Control':'private, no-store'}})},'@/lib/reto-mensaje-diario-server':server,'@/lib/class-cover-server':{leerImagenAcotada:async(r,max)=>{const b=await r.arrayBuffer();if(b.byteLength>max)throw Error();return b}}})
  return {route,server}
 }
 const url='https://app.example.invalid/api/admin/reto-diciembre/mensaje-diario',post=(b,origin='https://app.example.invalid')=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(b)})
 let f=create(),r=await f.route.GET(new Request(url));assert.equal(r.status,200);assert.equal((await r.json()).mensajes[0].mensaje,row.mensaje)
 assert.equal(calls[0].args.p_actor,adminId);assert.equal(calls[0].args.p_session,session)
 const bad=create({role:'alumna'});assert.equal((await bad.route.GET(new Request(url))).status,403)
 assert.equal((await create({otherSub:true}).route.GET(new Request(url))).status,401)
 assert.equal((await create({list:{status:'denied'}}).route.GET(new Request(url))).status,403)
 assert.equal((await f.route.POST(post({...row,revision:0},'https://evil.example.invalid'))).status,403)
 assert.equal((await f.route.POST(post({...row,revision:0,owner_id:'another'}))).status,400)
 const today=mod.fechaMensajeReto()
 if(today<='2026-12-31'){
    r=await f.route.POST(post({...row,revision:0}));assert.equal(r.status,200);assert.deepEqual((await r.json()).mensaje,row);assert.equal(calls.at(-1).args.p_fecha,row.fecha);assert.equal(calls.at(-1).args.p_expected,0)
    assert.equal((await create({save:{status:'stale'}}).route.POST(post({...row,revision:0}))).status,409)
 }
 const daily={...row,fecha};assert.equal((await create({daily}).server.leerMensajeDiarioReto('Ana',new Date('2026-12-04T14:00:00Z'))).mensaje,daily.mensaje)
 assert.equal((await create({daily:{...daily,private_id:'hidden'}}).server.leerMensajeDiarioReto('Ana',now)).mensaje,mod.respaldoMensajeReto(fecha).mensaje)
})
test('saludo abierto actualiza al cambiar día/hora, sin avisos ni solicitudes repetidas',()=>{
 let date=new Date('2026-12-04T14:00:00Z'),count=0,tick,visible,cleared=0,cleanup
 const fake={fechaMensajeReto:()=>mod.fechaMensajeReto(date),momentoMensajeReto:()=>mod.momentoMensajeReto(date)}
 const doc={hidden:false,addEventListener:(n,f)=>{assert.equal(n,'visibilitychange');visible=f},removeEventListener(){cleared++}}
 const win={setInterval:(fn,ms)=>{assert.equal(ms,60000);tick=fn;return 12},clearInterval:n=>{assert.equal(n,12);cleared++}}
 const C=load('src/components/reto/RetoMensajeDiarioRefresh.tsx',{'@/lib/reto-mensaje-diario':fake,'next/navigation':{useRouter:()=>({refresh:()=>count++})},react:{useEffect:fn=>{cleanup=fn()},useRef:v=>({current:v})}},{document:doc,window:win}).default
 assert.equal(C({fecha:'2026-12-04',saludo:'Buenos días, Ana'}),null);assert.equal(count,0)
 date=new Date('2026-12-04T17:00:00Z');tick();tick();assert.equal(count,1)
 doc.hidden=true;date=new Date('2026-12-05T04:00:00Z');tick();assert.equal(count,1)
 doc.hidden=false;visible();visible();assert.equal(count,2);cleanup();assert.equal(cleared,2)
})
test('programación editorial usa selector de diciembre accesible y una vista previa fiel y legible',()=>{
 const render=(fecha)=>{
  const base=mod.respaldoMensajeReto(fecha),values=[{},'2026-12-04',fecha,'',base.mensaje,base.accion,0,false,false,'','',0,false];let n=0
  const hooks={...React,useState:()=>[values[n++],()=>{}],useEffect:()=>{},useRef:x=>({current:x})}
  const C=load('src/app/admin/reto-diciembre/RetoMensajeDiarioAdmin.tsx',{'@/lib/reto-mensaje-diario':mod,react:hooks}).default
  return renderToStaticMarkup(React.createElement(C))
 }
 const hoy=render('2026-12-04'),mañana=render('2026-12-05')
 assert.match(hoy,/<select[^>]*>/);assert.match(hoy,/<option value="2026-12-31">31 de diciembre<\/option>/)
 assert.match(hoy,/style="color:#294A38">Buenos días, Socia\.<\/h3>/)
 assert.match(hoy,/¿Por dónde querés empezar hoy\?/)
 assert.match(hoy,/Guardar saludo/);assert.match(mañana,/Programar saludo/)
 assert.match(mañana,/¿Tenés alguien a quien responderle\?/)
 assert.match(mañana,/Vista previa · 5 de diciembre/)
})
