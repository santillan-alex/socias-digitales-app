/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict'), test = require('node:test'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const read = file => fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
function load(file, deps) {
  const mod={exports:{}}
  new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name => name in deps ? deps[name] : require(name),mod,mod.exports)
  return mod.exports
}
const placeholder=()=>null
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
const turn=()=>new Promise(r=>setImmediate(r))
const group=(total=0)=>({estado:'lista',total,filas:[]})
function adminFixture(file='src/app/admin/page.tsx', {role='admin', empty=false, identityError=false, barrier, delay=0}={}) {
  const calls=[]
  const pause=async name=>{calls.push(name); if(barrier) await barrier.promise; if(delay)await new Promise(r=>setTimeout(r,delay))}
  const user={id:'admin-fixture'}
  const profile={id:'alumna-fixture',rol:'alumna',nombre:'Alumna ficticia',estado:'activa',tipo_usuario:'gratuito',created_at:'2026-12-01'}
  const supabase={auth:{getUser:async()=>({data:{user}})},from:table=>{
    const q={select:()=>q,eq:()=>q,not:()=>q,order:()=>q,or:()=>q,gte:()=>q,single:async()=>({data:{rol:role}}),then:resolve=>Promise.resolve({data:table==='perfiles'?(empty?[]:[profile]):table==='pagos'?[{monto:10}]:[{comision:2}],error:null}).then(resolve)};return q
  }}
  const Page=load(file,{
    '@/lib/supabase/server':{createClient:async()=>supabase},'next/navigation':{redirect:url=>{throw Error('redirect '+url)}},
    './AdminDashboard':{default:placeholder},'./AdminRecovery':{default:placeholder},'@/components/RankingGeneral':{RankingGeneralFlor:placeholder},
    '@/lib/test-accounts':{FILTRO_CUENTAS_PRUEBA:'(test)',esCuentaPrueba:()=>false},
    '@/lib/supabase/admin':{createAdminClient:()=>({}),isAdminSupabaseConfigured:()=>true},
    '@/lib/admin-team':{identidadesDeCuentas:async(_client,ids)=>{assert.deepEqual(ids,[profile.id]);await pause('directory');if(identityError)throw Error('fixture');return new Map([[profile.id,{email:'example@test.invalid',email_confirmado:true,cuenta_encontrada:true}]])}},
    '@/lib/admin-student-directory-server':{leerSolicitudesFarmasi:async(auth,ids)=>{assert.equal(auth.userId,user.id);assert.deepEqual(ids,empty?[]:[profile.id]);await pause('farmasi');return new Set(ids)}},
    '@/lib/admin-solicitudes-server':{leerSolicitudesUnificadas:async(auth,filtro,pagina,contadores)=>{assert.equal(auth.user,user);assert.deepEqual([filtro,pagina,contadores],['todas',1,true]);await pause('inbox');return {farmasi:group(1),'reto-diciembre':group(2),desafio:group(3)}}},
    '@/lib/admin-solicitudes':{totalSolicitudes:()=>6}
  }).default
  return {Page,calls}
}
test('three authorized admin independent readers start before any settles',async()=>{
  const barrier=gate(), f=adminFixture(undefined,{barrier}), result=f.Page()
  await turn();assert.deepEqual(f.calls.sort(),['directory','farmasi','inbox']);barrier.resolve()
  const page=await result;assert.equal(page.props.alumnas[0].email_confirmado,true);assert.equal(page.props.stats.solicitudesTotal,6);assert.equal(page.props.alumnas[0].socias_farmasi_pendiente,true)
})
test('non-admin starts none of the parallel reads',async()=>{
  const f=adminFixture(undefined,{role:'alumna'});await assert.rejects(f.Page(),/redirect \/perfil/);assert.deepEqual(f.calls,[])
})
test('directory failure retains unknown identity, counts and existing Farmasi data',async()=>{
  const f=adminFixture(undefined,{identityError:true}),page=await f.Page()
  assert.equal(page.props.errorDirectorio,true);assert.equal(page.props.alumnas[0].email_confirmado,null);assert.equal(page.props.alumnas[0].socias_farmasi_pendiente,true);assert.equal(page.props.stats.solicitudesTotal,6)
})
test('empty authorized list does not start the directory lookup',async()=>{
  const f=adminFixture(undefined,{empty:true}),page=await f.Page()
  assert.deepEqual(page.props.alumnas,[]);assert.deepEqual(f.calls.sort(),['farmasi','inbox'])
})

function studentFixture(file='src/app/inicio/page.tsx',{barrier,barrier2,delay=0,role='alumna',active=true,baseReto=false,member=null,agendaError=false,farmasiError=false,gratis=false}={}) {
  const calls=[], pause=async(name)=>{calls.push(name);if(barrier&&['permission','reto'].includes(name))await barrier.promise;if(barrier2&&!['permission','reto'].includes(name))await barrier2.promise;if(delay)await new Promise(r=>setTimeout(r,delay))}
  const user={id:'student-fixture'},profile={rol:role,tipo_usuario:gratis?'gratuito':'socia',estado:active?'activa':'pausada',nombre:'Socia Ficticia',socias_farmaci_habilitada:false,desafio_socias_habilitada:false}
  const supabase={auth:{getUser:async()=>({data:{user}})},from:table=>{const q={select:()=>q,eq:(_k,id)=>{assert.equal(id,user.id);return q},maybeSingle:async()=>{
    if(table==='perfiles')return {data:profile,error:null}
    if(table==='reto_diciembre_membresias'){await pause('reto');return {data:member?{estado:member}:null,error:null}}
    if(table==='solicitudes_socias_farmasi'){await pause('farmasi');return {data:null,error:farmasiError?{}:null}}
    throw Error('unexpected table '+table)
  }};return q}}
  const permit=async()=>{await pause('permission');return {permitido:false,error:false}}
  const deps={'next/link':{default:placeholder},'next/navigation':{redirect:url=>{throw Error('redirect '+url)}},'@/lib/supabase/server':{createClient:async()=>supabase},'@/lib/farmasi-registration':{RUTA_AULA_FARMASI:'/farmasi',RUTA_FARMASI:'/farmasi',RUTA_RETO_DICIEMBRE:'/reto-diciembre'},'@/lib/class-access':{tieneAccesoFarmaci:()=>false},'@/lib/class-catalog':{leerCatalogoClases:async()=>{calls.push('catalog');return []}},'@/lib/unread-notices':{leerAvisosSinLeer:async()=>{await pause('notices');return {cantidad:0}}},'@/lib/results-server':{permisoResultados:permit},'@/lib/metrics-server':{permisoMetricas:permit},'@/lib/my-day-server':{permisoMiDia:permit},'@/lib/achievements':{puedeVerLogros:()=>false},'@/lib/agenda-access-server':{leerAgendaParaPerfil:async(_client,u,p)=>{assert.equal(u,user);assert.equal(p,profile);await pause('agenda');if(agendaError)throw Error('fixture');return {habilitada:true,hitos:[{id:'hito-fixture'}]}}},'@/lib/home-access':{accesoInicio:()=>({nivel:gratis?'gratuito':'socia',formacion:!gratis,farmasi:false,gratuito:gratis,etiqueta:'Fixture'})},'@/lib/metrics':{fechaArgentina:()=> '2026-12-02'},'@/lib/community':{puedeUsarComunidad:()=>false},'@/lib/affiliate-access-server':{leerAccesoAfiliadas:async()=>({habilitada:false,error:false})},'@/lib/reto-catalogo-server':{obtenerUrlCompartirCatalogoReto:()=>'',pilotoRetoHabilitado:()=>false},'@/lib/reto-diciembre-server':{retoDiciembreHabilitado:()=>true},'@/lib/reto-diciembre-segment':{esPerfilBaseReto:()=>baseReto,esMembresiaReto:estado=>estado==='aprobada'}}
  // Component render is not part of the timing measurement; preserve actual page orchestration and result props.
  for(const n of ['./ProximaClase','@/components/ArrowIcon','@/components/StudentShellFrame','@/components/MiCatalogoPersonalLink','@/components/LockedModules','@/components/FreeStart','./CampusFormation','./PersonalCalendar','./FarmasiHome'])deps[n]={default:placeholder}
  Object.assign(deps,{'@/components/RankingGeneral':{RankingGeneralAlumna:placeholder},'@/components/UnreadNotices':{UnreadNoticeLink:placeholder},'@/components/HomeCampus':{HomeCampusLoading:placeholder},'@/components/HomeCalendar':{HomeCalendarLoading:placeholder},'@/components/reto-catalogo/RetoCatalogoCompartido':{CompartirCatalogoReto:placeholder},'@/components/FarmasiHomeSummary':{FarmasiHomeLoading:placeholder}})
  const Page=load(file,deps).default
  return {Page:()=>Page({searchParams:Promise.resolve({})}),calls}
}
test('student parallelizes Reto verification with permissions, then independent notice/Farmasi/agenda reads',async()=>{
  const barrier=gate(),barrier2=gate(),f=studentFixture(undefined,{barrier,barrier2}),result=f.Page()
  await turn();assert.deepEqual(f.calls.sort(),['permission','permission','permission','reto']);barrier.resolve()
  await turn();assert.deepEqual(f.calls.sort(),['agenda','farmasi','notices','permission','permission','permission','reto']);barrier2.resolve()
  const page=await result;assert.equal(page.props.datos.hitos[0].id,'hito-fixture')
})
test('Reto redirect still prevents dashboard notices, Farmasi and agenda reads',async()=>{
 const f=studentFixture(undefined,{baseReto:true,member:'aprobada'})
 await assert.rejects(f.Page(),/redirect \/reto-diciembre/);assert.deepEqual(f.calls.sort(),['permission','permission','permission','reto'])
})
test('agenda failure remains explicit and emits no invented events; unknown Farmasi never loads free classes',async()=>{
 const f=studentFixture(undefined,{agendaError:true,gratis:true,farmasiError:true}),page=await f.Page()
 assert.equal(page.props.datos.errorAgenda,true);assert.deepEqual(page.props.datos.hitos,[]);assert.ok(!f.calls.includes('catalog'))
})
