/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),path=require('node:path')
function load(file,deps={}){
 const m={exports:{}},source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
 new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports)
 return m.exports.default
}
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
function rows(n,overrides={}){return{id:id(n),nombre:`Alumna ${n}`,email:`alumna${n}@example.invalid`,estado:'pendiente',confirmada:true,encuestaCompleta:true,cuentaActiva:true,...overrides}}
test('Flor distingue estados y bloquea aprobar mientras falte correo, encuesta o cuenta activa',()=>{
 const Comp=load('src/app/admin/reto-diciembre/RetoAdmin.tsx',{
  'next/navigation':{useRouter:()=>({refresh(){}})},
  './RetoUpload':{default:()=>null},'./RetoRegistroLink':{default:()=>null},'./RetoMensajeDiarioAdmin':{default:()=>null},'./RetoModulosAdmin':{default:()=>null},'./RetoWorkflowNav':{default:()=>null},'@/components/reto/RetoPremios':{RetoPremiosBadge:()=>null},
 })
 const markup=renderToStaticMarkup(React.createElement(Comp,{miembros:[rows(1),rows(2,{confirmada:false}),rows(3,{encuestaCompleta:false}),rows(4,{cuentaActiva:false}),rows(5,{encuestaCompleta:null}),rows(6,{estado:'aprobada'}),rows(7,{estado:'revocada'})],clases:[]}))
 assert.match(markup,/Socias Reto Diciembre/)
 assert.match(markup,/Por confirmar/);assert.match(markup,/Encuesta.*?Pendiente/);assert.match(markup,/No elegible/);assert.match(markup,/Sin comprobar/);assert.match(markup,/Retirar acceso/)
 assert.equal((markup.match(/disabled="">Aprobar<\/button>/g)||[]).length,4)
 assert.equal((markup.match(/>Aprobar<\/button>/g)||[]).length,5)
})
test('Invitación directa visible con URL oficial, copia explícita y destino de gestión',()=>{
 const Comp=load('src/app/admin/reto-diciembre/RetoRegistroLink.tsx')
 const markup=renderToStaticMarkup(React.createElement(Comp,{mostrarGestion:true}))
 assert.match(markup,/https:\/\/app\.sociasdigitales\.com\/registro\/reto-diciembre/)
 assert.match(markup,/Copiar enlace/);assert.match(markup,/Abrir enlace/);assert.match(markup,/href="\/admin\/reto-diciembre"/)
 assert.match(markup,/confirmar el correo y completar los pasos de inscripción/)
})
test('servidor entrega únicamente la identidad del miembro y completitud de encuesta, sin habilitar ante lecturas inciertas',async()=>{
 const members=[{usuaria_id:id(1),estado:'pendiente',perfil:{nombre:'Uno',estado:'activa',rol:'alumna'}},{usuaria_id:id(2),estado:'pendiente',perfil:{nombre:'Dos',estado:'pausada',rol:'alumna'}}]
 const deps=(error=false)=>({
  'next/navigation':{redirect(){throw Error('redirect')}},
  '@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:id(10)}})},
  '@/lib/reto-experience':{inscripcionGratuitaRetoGeneral:()=>false},'@/lib/reto-encuesta-access':{encuestaRetoHabilitada:()=>false,encuestaRetoPara:()=>false},
  '@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true,retoAprendizajeHabilitado:()=>false,claveVideoReto:()=>false},
  '@/lib/supabase/admin':{createAdminClient:()=>({
   from(table){
    const q={select(){return this},order(){return this},limit(){return Promise.resolve({data:table==='reto_diciembre_membresias'?members:[],error:null})},in(field,ids){assert.equal(table,'bienvenida_perfiles');assert.deepEqual(ids,members.map(m=>m.usuaria_id));return this},range(){return Promise.resolve(error?{error:{},data:null,count:null}:{data:[{usuaria_id:id(1),completado_at:'2026-11-30T00:00:00Z'}],count:1,error:null})}}
    return q
   },
   auth:{admin:{getUserById:async uid=>({data:{user:{id:uid,email:`a${uid}@example.invalid`,email_confirmed_at:uid===id(1)?'2026-11-30T00:00:00Z':null,is_anonymous:false,metadata:'no-serializar'}},error:null})}}
  })},
  '@/lib/test-accounts':{esCuentaPrueba:()=>false},'./RetoAdmin':{default:()=>null}
 })
 const page=load('src/app/admin/reto-diciembre/page.tsx',deps())
 const result=await page(),rows=result.props.miembros
 assert.equal(rows[0].confirmada,true);assert.equal(rows[0].encuestaCompleta,true);assert.equal(rows[0].cuentaActiva,true)
 assert.equal(rows[1].confirmada,false);assert.equal(rows[1].encuestaCompleta,false);assert.equal(rows[1].cuentaActiva,false)
 assert.ok(!JSON.stringify(rows).includes('no-serializar'))
 const failed=await load('src/app/admin/reto-diciembre/page.tsx',deps(true))()
 assert.ok(failed.props.miembros.every(m=>m.encuestaCompleta===null))
})
test('new Reto denies outdated manual approval; legacy approval and new revocation preserve correct RPC',async()=>{
 const target=id(1),legacy=id(2),calls=[],surveyReads=[]
 const routeSource=fs.readFileSync(path.resolve(__dirname,'..','src/app/api/admin/reto-diciembre/route.ts'),'utf8'),mod={exports:{}}
 const deps={'next/server':{NextResponse:Response},'@/lib/admin-auth':{autorizarAdmin:async()=>({user:{id:id(10)}})},'@/lib/supabase/admin':{createAdminClient:()=>({auth:{admin:{getUserById:async uid=>({data:{user:{id:uid,email_confirmed_at:'confirmed',is_anonymous:false}},error:null})}},rpc:async(name,args)=>{calls.push([name,args.p_usuaria_id]);return {data:args.p_estado,error:null}}})},'@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true,retoAprendizajeHabilitado:()=>false},'@/lib/class-management':{esUuid:x=>[target,legacy].includes(x)},'@/lib/reto-experience':{inscripcionGratuitaRetoGeneral:()=>false},'@/lib/reto-encuesta-access':{encuestaRetoPara:uid=>uid===target,leerCompletitudEncuestaReto:async(_db,uid)=>{surveyReads.push(uid);return'completa'}}}
 new Function('require','module','exports',ts.transpileModule(routeSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),mod,mod.exports)
 const send=(action,id)=>mod.exports.POST(new Request('https://example.invalid/api/admin/reto-diciembre',{method:'POST',body:JSON.stringify({action,id})}))
 assert.equal((await send('aprobar',target)).status,409);assert.deepEqual(calls,[]);assert.equal((await send('aprobar',legacy)).status,200);assert.equal((await send('revocar',target)).status,200)
 assert.deepEqual(surveyReads,[]);assert.deepEqual(calls,[['revisar_reto_diciembre',legacy],['revisar_reto_diciembre_con_encuesta_reto',target]])
})
