/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const ui=load('src/lib/reto-soporte-ui.ts')
const presentacion=load('src/components/soporte/ConsultasPresentacion.tsx',{'@/lib/reto-soporte-ui':ui})
const http=load('src/components/soporte/consulta-http.ts')
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',when='2026-12-03T15:00:00Z'
const summary={id,estado:'pendiente',revision:1,actualizadoAt:when,ultimoSeq:1,sinLeer:0}
const msg=(seq,autor='alumna',texto='Consulta de prueba')=>({seq,autor,texto,creadoAt:when})
const conversation={...summary,mensajes:[msg(1)],hayMasAntiguos:false}
const admin={...conversation,nombre:'Alumna de prueba'}
const own=conversacion=>({estado:'lista',conversacion})
const list=(rows=[{...summary,nombre:admin.nombre}],n=1,total=rows.length)=>({estado:'lista',conversaciones:rows,total,pendientes:rows.filter(r=>r.estado==='pendiente').length,sinLeer:rows.filter(r=>r.sinLeer>0).length,pagina:n,tamano:50})
const response=(d,status=200)=>({ok:status>=200&&status<300,status,json:async()=>d})
const settle=async()=>{for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r))}
test('student DTO exposes only own thread and strictly validates message schema, ordering and counters',()=>{
 assert.deepEqual(ui.leerConsultaPropiaUI(own(conversation)),{conversacion:conversation})
 assert.deepEqual(ui.leerConsultaPropiaUI(own(null)),{conversacion:null})
 for(const bad of [{...conversation,owner_id:other},{...conversation,nombre:'Otra alumna'},{...conversation,mensajes:[{...msg(1),author_id:other}]},{...conversation,mensajes:[msg(1),msg(1)]},{...conversation,ultimoSeq:2},{...conversation,sinLeer:2},{...conversation,revision:0},{...conversation,mensajes:[msg(1,'equipo','\u0000')]},{...conversation,mensajes:[msg(1,'equipo',' x ')]},{...conversation,hayMasAntiguos:true}])assert.equal(ui.leerConsultaPropiaUI(own(bad)),null)
 assert.equal(ui.leerConsultaPropiaUI({...own(conversation),email:'private'}),null)
 assert.equal(ui.leerConsultaAdminUI(own(admin),other),null)
 assert.deepEqual(ui.leerConsultaAdminUI(own(admin),id),admin)
 assert.equal(ui.leerConsultaAdminUI(own({...admin,email:'private'}),id),null)
 assert.equal(ui.leerBandejaConsultasUI(list(),1).total,1)
 for(const bad of [{...list(),owner:other},{...list(),total:51},{...list(),sinLeer:3},{...list(),conversaciones:[{...summary,nombre:'Alumna',telefono:'privado'}]}])assert.equal(ui.leerBandejaConsultasUI(bad,1),null)
})
test('cursor merges only exact same conversation/revision, validates complete latest and paged history',()=>{
 const latest={...summary,revision:51,ultimoSeq:51,mensajes:Array.from({length:50},(_,i)=>msg(i+2)),hayMasAntiguos:true}
 const prev={...latest,mensajes:[msg(1)],hayMasAntiguos:false}
 assert.ok(ui.leerConsultaPropiaUI(own(latest)))
 assert.ok(ui.leerConsultaPropiaUI(own(prev),2))
 assert.equal(ui.leerConsultaPropiaUI(own(prev)),null)
 assert.equal(ui.leerConsultaPropiaUI(own({...prev,mensajes:[msg(2)]}),2),null)
 assert.equal(ui.sumarMensajesAnteriores(latest,prev).mensajes.length,51)
 for(const bad of [{...prev,id:other},{...prev,revision:52},{...prev,ultimoSeq:52},{...prev,mensajes:[msg(2)]}])assert.equal(ui.sumarMensajesAnteriores(latest,bad),null)
})
test('same request ID format, normalize plaintext exactly, production flags are all required',()=>{
 assert.equal(ui.normalizarTextoConsulta('  Hola\r\nFlor  '),'Hola\nFlor')
 for(const v of ['',' ', 'x'.repeat(2001),'hi\u0080','hi\u0000'])assert.equal(ui.normalizarTextoConsulta(v),null)
 assert.match(ui.nuevoRequestIdConsulta({getRandomValues:b=>b.fill(17)}),/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
 assert.throws(()=>ui.nuevoRequestIdConsulta({}),/No secure random/)
 const flags={RETO_DICIEMBRE_ENABLED:'true',SOCIAS_RETO_SOPORTE_ENABLED:'true',SOCIAS_RETO_SOPORTE_SCHEMA_READY:'true'}
 assert.equal(ui.soporteRetoVisible(flags),true)
 for(const key of Object.keys(flags))assert.equal(ui.soporteRetoVisible({...flags,[key]:'false'}),false)
})
function harness(file){
 const values=[],refs=[],effects=[];let cursor=0,refCursor=0
 const hooks={useState:v=>{const i=cursor++;if(!(i in values))values[i]=typeof v==='function'?v():v;return [values[i],next=>{values[i]=typeof next==='function'?next(values[i]):next}]},useRef:v=>{const i=refCursor++;return refs[i]??={current:v}},useCallback:fn=>fn,useEffect:fn=>effects.push(fn)}
 const Comp=load(file,{react:hooks,'@/lib/reto-soporte-ui':ui,'@/components/soporte/ConsultasPresentacion':presentacion,'@/components/soporte/consulta-http':http,'@/lib/admin-consultas-avisos':{avisarBandejaConsultasActualizada:()=>{}}}).default
 const render=()=>{cursor=0;refCursor=0;return Comp({})}
 function nodes(n,fn){if(Array.isArray(n))return n.flatMap(x=>nodes(x,fn));if(!n||!n.props)return [];return [...(fn(n)?[n]:[]),...nodes(n.props.children,fn)]}
 const txt=n=>Array.isArray(n)?n.map(txt).join(''):typeof n==='string'?n:n?.props?txt(n.props.children):''
 return {render,effects,nodes,button:(tree,label)=>nodes(tree,n=>n.type==='button'&&txt(n).includes(label))[0],editor:tree=>nodes(tree,n=>n.type===presentacion.EditorConsulta)[0],html:tree=>renderToStaticMarkup(tree)}
}
test('student sends private own message only on click, keeps requestId and text on uncertain network retry',async()=>{
 const h=harness('src/app/reto-diciembre/ayuda/AyudaReto.tsx'),calls=[];let attempt=0,thread=null
 const original=global.fetch
 global.fetch=async(url,opts)=>{calls.push({url,opts});assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(url,'/api/reto-diciembre/soporte')
  if(opts.method==='GET')return response(own(thread))
  const body=JSON.parse(opts.body);assert.deepEqual(Object.keys(body).sort(),['accion','requestId','texto']);assert.equal(body.accion,'mensaje')
  if(++attempt===1)return response({error:'internal'},503)
  thread={...conversation,mensajes:[msg(1,'alumna',body.texto)]};return response({ok:true})
 }
 try{
  h.render();h.effects[0]();await settle();let tree=h.render()
  assert.match(h.html(tree),/¿En qué podemos ayudarte\?/);assert.equal(calls.length,1)
  h.editor(tree).props.alCambiar(' Necesito ayuda ');tree=h.render();h.editor(tree).props.alEnviar();await settle();tree=h.render()
  assert.match(h.html(tree),/No pudimos completar/);assert.equal(h.editor(tree).props.texto,' Necesito ayuda ')
  h.editor(tree).props.alEnviar();await settle();tree=h.render()
  const posts=calls.filter(c=>c.opts.method==='POST').map(c=>JSON.parse(c.opts.body));assert.equal(posts.length,2);assert.equal(posts[0].requestId,posts[1].requestId);assert.equal(posts[1].texto,'Necesito ayuda')
  assert.match(h.html(tree),/Mensaje enviado al equipo/);assert.match(h.html(tree),/Necesito ayuda/);assert.equal(h.editor(tree).props.texto,'')
 }finally{global.fetch=original}
})
test('student marks only the latest viewed private conversation read and clears data when access is revoked',async()=>{
 const h=harness('src/app/reto-diciembre/ayuda/AyudaReto.tsx'),calls=[];let deny=false
 const original=global.fetch
 const thread={...conversation,sinLeer:1,mensajes:[msg(1,'equipo','Respuesta privada')]}
 global.fetch=async(url,opts)=>{calls.push({url,opts});if(deny)return response({error:'denied'},403);return opts.method==='GET'?response(own(thread)):response({ok:true})}
 try{
  h.render();h.effects[0]();await settle();let tree=h.render()
  assert.match(h.html(tree),/Respuesta privada/);assert.deepEqual(JSON.parse(calls[1].opts.body),{accion:'leer',hasta:1})
  deny=true;h.button(tree,'Actualizar').props.onClick();await settle();tree=h.render();assert.doesNotMatch(h.html(tree),/Respuesta privada/);assert.match(h.html(tree),/No pudimos comprobar tu acceso/);assert.equal(h.editor(tree),undefined)
 }finally{global.fetch=original}
})
test('admin opens individual conversation, read marker not sent for list, CAS reply/resolution only on explicit clicks',async()=>{
 const h=harness('src/app/admin/notificaciones/consultas/ConsultasAdmin.tsx'),calls=[];let thread={...admin,sinLeer:1},failFirst=true
 const original=global.fetch
 const listFor=()=>{const {mensajes,hayMasAntiguos,...row}=thread;return list([row])}
 global.fetch=async(url,opts)=>{calls.push({url,opts})
  if(opts.method==='GET')return response(url.includes('?id=')?own(thread):listFor())
  const body=JSON.parse(opts.body)
  if(body.accion==='leer'){thread={...thread,sinLeer:0};return response({ok:true})}
  if(body.accion==='mensaje'&&failFirst){failFirst=false;return response({error:'stale'},409)}
  assert.equal(body.id,id);assert.equal(body.revision,thread.revision)
  if(body.accion==='mensaje')thread={...thread,estado:'respondida',revision:thread.revision+1,ultimoSeq:thread.ultimoSeq+1,mensajes:[...thread.mensajes,msg(thread.ultimoSeq+1,'equipo',body.texto)]}
  else if(body.accion==='resolver')thread={...thread,estado:'resuelta',revision:thread.revision+1}
  else throw Error('unexpected')
  return response({ok:true})
 }
 try{
  h.render();h.effects[0]();await settle();let tree=h.render()
  assert.equal(calls.length,1);assert.match(h.html(tree),/Alumna de prueba/);assert.doesNotMatch(h.html(tree),/Consulta de prueba/)
  h.button(tree,'Alumna de prueba').props.onClick();await settle();tree=h.render()
  assert.match(h.html(tree),/Consulta de prueba/);assert.match(h.html(tree),/Volver a bandeja/);assert.deepEqual(JSON.parse(calls.find(c=>c.opts.method==='POST').opts.body),{accion:'leer',id,hasta:1})
  h.editor(tree).props.alCambiar('Respuesta de Flor');tree=h.render();h.editor(tree).props.alEnviar();await settle();tree=h.render()
  assert.equal(h.editor(tree).props.texto,'Respuesta de Flor');assert.equal(h.editor(tree).props.disabled,true)
  h.button(tree,'Actualizar bandeja').props.onClick();await settle();tree=h.render();assert.equal(h.editor(tree).props.disabled,false)
  h.editor(tree).props.alEnviar();await settle();tree=h.render()
  const writes=calls.filter(c=>c.opts.method==='POST').map(c=>JSON.parse(c.opts.body)).filter(x=>x.accion==='mensaje')
  assert.equal(writes.length,2);assert.equal(writes[0].requestId,writes[1].requestId);assert.deepEqual(Object.keys(writes[1]).sort(),['accion','id','requestId','revision','texto'])
  assert.match(h.html(tree),/Respuesta de Flor/);assert.equal(h.editor(tree).props.texto,'')
  h.button(tree,'Marcar resuelta').props.onClick();await settle();tree=h.render()
  assert.match(h.html(tree),/Consulta resuelta/);assert.deepEqual(calls.filter(c=>c.opts.method==='POST').map(c=>JSON.parse(c.opts.body)).at(-1),{accion:'resolver',id,revision:2})
  assert.ok(calls.every(c=>c.url.startsWith('/api/admin/notificaciones/consultas')))
 }finally{global.fetch=original}
})
test('admin pages paginate and mobile returns to list without changing any data',async()=>{
 const h=harness('src/app/admin/notificaciones/consultas/ConsultasAdmin.tsx'),calls=[];const original=global.fetch
 const rows=Array.from({length:50},(_,i)=>({...summary,id:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),nombre:'Alumna '+(i+1)}))
 global.fetch=async(url,opts)=>{calls.push({url,opts});return response(url.includes('pagina=2')?list([{...summary,id:other,nombre:'Última alumna'}],2,51):list(rows,1,51))}
 try{h.render();h.effects[0]();await settle();let tree=h.render();h.button(tree,'Siguiente').props.onClick();await settle();tree=h.render();assert.match(h.html(tree),/Página 2/);assert.match(h.html(tree),/Última alumna/);assert.doesNotMatch(h.html(tree),/Alumna 1</);assert.equal(calls[1].url,'/api/admin/notificaciones/consultas?pagina=2');assert.ok(calls.every(c=>c.opts.method==='GET'))}
 finally{global.fetch=original}
})
test('notification inbox nav is separate from private replies, and Reto help requires actual enrollment before rendering',async()=>{
 const Link=({children,...props})=>React.createElement('a',props,children)
 const nav=load('src/components/soporte/BandejaComunicacionNav.tsx',{'next/link':{default:Link},'./AdminConsultasAvisos':{CantidadConsultasAdmin:()=>null,useAdminConsultasAvisos:()=>({resumen:null,desactualizada:false})}}).default
 const html=renderToStaticMarkup(React.createElement(nav,{actual:'consultas'}))
 assert.match(html,/href="\/admin\/notificaciones\/consultas"[^>]*aria-current="page"/);assert.match(html,/Avisos/);assert.match(html,/Consultas privadas/)
 const student=read('src/app/reto-diciembre/ayuda/page.tsx'),admin=read('src/app/admin/notificaciones/consultas/page.tsx')
 assert.match(student,/estadoRetoDiciembre\(\)/);assert.match(student,/\['pendiente','aprobada'\]/);assert.doesNotMatch(student,/leerMiAfiliacionReto|whop|\/api\/registro/)
 assert.match(admin,/autorizarAdmin\(\)/);assert.match(admin,/email_confirmed_at/);assert.match(admin,/perfil\.data\.estado!=='activa'/)
 assert.match(read('src/app/admin/notificaciones/NotificacionesAdmin.tsx'),/consultasHabilitadas&&<BandejaComunicacionNav actual="avisos"/)
 for(const f of ['src/app/reto-diciembre/ayuda/AyudaReto.tsx','src/app/admin/notificaciones/consultas/ConsultasAdmin.tsx'])assert.doesNotMatch(read(f),/\/api\/admin\/avisos|\/api\/push|mailto:|type="file"|dangerouslySetInnerHTML/)
})

const imagen={tipo:'imagen',mime:'image/webp'}
const png=()=>new File([new Uint8Array([1,2,3])],'captura.png',{type:'image/png'})
test('validates safe attachment DTO, keeps legacy text-only, builds exact same-origin URLs with no provider/storage metadata',()=>{
 const attached={...msg(1,'alumna',''),adjunto:imagen}
 assert.deepEqual(ui.leerConsultaPropiaUI(own({...conversation,mensajes:[attached]})).conversacion.mensajes,[attached])
 assert.deepEqual(ui.leerConsultaAdminUI(own({...admin,mensajes:[{...msg(1,'equipo','Miralo acá'),adjunto:imagen}]}),id).mensajes[0].adjunto,imagen)
 assert.ok(ui.leerConsultaPropiaUI(own({...conversation,mensajes:[{...msg(1),adjunto:null}]})))
 for(const m of [{...attached,adjunto:null}, {...attached,adjunto:{...imagen,url:'https://example.invalid'}}
  ,{...attached,adjunto:{...imagen,mime:'image/svg+xml'}},{...attached,adjunto:{...imagen,tipo:'video'}},{...attached,adjunto:undefined},{...attached,storage_path:'private'},{...attached,texto:' Hola '},{...attached,texto:'\u0000'}]){
  assert.equal(ui.leerConsultaPropiaUI(own({...conversation,mensajes:[m]})),null)
 }
 assert.equal(ui.enlaceAdjuntoConsultaUI(false,id,1),'/api/reto-diciembre/soporte/'+id+'/1/adjunto')
 assert.equal(ui.enlaceAdjuntoConsultaUI(true,id,2),'/api/admin/notificaciones/consultas/'+id+'/2/adjunto')
 for(const [badId,badSeq] of [[id,0],[id,'1'],['../admin',1],['https://example.invalid',1],[id,1.5]])assert.equal(ui.enlaceAdjuntoConsultaUI(false,badId,badSeq),null)
 assert.equal(ui.normalizarMensajeConsulta('',png()),'');assert.equal(ui.normalizarMensajeConsulta('  Hola  ',png()),'Hola');assert.equal(ui.normalizarMensajeConsulta('   ',png()),'')
 assert.equal(ui.normalizarMensajeConsulta('',null),null);assert.equal(ui.normalizarMensajeConsulta('Hola',new File(['x'],'a.svg',{type:'image/svg+xml'})),null);assert.equal(ui.normalizarMensajeConsulta('x'.repeat(2001),png()),null)
 assert.ok(ui.adjuntoConsultaValido(new File(['x'],'a.webp',{type:'image/webp'})))
 assert.equal(ui.adjuntoConsultaValido(new File([new Uint8Array(3*1024*1024+1)],'a.png',{type:'image/png'})),false)
 const bubble=renderToStaticMarkup(React.createElement(presentacion.ConversacionMensajes,{conversacion:{...conversation,mensajes:[attached]},admin:false,ocupado:false,alCargarAnteriores(){}}))
 assert.match(bubble,new RegExp('src="/api/reto-diciembre/soporte/'+id+'/1/adjunto"'));assert.match(bubble,/alt="Imagen adjunta a la consulta"/);assert.match(bubble,/referrerPolicy="no-referrer"/);assert.doesNotMatch(bubble,/storage|https:\/\/|data:/)
 const panel=renderToStaticMarkup(React.createElement(presentacion.ConversacionMensajes,{conversacion:{...admin,mensajes:[attached]},admin:true,ocupado:false,alCargarAnteriores(){}}))
 assert.match(panel,new RegExp('src="/api/admin/notificaciones/consultas/'+id+'/1/adjunto"'))
})
test('student can send an image alone; multipart exact fields, retained attachment/ID after failure, new bubble on confirmation',async()=>{
 const h=harness('src/app/reto-diciembre/ayuda/AyudaReto.tsx'),calls=[];let attempt=0,thread=null
 const original=global.fetch,archivo=png()
 global.fetch=async(url,opts)=>{calls.push({url,opts});assert.equal(url,'/api/reto-diciembre/soporte')
  if(opts.method==='GET')return response(own(thread))
  assert.ok(opts.body instanceof FormData);assert.equal(opts.headers,undefined)
  assert.deepEqual([...opts.body.keys()],['payload','adjunto']);const body=JSON.parse(opts.body.get('payload'));assert.deepEqual(Object.keys(body).sort(),['accion','requestId','texto']);assert.equal(body.texto,'')
  assert.equal(opts.body.get('adjunto').name,'captura.png')
  if(++attempt===1)return response({},503)
  thread={...conversation,mensajes:[{...msg(1,'alumna',''),adjunto:imagen}]};return response({ok:true})
 }
 try{
  h.render();h.effects[0]();await settle();let tree=h.render();assert.match(h.html(tree),/Adjuntar imagen/);assert.match(h.html(tree),/accept="image\/jpeg,image\/png,image\/webp"/)
  h.editor(tree).props.alEnviar();await settle();assert.equal(calls.length,1)
  h.editor(tree).props.alAdjuntar(archivo);tree=h.render();assert.match(h.html(tree),/captura.png/);assert.match(h.html(tree),/Quitar imagen/);h.editor(tree).props.alEnviar();await settle();tree=h.render()
  assert.equal(h.editor(tree).props.archivo,archivo);assert.match(h.html(tree),/No pudimos completar/);h.editor(tree).props.alEnviar();await settle();tree=h.render()
  const payloads=calls.filter(c=>c.opts.method==='POST').map(c=>JSON.parse(c.opts.body.get('payload')))
  assert.equal(payloads.length,2);assert.equal(payloads[0].requestId,payloads[1].requestId);assert.equal(h.editor(tree).props.archivo,null);assert.match(h.html(tree),/Abrir imagen/);assert.match(h.html(tree),/Mensaje enviado al equipo/)
 }finally{global.fetch=original}
})
test('Flor replies to one student with text + attachment; stale response preserves exact isolated draft until refreshed',async()=>{
 const h=harness('src/app/admin/notificaciones/consultas/ConsultasAdmin.tsx'),calls=[];let thread={...admin,sinLeer:0},attempt=0
 const original=global.fetch,archivo=png(),otro={...admin,id:other,nombre:'Segunda alumna'}
 const summaryOf=c=>{const {mensajes,hayMasAntiguos,...row}=c;return row}
 global.fetch=async(url,opts)=>{calls.push({url,opts})
  if(opts.method==='GET')return response(url.includes('?id=')?own(url.includes(other)?otro:thread):list([summaryOf(thread),summaryOf(otro)]))
  assert.ok(opts.body instanceof FormData);const b=JSON.parse(opts.body.get('payload'));assert.equal(b.id,id);assert.equal(b.texto,'Mirá esta captura');assert.equal(opts.body.get('adjunto').name,'captura.png')
  if(++attempt===1)return response({},409)
  thread={...thread,estado:'respondida',revision:2,ultimoSeq:2,mensajes:[...thread.mensajes,{...msg(2,'equipo',b.texto),adjunto:imagen}]};return response({ok:true})
 }
 try{
  h.render();h.effects[0]();await settle();let tree=h.render();h.button(tree,'Alumna de prueba').props.onClick();await settle();tree=h.render()
  h.editor(tree).props.alCambiar('Mirá esta captura');h.editor(tree).props.alAdjuntar(archivo);tree=h.render();h.editor(tree).props.alEnviar();await settle();tree=h.render()
  assert.equal(h.editor(tree).props.disabled,true);assert.equal(h.editor(tree).props.archivo,archivo);assert.equal(h.editor(tree).props.texto,'Mirá esta captura')
  h.button(tree,'Segunda alumna').props.onClick();await settle();tree=h.render();assert.equal(h.editor(tree).props.archivo,null);assert.equal(h.editor(tree).props.texto,'')
  h.button(tree,'Alumna de prueba').props.onClick();await settle();tree=h.render();assert.equal(h.editor(tree).props.archivo,archivo);assert.equal(h.editor(tree).props.texto,'Mirá esta captura')
  h.editor(tree).props.alEnviar();await settle();tree=h.render()
  const writes=calls.filter(c=>c.opts.method==='POST').map(c=>JSON.parse(c.opts.body.get('payload')))
  assert.equal(writes.length,2);assert.equal(writes[0].requestId,writes[1].requestId);assert.equal(h.editor(tree).props.archivo,null);assert.match(h.html(tree),/Abrir imagen/);assert.match(h.html(tree),/Mirá esta captura/)
 }finally{global.fetch=original}
})
test('revoked student access removes draft and private previews; malformed image can never send',async()=>{
 const h=harness('src/app/reto-diciembre/ayuda/AyudaReto.tsx'),calls=[];const original=global.fetch
 let deny=false
 global.fetch=async(url,opts)=>{calls.push({url,opts});return deny?response({},403):response(own({...conversation,mensajes:[{...msg(1),adjunto:imagen}]}))}
 try{
  h.render();h.effects[0]();await settle();let tree=h.render()
  h.editor(tree).props.alAdjuntar(new File(['x'],'bad.svg',{type:'image/svg+xml'}));h.editor(tree).props.alCambiar('hola');tree=h.render();h.editor(tree).props.alEnviar();await settle();assert.equal(calls.length,1)
  h.editor(tree).props.alAdjuntar(png());tree=h.render();assert.match(h.html(tree),/captura.png/)
  deny=true;h.button(tree,'Actualizar').props.onClick();await settle();tree=h.render();assert.equal(h.editor(tree),undefined);assert.doesNotMatch(h.html(tree),/captura.png|Abrir imagen/)
 }finally{global.fetch=original}
})
