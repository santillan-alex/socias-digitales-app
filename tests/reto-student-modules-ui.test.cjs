/* eslint-disable @typescript-eslint/no-require-imports */
// Synthetic SSR fixtures only, without a user, real private assets or network.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const styles=new Proxy({},{get:(_,key)=>String(key)})
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
function tag(name,omit=[]){return({children,...props})=>{for(const key of omit)delete props[key];return React.createElement(name,props,children)}}
let selected=3
const tabs=load('src/app/reto-diciembre/RetoClassroomTabs.tsx',{'./RetoClassroom.module.css':{default:styles},react:{...React,useEffect:()=>{},useState:initial=>[selected??initial,()=>{}],useRef:()=>({current:[]})}})
const sequence=load('src/lib/reto-class-sequence.ts')
const Classroom=load('src/app/reto-diciembre/RetoClassroom.tsx',{
 '@/components/reto/RetoPrizeProgress':load('src/components/reto/RetoPrizeProgress.tsx',{'@/app/reto-diciembre/RetoClassroom.module.css':{default:styles}}),
 'next/link':{default:tag('a',['prefetch'])},'next/image':{default:tag('img',['priority'])},
 './RetoClassroomTabs':tabs,'./RetoClassroom.module.css':{default:styles},'./RetoVideo':{default:({id,registro,completada})=>React.createElement('div',{'data-private-player':id,'data-registro':String(registro===true),'data-completada':String(completada===true)},'Reproductor autorizado')},
 '@/lib/reto-class-sequence':sequence,'@/lib/catalogo-personal':{aliasCatalogoPersonal:()=>true},'@/lib/reto-whatsapp-group-server':{grupoWhatsAppRetoValido:()=>null},
 '@/components/reto/RetoRedesDeferred':{default:()=>null},'@/components/reto/RetoNegocioDashboard':{default:()=>null,RetoCopiarCatalogo:()=>null},'@/components/reto/RetoMensajeDiarioRefresh':{default:()=>null},'@/components/reto/RetoAvatarNegocio':{default:({avatar,nombre})=>React.createElement('span',{'data-avatar-mock':avatar??'',title:nombre},avatar?'Cambiar foto':'Subir foto')}
}).default
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const bootcamp={id:a,titulo:'Bootcamp',descripcion:'Aprendé a vender',orden:1,acceso:'secuencial',revision:1}
const tools={id:b,titulo:'Herramientas para el negocio',descripcion:'Consultá lo que necesites',orden:2,acceso:'libre',revision:1}
const another={id:c,titulo:'Otro módulo',descripcion:'',orden:3,acceso:'secuencial',revision:1}
const lesson=(id,modulo,orden,titulo,completada=false)=>({id,moduloId:modulo.id,moduloAcceso:modulo.acceso,orden,titulo,descripcion:'Contenido de muestra',activo:true,tipo:'clase',completada})
const boot1=lesson('boot-1',bootcamp,1,'Bootcamp uno'),boot2=lesson('boot-2',bootcamp,2,'Bootcamp dos'),boot3=lesson('boot-3',bootcamp,3,'Bootcamp tres')
const ship=lesson('shipping',tools,1,'Envíos'),ship2=lesson('tool2',tools,2,'Cómo organizar envíos')
const welcome={id:'welcome',titulo:'Bienvenida privada',orden:0,descripcion:'',activo:true,tipo:'bienvenida',completada:false,moduloId:null}
const base={clases:[boot1,ship],modulos:[tools,bootcamp],error:false,mostrarUpgrade:false,registroProgreso:true,secuencia:true,onboarding:{estado:'activa'},bienvenida:welcome}
function html(props={},step=3){selected=step;try{return render(React.createElement(Classroom,{...base,...props}))}finally{selected=3}}
const count=(s,m)=>(s.match(m)||[]).length
test('show real ordered modules, empty Bootcamp visible without fictitious lessons, tools open and welcome excluded',()=>{
 const h=html({clases:[welcome,ship,{...boot1,activo:false},{...welcome,id:'second-welcome'}]})
 assert.ok(h.indexOf('data-reto-modulo="'+a+'"')<h.indexOf('data-reto-modulo="'+b+'"'))
 assert.match(h,/Módulo 01/);assert.match(h,/Módulo 02/);assert.match(h,/Próximamente · Todavía no hay clases publicadas/);assert.match(h,/Acceso libre/);assert.match(h,/Herramientas para el negocio/)
 assert.match(h,new RegExp('data-reto-modulo="'+b+'"[^>]*open=""'));assert.doesNotMatch(h,new RegExp('data-reto-modulo="'+a+'"[^>]*open=""'))
 assert.match(h,/data-private-player="shipping" data-registro="true"/);assert.equal(count(h,/data-private-player=/g),1)
 assert.doesNotMatch(h,/Bienvenida privada|Bootcamp uno|second-welcome/);assert.match(h,/Progreso de Herramientas para el negocio[^>]*max="1" value="0"/)
})
test('sequencing is per actual module, libre independent, progress counts exact and completed class revisitable',()=>{
 const thirdModule=lesson('third-module',another,1,'Primera clase independiente')
 const h=html({clases:[boot3,boot2,boot1,ship2,ship,thirdModule],modulos:[another,tools,bootcamp]})
 for(const id of ['boot-1','shipping','tool2','third-module'])assert.match(h,new RegExp('data-private-player="'+id+'"'))
 for(const id of ['boot-2','boot-3'])assert.doesNotMatch(h,new RegExp('data-private-player="'+id+'"'))
 assert.ok(h.indexOf('Bootcamp uno')<h.indexOf('Bootcamp dos'));assert.ok(h.indexOf('Bootcamp dos')<h.indexOf('Bootcamp tres'))
 assert.match(h,/Progreso de Bootcamp[^>]*max="3" value="0"/)
 const h2=html({clases:[{...boot1,completada:true},boot2,boot3,ship,ship2]})
 assert.match(h2,/data-private-player="boot-1" data-registro="true" data-completada="true"/)
 assert.match(h2,/data-private-player="boot-2"/);assert.doesNotMatch(h2,/data-private-player="boot-3"/)
 assert.match(h2,/Progreso de Bootcamp[^>]*max="3" value="1"/)
})
test('unknown progress does not expose sequential players or pretend zero, free module stays independently accessible',()=>{
 const h=html({clases:[{...boot1,completada:undefined},boot2,ship,ship2],registroProgreso:true})
 assert.match(h,/No pudimos comprobar tu avance en este módulo/)
 assert.doesNotMatch(h,/data-private-player="boot-|<progress/)
 for(const id of ['shipping','tool2'])assert.match(h,new RegExp('data-private-player="'+id+'" data-registro="false" data-completada="false"'))
})
test('unverified affiliation leaves module contents and players unmounted on every tab',()=>{
 for(const estado of ['sin_conectar','pendiente','verificando','error'])for(let paso=0;paso<5;paso++){
  const h=html({onboarding:{estado}},paso)
  assert.doesNotMatch(h,/data-reto-modulo=|Herramientas para el negocio|Aprendé a vender|Bootcamp uno|Envíos|data-private-player="boot|data-private-player="shipping/)
  if(paso===3)assert.match(h,/Conectá tu afiliación para habilitar las clases/)
 }
})
test('missing/failed modules are fail-closed; unassigned or mismatched lessons hidden from otherwise valid groups',()=>{
 for(const props of [{modulos:null},{modulos:[bootcamp,tools],error:true},{clases:null}]){
  const h=html(props);assert.match(h,/No pudimos cargar los módulos/);assert.doesNotMatch(h,/data-reto-modulo=|data-private-player=|Todavía no hay módulos publicados/)
 }
 const unmatched={...boot1,id:'unknown',moduloId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',titulo:'Orphan content'}
 const mismatched={...ship,id:'mismatch',moduloAcceso:'secuencial',titulo:'Mismatched content'}
 const noModule={...boot1,id:'without',moduloId:null,titulo:'No group content'}
 const h=html({clases:[unmatched,mismatched,noModule,ship]})
 assert.match(h,/No pudimos organizar algunas clases/);assert.match(h,/data-private-player="shipping"/)
 assert.doesNotMatch(h,/Orphan content|Mismatched content|No group content|data-private-player="unknown"|data-private-player="without"|data-private-player="mismatch"/)
 const noGroups=html({clases:[],modulos:[]});assert.match(noGroups,/Todavía no hay módulos publicados/);assert.doesNotMatch(noGroups,/Bootcamp|data-private-player=/)
})
test('module design has native keyboard operable details, color separation, valid compact grid, reduced motion and no horizontal masking',()=>{
 const css=read('src/app/reto-diciembre/RetoClassroom.module.css'),h=html()
 assert.equal(count(h,/<details[^>]*data-reto-modulo=/g),2);assert.equal(count(h,/<summary class="moduloSummary">/g),2)
 assert.match(css,/\.moduloLibre \.moduloSummary\{background:linear-gradient/)
 assert.match(css,/\.moduloSummary:focus-visible/);assert.match(css,/max-width:680px[^]*\.moduloLecciones\{grid-template-columns:minmax\(0,1fr\)/)
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)/);assert.doesNotMatch(css,/overflow-x\s*:\s*hidden/)
})
