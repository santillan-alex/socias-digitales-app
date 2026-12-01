const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const read = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8')
function load(file, deps = {}, extra = {}) {
  const m = { exports: {} }
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', ...Object.keys(extra), code)(n => n === 'server-only' ? {} : n in deps ? deps[n] : require(n), m, m.exports, ...Object.values(extra))
  return m.exports
}
const logic = load('src/lib/agenda-management.ts')
const json = { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200, headers: options.headers }) } }
const input = { titulo: 'Clase 2 · Elegí nicho y producto ganador', dia: '2026-10-15', hora: '19:30', enlace: '', publicado: true, audiencias: ['desafio', 'socia'] }
test('hito confirmado del 15/10, 19:30 Argentina, sin reciclar enlace del evento anterior', () => {
  const h = logic.validarHito(input)
  assert.deepEqual(h, logic.HITO_INICIAL)
  assert.equal(Date.parse(h.fecha), Date.parse('2026-10-15T22:30:00Z'))
  assert.equal(h.enlace, null)
  assert.equal(logic.fechaArgentinaHito('2028-02-29', '00:00'), '2028-02-29T00:00:00-03:00')
  for (const [dia,hora] of [['2026-02-29','19:30'],['2026-04-31','19:30'],['2026-13-01','19:30'],['2026-10-15','24:00'],['2026-10-15','19:60'],['15/10/2026','19:30']]) assert.throws(() => logic.fechaArgentinaHito(dia,hora))
})
test('validación estricta de audiencia, fecha, publicación y URL; no permite ids o campos inventados', () => {
  for (const diff of [{ titulo: ' ' },{ titulo: 'x'.repeat(121) },{ publicado: 'true' },{ audiencias: [] },{ audiencias: ['admin'] },{ audiencias: ['desafio','desafio'] },{ id: 'otro' },{ enlace: 'javascript:alert(1)' },{ enlace: 'http://zoom.us/123' },{ enlace: 'https://usuario:clave@zoom.us/123' },{ enlace: null }]) assert.throws(() => logic.validarHito({ ...input, ...diff }))
  assert.equal(logic.validarHito({ ...input, enlace: ' https://zoom.us/j/123 ' }).enlace, 'https://zoom.us/j/123')
})
test('solo alumnas activas habilitadas reciben hito publicado, sin auditoría ni datos de borrador', () => {
  const perfil = { rol: 'alumna', tipo_usuario: 'desafio', estado: 'activa', desafio_socias_habilitada: true }
  const h = { ...logic.HITO_INICIAL, administradora: 'privada' }
  const visible = logic.hitoParaAlumna(h, perfil)
  assert.equal(visible.length, 1); assert.deepEqual(Object.keys(visible[0]), ['id','titulo','fecha','enlace','accion'])
  for (const p of [{...perfil,rol:'admin'}, {...perfil,estado:'pausada'}, {...perfil,desafio_socias_habilitada:false}, {...perfil,tipo_usuario:'gratuito',desafio_socias_habilitada:false}]) assert.deepEqual(logic.hitoParaAlumna(h,p), [])
  assert.deepEqual(logic.hitoParaAlumna({...h,publicado:false},perfil),[])
  assert.equal(logic.hitoParaAlumna(h,{...perfil,tipo_usuario:'socia',desafio_socias_habilitada:false}).length,1)
  assert.deepEqual(logic.hitoParaAlumna({...h,audiencias:['socia']},perfil),[])
})
test('audiencia Socias exige tipo explícito; roles y permisos de Afiliadas no lo reemplazan', () => {
  const hito = { ...logic.HITO_INICIAL, audiencias: ['socia'], enlace: 'https://zoom.us/j/123' }
  for (const rol of ['alumna', 'afiliada', 'afiliada_lanzamiento', undefined]) {
    for (const tipo_usuario of ['gratuito', 'desafio', null, undefined]) {
      const perfil = { rol, tipo_usuario, estado: 'activa', desafio_socias_habilitada: false, afiliadas_habilitada: true }
      assert.deepEqual(logic.hitoParaAlumna(hito, perfil), [], `No concede Socias por ${rol}/${tipo_usuario}`)
      assert.deepEqual(logic.hitoParaAlumna(hito, { ...perfil, desafio_socias_habilitada: true }), [], 'Desafío tampoco concede una audiencia exclusiva de Socias')
    }
    assert.equal(logic.hitoParaAlumna(hito, { rol, tipo_usuario: 'socia', estado: 'activa', desafio_socias_habilitada: false }).length, 1, 'Tipo Socia explícito conserva su encuentro')
  }
})
test('audiencia Desafío requiere habilitación verdadera y ambas audiencias conservan estado activo y publicación', () => {
  const hito = { ...logic.HITO_INICIAL, audiencias: ['desafio'] }
  for (const rol of ['alumna', 'afiliada', 'afiliada_lanzamiento']) {
    const perfil = { rol, tipo_usuario: 'socia', estado: 'activa' }
    for (const desafio_socias_habilitada of [false, null, undefined, 'true', 1]) assert.deepEqual(logic.hitoParaAlumna(hito, { ...perfil, desafio_socias_habilitada }), [], 'Ser Socia o un valor truthy no habilita Desafío')
    assert.equal(logic.hitoParaAlumna(hito, { ...perfil, tipo_usuario: 'gratuito', desafio_socias_habilitada: true }).length, 1)
    for (const estado of ['pausada', 'cancelada', null, undefined]) {
      assert.deepEqual(logic.hitoParaAlumna(logic.HITO_INICIAL, { ...perfil, estado, desafio_socias_habilitada: true }), [])
    }
    assert.deepEqual(logic.hitoParaAlumna({ ...logic.HITO_INICIAL, publicado: false }, { ...perfil, desafio_socias_habilitada: true }), [])
  }
  assert.deepEqual(logic.hitoParaAlumna(logic.HITO_INICIAL, { rol: 'admin', tipo_usuario: 'socia', estado: 'activa', desafio_socias_habilitada: true }), [])
})
test('R2: solo 404 inicializa; errores, documentos corruptos o falta de revisión no se sobrescriben', async () => {
  const store = response => load('src/lib/agenda-store.ts', { './r2-upload': { pedirR2: async () => response }, './agenda-management': logic })
  assert.deepEqual((await store(new Response('',{status:404})).leerAgenda()).hito, logic.HITO_INICIAL)
  for (const r of [new Response('',{status:403}),new Response('no json'),new Response(JSON.stringify({version:2})),new Response('x',{headers:{'content-length':'20000'}}),new Response(JSON.stringify({version:1,hito:logic.HITO_INICIAL,actualizado:'hoy'}))]) await assert.rejects(() => store(r).leerAgenda())
})
test('guardado privado usa escritura condicional y verifica lectura real; conflicto 412 no pisa a otra admin', async () => {
  const calls=[], hito=logic.validarHito(input)
  let body=null,revision=null
  const store=load('src/lib/agenda-store.ts',{'./agenda-management':logic,'./r2-upload':{pedirR2:async(...args)=>{
    calls.push(args)
    if(args[0]==='GET')return body?new Response(body,{headers:{etag:revision}}):new Response(null,{status:404})
    if(args[0]==='PUT'){body=args[3];revision='"abc123"';return new Response(null)}
    throw Error('fixture')
  }}})
  assert.equal((await store.guardarAgenda(hito,null,'actor')).revision,'"abc123"')
  const first=calls.find(c=>c[0]==='PUT');assert.deepEqual(first[5],{'If-None-Match':'*'});assert.equal(first[1],'plataforma/agenda-v1.json')
  assert.equal(JSON.parse(first[3]).administradora,'actor')
  calls.length=0
  await store.guardarAgenda(hito,'"abc123"','actor')
  assert.deepEqual(calls.find(c=>c[0]==='PUT')[5],{'If-Match':'"abc123"'})
  await assert.rejects(()=>store.guardarAgenda(hito,'"old"','actor'),store.ConflictoAgenda)
  await assert.rejects(()=>store.guardarAgenda(hito,'*','actor'),store.ConflictoAgenda)
})
test('revisión R2: acepta etiquetas opacas/fuertes/débiles y digest crudo; exige versiones opacas exactas',async()=>{
  const calls=[],hito=logic.validarHito(input)
  let revision='"opaque_Z9-gzip"'
  const store=load('src/lib/agenda-store.ts',{'./agenda-management':logic,'./r2-upload':{pedirR2:async(...args)=>{
    calls.push(args)
    if(args[0]==='PUT')return new Response(null)
    if(args[0]==='HEAD')return new Response(null,{headers:{etag:revision}})
    return new Response(JSON.stringify({version:1,hito,actualizado:'2026-10-15T22:00:00Z'}),{headers:{etag:'W/'+revision}})
  }}})
  for(const [raw,canonical] of [['"abc123"','"abc123"'],['W/"opaque_Z9-gzip"','W/"opaque_Z9-gzip"'],['abc123','"abc123"'],['"opaque/Z9+v2"','"opaque/Z9+v2"']]){
    assert.equal(store.condicionRevisionAgenda(raw),canonical);calls.length=0
    if(raw.startsWith('W/')){await assert.rejects(()=>store.guardarAgenda(hito,raw,'actor'),store.ConflictoAgenda);assert.equal(calls.length,0);continue}
    revision=canonical;await store.guardarAgenda(hito,raw,'actor');assert.deepEqual(calls.find(c=>c[0]==='PUT')[5],{'If-Match':canonical})
  }
  for(const raw of ['*','"a", "b"','W/*','""','a b','x'.repeat(257),undefined,{},1])assert.throws(()=>store.condicionRevisionAgenda(raw),store.ConflictoAgenda)
  assert.equal(store.condicionRevisionAgenda(null),null)
  revision='"opaque_Z9-gzip"';assert.equal((await store.leerAgenda()).revision,revision)
  assert.ok(calls.filter(c=>c[0]==='GET'||c[0]==='HEAD').every(c=>c[6].sinCompresion===true))
})
test('no une cuerpo anterior con HEAD de otra versión ni usa un ETag débil para If-Match', async () => {
  for(const head of [new Response(null,{headers:{etag:'"otra"'}}),new Response(null,{headers:{etag:'W/"abc123"'}}),new Response(null,{status:403})]){
    const store=load('src/lib/agenda-store.ts',{'./agenda-management':logic,'./r2-upload':{pedirR2:async method=>method==='HEAD'?head:new Response(JSON.stringify({version:1,hito:logic.HITO_INICIAL,actualizado:'hoy'}),{headers:{etag:'W/"abc123"'}})}})
    await assert.rejects(()=>store.leerAgenda())
  }
})
test('firma R2 incluye condición en encabezados firmados, sin alterar cargas multipart', async () => {
  const calls = []
  const r2 = load('src/lib/r2-upload.ts', {'./class-management':load('src/lib/class-management.ts')}, {
    process:{env:{R2_S3_ACCOUNT_ID:'fixture',R2_BUCKET_NAME:'private',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'not-a-real-secret'}},
    fetch:async (...args)=>{calls.push(args);return new Response(null)},
  })
  await r2.pedirR2('PUT','plataforma/agenda-v1.json',{},'{}','application/json',{'If-Match':'"abc123"'})
  assert.equal(calls[0][1].headers['if-match'],'"abc123"')
  assert.match(calls[0][1].headers.Authorization,/SignedHeaders=host;if-match;x-amz-content-sha256;x-amz-date/)
  assert.equal(calls[0][1].cache,'no-store')
  await r2.pedirR2('GET','clases/video.mp4')
  assert.match(calls[1][1].headers.Authorization,/SignedHeaders=host;x-amz-content-sha256;x-amz-date/)
  assert.equal(calls[1][1].headers['Accept-Encoding'],undefined)
  await r2.pedirR2('GET','plataforma/agenda-v1.json',{},'',undefined,undefined,{sinCompresion:true})
  assert.equal(calls[2][1].headers['Accept-Encoding'],'identity')
})
test('API admin: rechaza sesión/alumna y cuerpo manipulado antes de escribir; conflicto responde 409', async () => {
  let writes=0
  class Conflict extends Error {}
  const deps = {'next/server':json,'@/lib/agenda-management':logic,'@/lib/agenda-store':{agendaV2Enabled:()=>true,ConflictoAgenda:Conflict,guardarAgendaV2:async()=>{writes++;throw new Conflict('Recargá')},leerAgendaV2:async()=>({})}}
  for(const status of [401,403]) {
    const api=load('src/app/api/admin/agenda-v2/route.ts',{...deps,'@/lib/admin-auth':{autorizarAdmin:async()=>({error:{status}})}})
    assert.equal((await api.PUT(new Request('https://app.test',{method:'PUT',body:'{}'}))).status,status)
    assert.equal((await api.GET()).status,status)
  }
  const api=load('src/app/api/admin/agenda-v2/route.ts',{...deps,'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:'admin'}})}})
  assert.equal((await api.PUT(new Request('https://app.test',{method:'PUT',body:JSON.stringify({revision:'v1:-',hitos:[{...input,id:'proximo-encuentro',audiencias:['admin']}]})}))).status,400)
  assert.equal(writes,0)
  assert.equal((await api.PUT(new Request('https://app.test',{method:'PUT',body:JSON.stringify({revision:'v1:-',hitos:[{...input,id:'proximo-encuentro'}]})}))).status,409)
})
test('API alumna requiere sesión y perfil; no devuelve borradores ni metadatos administrativos', async () => {
  const soloSocias = { ...logic.HITO_INICIAL, audiencias: ['socia'] }
  for(const [user,perfil,hito,status,length] of [[null,null,logic.HITO_INICIAL,401,null],[{id:'u'},null,logic.HITO_INICIAL,503,null],[{id:'u'},{rol:'alumna',estado:'activa',tipo_usuario:'socia'},{...logic.HITO_INICIAL,publicado:false},200,0],[{id:'u'},{rol:'alumna',estado:'activa',tipo_usuario:'socia'},logic.HITO_INICIAL,200,1],...[ 'afiliada', 'afiliada_lanzamiento' ].flatMap(rol => [
    [{id:'u'},{rol,estado:'activa',tipo_usuario:'gratuito',desafio_socias_habilitada:false},soloSocias,200,0],
    [{id:'u'},{rol,estado:'activa',tipo_usuario:'socia',desafio_socias_habilitada:false},soloSocias,200,1],
  ])]) {
    const api=load('src/app/api/agenda/route.ts',{'next/server':json,'@/lib/agenda-access-server':{leerAgendaParaPerfil:async(_db,_u,p)=>({habilitada:true,hitos:logic.hitosParaAlumna([hito],p)})},'@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:perfil})})})})})}})
    const r=await api.GET(); assert.equal(r.status,status); assert.equal(r.headers['Cache-Control'],'private, no-store')
    if(length!==null)assert.equal(r.body.hitos.length,length)
    assert.ok(!JSON.stringify(r.body).includes('privada'))
  }
})
test('UI mobile y actualización compartida: una consulta, sin broadcast ni sobreescritura en segundo plano', () => {
  const ui=read('src/app/admin/agenda/AgendaAdmin.tsx'),provider=read('src/app/inicio/AgendaProvider.tsx')
  assert.ok(ui.includes('Publicar encuentro'));assert.ok(ui.includes('Guardar oculto'));assert.ok(ui.includes('Recargar última versión'))
  assert.ok(ui.includes('Recarg'));assert.ok(ui.includes('text-base'));assert.ok(ui.includes('min-w-0'))
  assert.ok(!ui.includes('/api/push/send'));assert.ok(!ui.includes('/api/admin/avisos'))
  assert.equal((provider.match(/fetch\('/g)||[]).length,1);assert.ok(provider.includes('60_000'));assert.ok(provider.includes('document.hidden'))
  assert.ok(provider.includes('controller.abort()'))
  assert.ok(read('src/app/inicio/page.tsx').includes('leerAgendaParaPerfil'))
})

test('v2 valida hasta 50 IDs y fechas, conserva orden cronológico y mantiene audiencia Farmasi explícita', () => {
  const a={...input,id:'proximo-encuentro'}, b={...input,id:'00000000-0000-4000-8000-000000000001',dia:'2026-10-14',audiencias:['farmasi','socia']}, c={...input,id:'00000000-0000-4000-8000-000000000002',publicado:false,audiencias:['farmasi']}
  const eventos=logic.validarColeccionAgenda([a,b,c])
  assert.equal(eventos[0].id,b.id)
  assert.throws(()=>logic.validarColeccionAgenda([a,a]))
  assert.throws(()=>logic.validarColeccionAgenda(Array.from({length:51},(_,i)=>({...a,id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0')}))))
  const perfil={rol:'alumna',tipo_usuario:'gratuito',estado:'activa',socias_farmaci_habilitada:true}
  assert.deepEqual(logic.hitosParaAlumna(eventos,perfil).map(h=>h.id),[b.id])
  assert.deepEqual(logic.hitosParaAlumna(eventos,{...perfil,tipo_usuario:'socia'}).map(h=>h.id),[b.id,a.id])
  assert.deepEqual(logic.hitosParaAlumna(eventos,{...perfil,estado:'pausada'}),[])
  assert.deepEqual(logic.hitosParaAlumna(eventos,{...perfil,socias_farmaci_habilitada:false}),[])
})
const canon='plataforma/agenda-v1.json',retirada='plataforma/agenda-v2.json'
function fixtureCanon({legacy=true,cutover=true,alternate=null,concurrent=false}={}){
  const calls=[],objects=new Map(),env={SOCIAS_AGENDA_V2_ENABLED:'true',SOCIAS_AGENDA_CUTOVER_ENABLED:cutover?'true':'false'}
  let counter=0
  const raw=JSON.stringify({version:1,hito:logic.HITO_INICIAL,actualizado:'hoy',administradora:'fixture'})
  if(legacy)objects.set(canon,{body:raw,etag:'"legacy"'})
  if(alternate)objects.set(retirada,{body:alternate,etag:'"alternate"'})
  const store=load('src/lib/agenda-store.ts',{'./agenda-management':logic,'./r2-upload':{pedirR2:async(...args)=>{
    const [method,key,,body,,headers]=args;calls.push(args)
    const current=objects.get(key)
    if(method==='GET')return current?new Response(current.body,{headers:{etag:current.etag}}):new Response(null,{status:404})
    if(method==='HEAD')return current?new Response(null,{headers:{etag:current.etag}}):new Response(null,{status:404})
    if(method==='PUT'){
      if(headers?.['If-None-Match']==='*'&&current||headers?.['If-Match']&&headers['If-Match']!==current?.etag)return new Response(null,{status:412})
      objects.set(key,{body,etag:'"fixture'+(++counter)+'"'})
      if(concurrent&&key===retirada)objects.set(canon,{body:raw,etag:'"legacy-new"'})
      return new Response(null)
    }
    throw Error('unexpected fixture call')
  }}},{process:{env}})
  return {store,calls,objects,raw,env}
}
test('cutover requires explicit gate; canonical one-key CAS preserves exact archived legacy body and no public metadata',async()=>{
  const f=fixtureCanon(),{store,calls,objects,env,raw}=f
  const initial=await store.leerAgendaV2();assert.equal(initial.revision,'v1:"legacy"');assert.deepEqual(initial.hitos,[logic.HITO_INICIAL])
  assert.ok(calls.every(c=>c[0]!=='PUT'))
  const nuevos=logic.validarColeccionAgenda([{...input,id:'proximo-encuentro'},{...input,id:'00000000-0000-4000-8000-000000000002',dia:'2026-10-16',audiencias:['farmasi']}])
  env.SOCIAS_AGENDA_CUTOVER_ENABLED='false';await assert.rejects(()=>store.guardarAgendaV2(nuevos,initial.revision,'actor'),store.ConflictoAgenda)
  assert.ok(calls.every(c=>c[0]!=='PUT'));env.SOCIAS_AGENDA_CUTOVER_ENABLED='true'
  const saved=await store.guardarAgendaV2(nuevos,initial.revision,'actor')
  assert.equal(saved.origen,'v2');assert.deepEqual(saved.hitos,nuevos);assert.deepEqual(Object.keys(saved).sort(),['actualizado','hitos','origen','revision'])
  const marker=JSON.parse(objects.get(retirada).body),data=JSON.parse(objects.get(canon).body)
  assert.equal(marker.version,0);assert.equal(data.version,3);assert.equal(data.legado.cuerpo,raw);assert.equal(data.legado.revision,'"legacy"')
  const puts=calls.filter(c=>c[0]==='PUT');assert.deepEqual(puts.map(c=>[c[1],c[5]]),[[retirada,{'If-None-Match':'*'}],[canon,{'If-Match':'"legacy"'}]])
  await assert.rejects(()=>store.guardarAgendaV2(nuevos,initial.revision,'actor'),store.ConflictoAgenda)
  await assert.rejects(()=>store.guardarAgendaV2(nuevos.slice(1),saved.revision,'actor'),store.ConflictoAgenda)
  env.SOCIAS_AGENDA_V2_ENABLED='false';assert.deepEqual(await store.leerAgendaVisible(),{hitos:nuevos})
  await assert.rejects(()=>store.leerAgenda(),store.ConflictoAgenda)
  await assert.rejects(()=>store.guardarAgenda(logic.HITO_INICIAL,'"legacy"','actor'),store.ConflictoAgenda)
  env.SOCIAS_AGENDA_V2_ENABLED='true';env.SOCIAS_AGENDA_CUTOVER_ENABLED='false'
  const ocultos=nuevos.map(h=>({...h,publicado:false}));await store.guardarAgendaV2(ocultos,saved.revision,'actor')
  assert.deepEqual(JSON.parse(objects.get(canon).body).legado,data.legado)
})
test('existing historical separate collection, corrupt/unknown object or interrupted cutover stops without touching schedule',async()=>{
  const historical=fixtureCanon({alternate:JSON.stringify({version:2,hitos:[logic.HITO_INICIAL],actualizado:'hoy'})})
  await assert.rejects(()=>historical.store.leerAgendaV2(),historical.store.ConflictoAgenda)
  await assert.rejects(()=>historical.store.guardarAgendaV2([logic.HITO_INICIAL],'v1:"legacy"','actor'),historical.store.ConflictoAgenda)
  assert.equal(historical.calls.filter(c=>c[0]==='PUT').length,0)
  const interrupted=fixtureCanon({concurrent:true})
  await assert.rejects(()=>interrupted.store.guardarAgendaV2([logic.HITO_INICIAL],'v1:"legacy"','actor'),interrupted.store.ConflictoAgenda)
  assert.equal(JSON.parse(interrupted.objects.get(canon).body).version,1)
  assert.equal(JSON.parse(interrupted.objects.get(retirada).body).version,0)
  assert.equal((await interrupted.store.leerAgendaV2()).revision,'v1:"legacy-new"')
})
test('absent historical key creates canonical once; synthetic initial default remains and no legacy archive exists',async()=>{
 const {store,calls,objects}=fixtureCanon({legacy:false});const initial=await store.leerAgendaV2();assert.equal(initial.revision,'v1:-')
 await store.guardarAgendaV2(initial.hitos,initial.revision,'actor')
 assert.equal(JSON.parse(objects.get(canon).body).legado,null)
 assert.deepEqual(calls.filter(c=>c[0]==='PUT').map(c=>c[5]),[{'If-None-Match':'*'},{'If-None-Match':'*'}])
})
test('agenda default off reads legacy only without probing v2 or writing; v2 gate explicit',async()=>{
 const calls=[]
 const store=load('src/lib/agenda-store.ts',{'./agenda-management':logic,'./r2-upload':{pedirR2:async(...args)=>{calls.push(args);return new Response(null,{status:404})}}},{process:{env:{}}})
 assert.equal(store.agendaV2Enabled(),false)
 assert.deepEqual(await store.leerAgendaVisible(),{hitos:[logic.HITO_INICIAL]})
 assert.deepEqual(calls.map(c=>[c[0],c[1]]),[['GET','plataforma/agenda-v1.json']])
 const deps={'next/server':json,'@/lib/agenda-management':logic,'@/lib/admin-auth':{autorizarAdmin:async()=>{throw Error('gate before read')}}}
 const v2=load('src/app/api/admin/agenda-v2/route.ts',{...deps,'@/lib/agenda-store':{agendaV2Enabled:()=>false}})
 assert.equal((await v2.GET()).status,404);assert.equal((await v2.PUT({})).status,404)
 const legacy=load('src/app/api/admin/agenda/route.ts',{...deps,'@/lib/agenda-store':{agendaV2Enabled:()=>true}})
 assert.equal((await legacy.GET()).status,409);assert.equal((await legacy.PUT({})).status,409)
})
