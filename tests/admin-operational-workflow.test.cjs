/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const root=path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const html=(C,props)=>renderToStaticMarkup(React.createElement(C,props))
const workflow='/admin/reto-diciembre'
test('home compacta gestión diaria y Programas centraliza las rutas e inscripciones oficiales',()=>{
 const comp=load('src/app/admin/AdminWorkflowOverview.tsx').default,h=html(comp,{retoHabilitado:true})
 for(const href of ['/admin/programas','/admin/solicitudes','/admin/alumnas']) assert.ok(h.includes('href="'+href+'"'),href)
 assert.equal((h.match(/href=/g)||[]).length,3);assert.doesNotMatch(h,/registro\/reto-diciembre|Copiar enlace/)
 const hub=load('src/app/admin/programas/AdminProgramas.tsx',{'@/lib/farmasi-registration':{RUTA_FARMASI:'/registro/farmasi',RUTA_REGISTRO_RETO_DICIEMBRE:'/registro/reto-diciembre'}}).default
 const p=html(hub,{retoHabilitado:true,encuestaRetoHabilitada:true,premiosRetoHabilitados:true})
 for(const href of ['/admin/invitar','/admin/solicitudes','/admin/alumnas','/admin/classroom','/admin/socias','/admin/desafio','/admin/solicitudes?tipo=desafio','/admin/solicitudes?tipo=farmasi','/admin/lanzamiento',workflow,'/admin/whop-single-code',workflow+'#inscripciones',workflow+'#clases',workflow+'/encuesta',workflow+'/ventas',workflow+'/premios','/admin/reto-catalogo']) {
  assert.ok(p.includes('href="'+href+'"'),href); assert.ok(fs.existsSync(path.join(root,'src/app'+href.split(/[?#]/)[0]+'/page.tsx')),href)
 }
 for(const link of ['/registro/socias','/registro/desafio','/registro/farmasi','/registro/reto-diciembre']) {assert.ok(p.includes('https://app.sociasdigitales.com'+link),link);assert.ok(fs.existsSync(path.join(root,'src/app'+link+'/page.tsx')))}
 for(const title of ['Socias Digitales','Desafío Socias','Farmasi','Reto Diciembre']) assert.ok(p.includes(title))
 assert.equal((p.match(/Copiar enlace<\/button>/g)||[]).length,4)
 const apagado=html(hub,{retoHabilitado:false,encuestaRetoHabilitada:false,premiosRetoHabilitados:false});assert.match(apagado,/Edición no habilitada/);assert.doesNotMatch(apagado,/https:\/\/app.sociasdigitales.com\/registro\/reto-diciembre|href="\/admin\/reto-diciembre\/encuesta"|href="\/admin\/reto-diciembre\/premios"/)
 const sinDetalles=html(hub,{retoHabilitado:true,encuestaRetoHabilitada:false,premiosRetoHabilitados:false});assert.doesNotMatch(sinDetalles,/href="\/admin\/reto-diciembre\/(encuesta|premios)"/)
 const dashboard=read('src/app/admin/AdminDashboard.tsx');assert.match(dashboard,/<details[^>]*>[\s\S]*?Edición rápida de alumnas[\s\S]*?id="acceso-actividad"/);assert.match(dashboard,/guardarFicha/);assert.match(dashboard,/stats\.solicitudesRetoHabilitada && <RetoPremiosBadge soloPendientes/)
})
test('copiar desde Programas usa el enlace oficial completo y nunca afirma copia cuando falla',async()=>{
 const camb=[];const hub=load('src/app/admin/programas/AdminProgramas.tsx',{react:{useState:ini=>[ini,next=>camb.push(next)]},'@/lib/farmasi-registration':{RUTA_FARMASI:'/registro/farmasi',RUTA_REGISTRO_RETO_DICIEMBRE:'/registro/reto-diciembre'}}).default
 const btn=[];function walk(el){if(Array.isArray(el)){el.forEach(walk);return}if(!el?.props)return;if(el.type==='button')btn.push(el);walk(el.props.children)}
 walk(hub({retoHabilitado:true,encuestaRetoHabilitada:true,premiosRetoHabilitados:true}))
 const copied=[], original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 try {
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async value=>copied.push(value)}}})
  for(const b of btn){await b.props.onClick();await Promise.resolve()}
  assert.deepEqual(copied,['socias','desafio','farmasi','reto-diciembre'].map(path=>'https://app.sociasdigitales.com/registro/'+path));assert.deepEqual(camb.filter(Boolean).map(c=>c.estado),['ok','ok','ok','ok'])
  globalThis.navigator.clipboard.writeText=async()=>{throw Error('denied')};await btn.at(-1).props.onClick();await Promise.resolve();assert.deepEqual(camb.at(-1),{id:'reto',estado:'error'})
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator}
})
test('Programas exige administrador y conserva flags de publicación de cada edición',async()=>{
 const prevBusiness=process.env.SOCIAS_RETO_BUSINESS_ENABLED, prevSchema=process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY
 const loadPage=auth=>load('src/app/admin/programas/page.tsx',{'next/navigation':{redirect:p=>{throw new Error(p)}},'@/lib/admin-auth':{autorizarAdmin:async()=>auth},'@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true},'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false},'./AdminProgramas':{default:()=>null}}).default
 try {
  await assert.rejects(loadPage({error:{status:401}})(),/login/);await assert.rejects(loadPage({error:{status:403}})(),/perfil/);await assert.rejects(loadPage({user:{is_anonymous:true}})(),/login/)
  process.env.SOCIAS_RETO_BUSINESS_ENABLED='true';process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='false';const page=loadPage({user:{id:'fixture'}});let p=await page();assert.equal(p.props.retoHabilitado,true);assert.equal(p.props.encuestaRetoHabilitada,false);assert.equal(p.props.premiosRetoHabilitados,false)
  process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY='true';p=await page();assert.equal(p.props.premiosRetoHabilitados,true)
 }finally{if(prevBusiness===undefined)delete process.env.SOCIAS_RETO_BUSINESS_ENABLED;else process.env.SOCIAS_RETO_BUSINESS_ENABLED=prevBusiness;if(prevSchema===undefined)delete process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY;else process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY=prevSchema}
})
test('new Reto ongoing state never offers obsolete manual approval; legacy and test filtering remain',()=>{
 const comp=load('src/app/admin/reto-diciembre/RetoAdmin.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})},'./RetoRegistroLink':{default:()=>null},'./RetoUpload':{default:()=>null},'./RetoMensajeDiarioAdmin':{default:()=>null},'./RetoModulosAdmin':{default:()=>null},'./RetoWorkflowNav':load('src/app/admin/reto-diciembre/RetoWorkflowNav.tsx'),'@/components/reto/RetoPremios':{RetoPremiosBadge:()=>null}}).default
 const row=(id,other={})=>({id:String(id),nombre:'Cuenta '+id,email:'cuenta'+id+'@example.invalid',estado:'pendiente',confirmada:true,encuestaCompleta:true,cuentaActiva:true,...other})
 const h=html(comp,{miembros:[row(1),row(2,{flujoWhop:true,whopEstado:'pendiente'}),row(3,{flujoWhop:true,whopEstado:null}),row(4,{esPrueba:true}),row(5,{flujoWhop:true,estado:'aprobada',whopEstado:'revisada'})],clases:[],encuestaRetoActiva:true})
 assert.equal((h.match(/>Aprobar<\/button>/g)||[]).length,1);assert.match(h,/No hace falta aprobar el Reto por separado/);assert.match(h,/No pudimos comprobar el estado/);assert.match(h,/Vinculación registrada/);assert.match(h,/Retirar acceso/);assert.doesNotMatch(h,/cuenta4@example.invalid/);assert.match(h,/Mostrar cuentas de prueba/)
 for(const href of ['#inscripciones','#clases','/admin/whop-single-code',workflow+'/encuesta',workflow+'/ventas','/admin/reto-catalogo'])assert.ok(h.includes('href="'+href+'"'))
 assert.match(h,/id="inscripciones"/);assert.match(h,/id="clases"/)
 const libre=html(comp,{inscripcionLibre:true,miembros:[row(2,{flujoWhop:true,whopEstado:'pendiente'}),row(3,{flujoWhop:true,confirmada:false,whopEstado:'sin_vincular'})],clases:[],encuestaRetoActiva:true});assert.match(libre,/Inscripción confirmada/);assert.match(libre,/Afiliación pendiente/);assert.match(libre,/Inscripción por completar o comprobar/);assert.doesNotMatch(libre,/>Aprobar<\/button>|Inscripción aprobada/)
})
test('one-step new flow replaces old approve in unified request and preserves legacy confirmation',()=>{
 const rules=load('src/lib/admin-solicitudes.ts'),comp=load('src/app/admin/solicitudes/AprobarSolicitud.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})},'@/lib/admin-solicitudes':rules}).default
 const row={id:'00000000-0000-4000-8000-000000000001',nombre:'Alumna',fecha:'2026-12-02',preparacion:{cuentaActiva:true,correoConfirmado:true,encuestaCompleta:true}}
 const newRow={...row,preparacion:{...row.preparacion,flujoWhop:true}}
 assert.equal(rules.listaParaAprobar('reto-diciembre',newRow.preparacion),false)
 const h=html(comp,{fila:newRow});assert.match(h,/href="\/admin\/whop-single-code"/);assert.doesNotMatch(h,/>Aprobar Reto Diciembre<\/button>/)
 assert.match(html(comp,{fila:row}),/>Aprobar Reto Diciembre<\/button>/)
 assert.doesNotMatch(html(comp,{fila:{...row,preparacion:{...row.preparacion,flujoWhop:null}}}),/>Aprobar Reto Diciembre<\/button>/)
})
test('invitation page puts official registration URLs before request roster, and no obsolete approval copy',()=>{
 const source=read('src/app/admin/invitar/InvitarCliente.tsx'),reg=read('src/app/admin/reto-diciembre/RetoRegistroLink.tsx')
 assert.ok(source.indexOf('<RetoRegistroLink mostrarGestion/>')<source.indexOf('<FarmasiSolicitudes solicitudes={solicitudes}'))
 assert.ok(source.indexOf('<InvitationLinks />')<source.indexOf('<FarmasiSolicitudes solicitudes={solicitudes}'))
 assert.match(reg,/confirmar el correo y completar los pasos de inscripción/);assert.doesNotMatch(reg,/queda pendiente de aprobación/)
})
test('admin roster only reads enrollment owners and projects status without provider identifiers; errors stay unknown',async()=>{
 const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002']
 const members=ids.map((id,i)=>({usuaria_id:id,estado:'pendiente',perfil:{nombre:'Cuenta '+i,rol:'alumna',estado:'activa'}}))
 const prev=process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY;process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY='true'
 try{
  for(const invalid of [false,true]){
   const selected=[]
   const Page=load('src/app/admin/reto-diciembre/page.tsx',{'next/navigation':{redirect(){throw Error('redirect')}},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:'admin'}})},'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>true,encuestaRetoPara:()=>true,leerCompletitudEncuestaReto:async()=>'completa'},'@/lib/reto-experience':{inscripcionGratuitaRetoGeneral:()=>true},'@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true,retoAprendizajeHabilitado:()=>false,claveVideoReto:()=>false},'@/lib/test-accounts':{esCuentaPrueba:x=>x===ids[1]},'@/lib/supabase/admin':{createAdminClient:()=>({
    from(t){const q={select(fields){selected.push([t,fields]);return q},order(){return q},limit(){return Promise.resolve({data:t==='reto_diciembre_membresias'?members:[],error:null})},in(k,v){assert.equal(k,'owner_id');assert.deepEqual(v,ids);return q},range(){return Promise.resolve({data:[{owner_id:invalid?'unlisted':ids[0],state:'pendiente',whop_user_id:'private-provider-field'}],count:1,error:null})}};return q},
    auth:{admin:{getUserById:async id=>({data:{user:{id,email:'fixture@example.invalid',email_confirmed_at:'fixture'}}})}}})},'./RetoAdmin':{default:()=>null}}).default
   const r=await Page(),rows=r.props.miembros
   assert.equal(rows[0].whopEstado,invalid?null:'pendiente');assert.equal(rows[1].whopEstado,invalid?null:'sin_vincular');assert.equal(rows[1].esPrueba,true)
   assert.ok(selected.some(([t,f])=>t==='whop_single_affiliate_connections'&&f==='owner_id,state'));assert.doesNotMatch(JSON.stringify(rows),/private-provider-field/)
  }
 }finally{if(prev===undefined)delete process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY;else process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY=prev}
})
