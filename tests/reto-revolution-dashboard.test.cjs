/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
const source=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.tsx'),'utf8')
const styles=new Proxy({},{get:(_,key)=>String(key)})
function tag(name,omit=[]){return({children,...props})=>{for(const key of omit)delete props[key];return React.createElement(name,props,children)}}
function loadPure(relative,deps={}){
 const m={exports:{}};const src=fs.readFileSync(path.join(__dirname,'../src',relative),'utf8')
 new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>deps[name]??require(name),m,m.exports)
 return m.exports
}
const sequence=loadPure('lib/reto-class-sequence.ts'),catalog=loadPure('lib/catalogo-personal.ts',{'./reto-catalogo':{},'./test-accounts':{}})
let selected,changed,focused,scrolled
const tabs=loadPure('app/reto-diciembre/RetoClassroomTabs.tsx',{'./RetoClassroom.module.css':{default:styles},react:{...React,useEffect:()=>{},useState:initial=>[selected??initial,n=>{changed=n}],useRef:()=>({current:Array.from({length:5},(_,i)=>({focus(){focused=i},scrollIntoView(opts){assert.equal(opts.inline,'start');scrolled=i}}))})}})
const whatsapp=loadPure('lib/reto-whatsapp-group-server.ts',{'server-only':{}})
const dashboardData=loadPure('lib/reto-negocio-dashboard-ui.ts'),personal=loadPure('lib/reto-agenda-personal-ui.ts',{'./reto-negocio-dashboard-ui':dashboardData}),calendar=loadPure('components/reto/RetoCalendarioNegocio.tsx',{'@/lib/reto-negocio-dashboard-ui':dashboardData,'@/lib/reto-agenda-personal-ui':personal,'./RetoAgendaPersonal.module.css':{default:styles},'./RetoNegocioDashboard.module.css':{default:styles}}),dashboard=loadPure('components/reto/RetoNegocioDashboard.tsx',{'@/lib/reto-negocio-dashboard-ui':dashboardData,'./RetoCalendarioNegocio':calendar,'./RetoNegocioDashboard.module.css':{default:styles}})
const mocks={'@/components/reto/RetoPrizeProgress':loadPure('components/reto/RetoPrizeProgress.tsx',{'@/app/reto-diciembre/RetoClassroom.module.css':{default:styles}}),'@/components/reto/RetoMensajeDiarioRefresh':{default:()=>null},'@/components/reto/RetoAvatarNegocio':{default:({avatar,nombre})=>React.createElement('span',{'data-avatar-mock':avatar??'',title:nombre},avatar?'Cambiar foto':'Subir foto')},'@/components/reto/RetoNegocioDashboard':dashboard,'@/lib/reto-whatsapp-group-server':whatsapp,'@/components/reto/RetoRedesDeferred':{default:()=>React.createElement('div',{'data-redes':'own',id:'para-redes-reto'},'Para redes.')},'@/lib/reto-class-sequence':sequence,'@/lib/catalogo-personal':catalog,'next/link':{default:tag('a',['prefetch'])},'next/image':{default:tag('img',['priority'])},'./RetoClassroomTabs':tabs,'./RetoClassroom.module.css':{default:styles},'./RetoVideo':{default:({id,registro,completada})=>React.createElement('div',{'data-private-player':id,'data-registro':String(registro===true),'data-completada':String(completada===true)},'Reproductor autorizado')}}
const mod={exports:{}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>mocks[name]??require(name),mod,mod.exports)
const Classroom=mod.exports.default
const clase={id:'clase_fixture',titulo:'Una clase del Reto',descripcion:'Contenido de esta edición',orden:1,activo:true}
const base={clases:[clase],error:false,mostrarUpgrade:true}
const html=(props,step)=>{selected=step;try{return render(React.createElement(Classroom,{...base,...props}))}finally{selected=undefined}}
const connected={onboarding:{estado:'activa'}}

test('default Bienvenida and five accessible tabs while unverified; locked modules show no data or protected players',()=>{
 const props={negocio:{facturacionUSD:900,comisionUSD:40,puntos:900},ranking:React.createElement('div',null,'Clasificación privada'),ventas:React.createElement('div',null,'Ventas privadas'),premios:React.createElement('div',null,'Premios privados')}
 const result=html(props)
 assert.match(result,/role="tablist"/);assert.match(result,/Estás en el paso 1 de 5/);assert.match(result,/id="reto-tab-01" role="tab" aria-controls="reto-panel-01" aria-selected="true" tabindex="0"/)
 assert.equal((result.match(/role="tab"/g)||[]).length,5);assert.equal((result.match(/role="tabpanel"/g)||[]).length,5)
 assert.equal((result.match(/aria-selected="false"/g)||[]).length,4);assert.doesNotMatch(result,/disabled=""/)
 assert.match(result,/El video de bienvenida todavía no está disponible/)
 assert.match(result,/id="bienvenida-reto"/);assert.doesNotMatch(result,/id="afiliacion-paso"|id="grupo-whatsapp-reto"|id="clases-reto"|id="mi-negocio-reto"/)
 for(let step=0;step<5;step++){
  const view=html(props,step)
  assert.doesNotMatch(view,/data-private-player|Clasificación privada|Ventas privadas|Premios privados|\$\s*900|\$\s*40|Contenido de esta edición|Una clase del Reto|clase_fixture|Kit de cocina|id="comunidad-reto"|data-redes=|socias-siguiente/)
  const count=(view.match(/id="(?:bienvenida-reto|afiliacion-paso|grupo-whatsapp-reto|clases-reto|mi-negocio-reto)"/g)||[]).length
  assert.equal(count,1)
  assert.match(view,new RegExp('Estás en el paso '+(step+1)+' de 5'))
  if(step>=3)assert.match(view,/Ir a mi afiliación/);else assert.doesNotMatch(view,/Ir a mi afiliación/)
 }
 assert.match(html(props,1),/href="\/afiliadas\/catalogo-personal"/)
})

test('tabs respond immediately to click, arrow keys and Home/End; only choice mounts the panel',()=>{
 const ruta=[0,1,2,3,4].map(i=>({numero:'0'+(i+1),titulo:'Paso '+i,detalle:'Detalle',completado:false}))
 const paneles=[0,1,2,3,4].map(i=>React.createElement('p',null,'Panel '+i))
 function buttonList(step){
  selected=step
  try{
   const tree=tabs.default({ruta,paneles});const [nav,panels]=tree.props.children
   return {buttons:nav.props.children[1].props.children.map(li=>li.props.children),panels}
  }finally{selected=undefined}
 }
 let tree=buttonList(0)
 assert.equal(tree.buttons[0].props['aria-selected'],true);assert.equal(tree.panels[0].props.children,paneles[0]);assert.equal(tree.panels[2].props.children,null)
 tree.buttons[2].props.onClick();assert.equal(changed,2);assert.equal(scrolled,2)
 tree=buttonList(changed);assert.equal(tree.buttons[2].props['aria-selected'],true);assert.equal(tree.panels[2].props.hidden,false);assert.equal(tree.panels[0].props.hidden,true);assert.equal(tree.panels[0].props.children,null)
 const press=(button,key,expected)=>{let prevented=false;button.props.onKeyDown({key,preventDefault(){prevented=true}});assert.equal(prevented,true);assert.equal(changed,expected);assert.equal(focused,expected);assert.equal(scrolled,expected)}
 press(tree.buttons[2],'ArrowRight',3);press(buttonList(3).buttons[3],'ArrowRight',4);press(buttonList(4).buttons[4],'ArrowRight',0);press(buttonList(0).buttons[0],'ArrowLeft',4);press(buttonList(4).buttons[4],'Home',0);press(buttonList(0).buttons[0],'End',4);press(buttonList(1).buttons[1],'ArrowDown',2);press(buttonList(2).buttons[2],'ArrowUp',1)
})

test('all unverified provider states keep lessons closed and show their real status only within the affiliation tab',()=>{
 const copy={sin_conectar:'Activá tu espacio de ventas',pendiente:'Afiliación pendiente',verificando:'Estamos comprobando tu afiliación',error:'No pudimos comprobar tu afiliación'}
 for(const [estado,label]of Object.entries(copy)){
  const result=html({onboarding:{estado},negocio:{facturacionUSD:999,comisionUSD:333,puntos:999}},1)
  assert.ok(result.includes(label),estado);assert.doesNotMatch(result,/data-private-player|\$\s*999|\$\s*333|¡Meta alcanzada!|aprobación de Flor|id="clases-reto"|id="mi-negocio-reto"|id="comunidad-reto"|socias-siguiente/)
 }
})
test('verified affiliation mounts only selected published welcome or active Reto lessons, never both',()=>{
 const welcome={...clase,id:'bienvenida_fixture'},inactive={...clase,id:'inactive_fixture',activo:false}
 const props={clases:[welcome,clase,inactive],bienvenida:welcome,...connected}
 const initial=html(props);assert.equal((initial.match(/data-private-player="bienvenida_fixture"/g)||[]).length,1);assert.doesNotMatch(initial,/data-private-player="clase_fixture"/)
 const result=html(props,3);assert.equal((result.match(/data-private-player="clase_fixture"/g)||[]).length,1);assert.doesNotMatch(result,/data-private-player="bienvenida_fixture"|data-private-player="inactive_fixture"|Disponible al vincular tu cuenta/)
})
test('a supplied welcome player is available before affiliation without mounting the rest of the classroom',()=>{
 const result=html({videoBienvenida:React.createElement('div',{'data-welcome':'public'},'Bienvenida real de Flor')})
 assert.match(result,/Bienvenida real de Flor/);assert.match(result,/onboardingPlayer/);assert.doesNotMatch(result,/data-private-player|id="afiliacion-paso"|id="clases-reto"|id="mi-negocio-reto"|id="comunidad-reto"/)
})
test('class progress is passed to the player and shown only when the new record is available',()=>{
 const props={...connected,clases:[{...clase,completada:true},{...clase,id:'clase_dos',completada:false}]}
 assert.doesNotMatch(html(props,3),/ · Completada| · Disponible/)
 const active=html({...props,registroProgreso:true},3);assert.match(active,/ · Completada/);assert.match(active,/ · Disponible/);assert.match(active,/data-registro="true" data-completada="true"/)
 assert.doesNotMatch(html({...props,onboarding:{estado:'sin_conectar'},registroProgreso:true},3),/data-private-player| · Completada| · Disponible/)
})
test('revenue, commission, catalogue and manual sales are exclusive to Mi negocio and milestones use revenue only',()=>{
 const props={...connected,negocio:{facturacionUSD:1000,comisionUSD:75,puntos:300},ventas:React.createElement('div',{'data-ventas':'own'},'Mis ventas del Reto')}
 for(let step=0;step<4;step++)assert.doesNotMatch(html(props,step),/Mi facturación|Mi comisión|data-ventas|Kit de cocina|\$\s*1\.000|\$\s*75/)
 const result=html(props,4)
 assert.match(result,/data-ventas="own"/);assert.match(result,/Mi facturación/);assert.match(result,/Mi comisión/);assert.match(result,/\$\s*1\.000/);assert.match(result,/\$\s*75/)
 assert.match(result,/1 USD facturado = 1 punto/);assert.match(result,/USD 1 = ARS 1\.700/)
 assert.match(result,/ARS 510\.000 de facturación/);assert.match(result,/ARS 1\.700\.000 de facturación/)
 assert.match(result,/Kit de cocina/);assert.match(result,/Zapatillas GirlBlack/);assert.match(result,/\$50\.000 ARS/);assert.match(result,/ARS 2\.550\.000 de facturación/)
 assert.equal((result.match(/¡Meta alcanzada!/g)||[]).length,1)
 assert.match(result,/max="300" value="300"/);assert.match(result,/max="1000" value="300"/);assert.match(result,/max="1500" value="300"/)
})
test('missing or invalid business data is not rendered as zero or as an achieved milestone',()=>{
 for(const value of [null,undefined,NaN,-1,Infinity]){
  const result=html({...connected,negocio:{facturacionUSD:value,comisionUSD:value,puntos:value}},4)
  assert.doesNotMatch(result,/¡Meta alcanzada!|<progress/);assert.match(result,/Comprobando tus ventas…/);assert.doesNotMatch(result,/\$\s*0/)
 }
 const zero=html({...connected,negocio:{facturacionUSD:0,comisionUSD:0,puntos:0}},4)
 assert.match(zero,/value="0"/);assert.doesNotMatch(zero,/¡Meta alcanzada!/)
})
test('connected ranking, celebration, sharing, orders, calendar and Socias proposal are exclusive to Mi negocio',()=>{
 const ranking=React.createElement('section',null,'Ranking de facturación verificada'),premios=React.createElement('div',null,'Felicitaciones Alumna'),calendario=React.createElement('div',null,'Agenda privada'),pedidos=React.createElement('section',{'data-pedidos':'own'},'Mis pedidos')
 const omitted=/Ranking de facturación verificada|Felicitaciones Alumna|Agenda privada|data-redes="own"|data-pedidos="own"|comunidad-reto|socias-siguiente/
 for(let step=0;step<5;step++){
  const view=html({...connected,ranking,premios,calendario,pedidos},step)
  if(step===4){for(const label of ['Ranking de facturación verificada','Felicitaciones Alumna','Agenda privada','data-redes="own"','data-pedidos="own"','id="comunidad-reto"','id="socias-siguiente"'])assert.equal(view.split(label).length-1,1,label)}
  else assert.doesNotMatch(view,omitted)
  assert.doesNotMatch(html({ranking,premios,calendario,pedidos},step),omitted)
 }
 assert.match(html(connected,4),/La clasificación aparecerá cuando esté disponible/)
 assert.doesNotMatch(source,/RankingGeneralAlumna|MiCatalogoPersonalLink/)
})
test('the default welcome only shows the real video frame or technical status; gallery lives in business',()=>{
 const first=html(connected),result=html(connected,4)
 assert.match(first,/bienvenida-video\.webp/);assert.match(first,/welcomeUnavailable/);assert.doesNotMatch(first,/welcomeIntro|florPortrait|onboardingFoot|Ir a mi afiliación|ranking-reto|para-redes-reto|comunidad-reto|socias-siguiente|Mi facturación/)
 for(const name of ['bienvenida-video.webp','flor-encuentro.webp','comunidad-encuentro.webp','comunidad-socias.webp','flor-rutina.webp','flor-evento-hotmart.webp','flor-viaje-mar.webp','flor-viaje-india.webp','flor-proximo-paso.webp']){
  assert.ok((name==='bienvenida-video.webp'?first:result).includes('/reto-diciembre/'+name));assert.ok(fs.statSync(path.join(__dirname,'../public/reto-diciembre',name)).size>0)
 }
 const gallery=result.split('class="communityPhotos"')[1].split('class="communityBottom"')[0];assert.equal((gallery.match(/<img /g)||[]).length,7)
 assert.doesNotMatch(first+result,/flor-bienvenida\.webp|reto-diciembre-editorial|Imagen ilustrativa|revolution-portada|Who.s next/i)
 assert.match(html({...connected,activos:{portadaSrc:'/portada-aprobada.webp'}}),/src="\/portada-aprobada.webp"/)
})
test('community permission and upgrade visibility control their respective entry points',()=>{
 assert.doesNotMatch(html({...connected,comunidad:{habilitada:false},mostrarUpgrade:false},4),/href="\/comunidad"|socias-siguiente|flor-proximo-paso/)
 const enabled=html({...connected,comunidad:{habilitada:true}},4);assert.match(enabled,/href="\/comunidad"/);assert.match(enabled,/seis meses de acompañamiento/)
 assert.doesNotMatch(html({comunidad:{habilitada:true},calendario:React.createElement('div',null,'Agenda privada')},3),/href="\/comunidad"|socias-siguiente|Agenda privada/)
})
test('action links reject unsafe schemes, retain personal catalog in new tab and official shipping link',()=>{
 const unsafe=html({onboarding:{estado:'activa',catalogoUrl:'javascript:alert(1)'},brochureUrl:'javascript:alert(2)'},4)
 assert.doesNotMatch(unsafe,/javascript:/);assert.match(unsafe,/href="\/afiliadas\/catalogo-personal"/);assert.match(unsafe,/href="\/socias"/)
 const props={onboarding:{estado:'activa',catalogoUrl:'/catalogo/mi-tienda'}}
 const personal=html(props,4);assert.equal((personal.match(/href="\/catalogo\/mi-tienda" target="_blank" rel="noopener noreferrer"/g)||[]).length,1);assert.match(personal,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio" target="_blank" rel="noopener noreferrer"/);assert.match(personal,/Cotizar envío/)
 assert.equal((html(props,1).match(/href="\/catalogo\/mi-tienda" target="_blank" rel="noopener noreferrer"/g)||[]).length,0)
})
test('class errors stay distinct from empty results and long content remains intact',()=>{
 assert.match(html({...connected,error:true,clases:null},3),/role="alert"/);assert.match(html({...connected,error:true,clases:null},3),/No pudimos cargar las clases/)
 const empty=html({...connected,clases:[]},3);assert.match(empty,/Todavía no hay clases publicadas/);assert.doesNotMatch(empty,/role="alert"/)
 const long='Título muy largo para comprobar el ajuste de una clase del Reto'.repeat(4)
 assert.ok(html({...connected,clases:[{...clase,titulo:long}]},3).includes(long))
 const unavailable=html({error:true,clases:null});assert.match(unavailable,/No pudimos comprobar tu video de bienvenida/);assert.match(unavailable,/Volver a intentar/);assert.doesNotMatch(unavailable,/href="\/afiliadas\/catalogo-personal"|id="clases-reto"/)
 assert.match(html({error:true,clases:null},1),/href="\/afiliadas\/catalogo-personal"/)
})
test('course sequence remains authoritative and independent of tab selection',()=>{
 const one={...clase,id:'class_one',titulo:'Primera clase',orden:1,completada:true},two={...clase,id:'class_two',titulo:'Segunda clase',orden:2,completada:false},three={...clase,id:'class_three',titulo:'Tercera clase',orden:3,completada:false}
 const props={...connected,clases:[three,one,two],registroProgreso:true,secuencia:true}
 const result=html(props,3)
 assert.match(result,/data-private-player="class_one"/);assert.match(result,/data-private-player="class_two"/);assert.doesNotMatch(result,/data-private-player="class_three"/)
 assert.ok(result.indexOf('Primera clase')<result.indexOf('Segunda clase'));assert.ok(result.indexOf('Segunda clase')<result.indexOf('Tercera clase'))
 assert.match(result,/Completá la clase anterior para seguir/);assert.match(result,/aria-label="Progreso de tus clases" max="3" value="1"/);assert.match(result,/Estás en el paso 4 de 5/)
 const insert=html({...props,clases:[{...one,completada:false},{...two,completada:true},three]},3)
 assert.match(insert,/data-private-player="class_one"/);assert.match(insert,/data-private-player="class_two"/);assert.doesNotMatch(insert,/data-private-player="class_three"/)
 const completed={...props,clases:[one,{...two,completada:true},{...three,completada:true}]}
 assert.match(html(completed,3),/aria-label="Progreso de tus clases" max="3" value="3"/);assert.match(html(completed),/Estás en el paso 1 de 5/);assert.match(html(completed,4),/Estás en el paso 5 de 5/)
})
test('welcome completion is real progress, not forced navigation or commercial permission',()=>{
 const welcome={...clase,id:'welcome',tipo:'bienvenida',completada:false}
 const props={clases:[welcome,clase],bienvenida:welcome,secuencia:true,registroProgreso:true}
 const first=html(props);assert.match(first,/01 · ¡Bienvenida/);assert.match(first,/data-private-player="welcome"/);assert.doesNotMatch(first,/pasarás automáticamente|data-private-player="clase_fixture"|href="\/afiliadas\/catalogo-personal"|id="afiliacion-paso"|id="grupo-whatsapp-reto"|id="clases-reto"|id="mi-negocio-reto"/)
 assert.match(html(props,1),/href="\/afiliadas\/catalogo-personal"/);assert.doesNotMatch(html(props,1),/data-private-player/)
 const done=html({...props,bienvenida:{...welcome,completada:true}});assert.match(done,/Completada/);assert.match(done,/data-completada="true"/);assert.match(done,/Estás en el paso 1 de 5/)
 const unknown=html({...props,bienvenida:{...welcome,completada:true},registroProgreso:false});assert.match(unknown,/No pudimos comprobar tu avance en la bienvenida/);assert.doesNotMatch(unknown,/data-completada="true"/)
 const emptyWelcome=html({clases:[],secuencia:true,registroProgreso:false});assert.match(emptyWelcome,/El video de bienvenida todavía no está disponible/);assert.match(emptyWelcome,/Inscripción confirmada/);assert.match(emptyWelcome,/Estás en el paso 1 de 5/);assert.doesNotMatch(emptyWelcome,/Ir a mi afiliación/);assert.match(html({clases:[],onboarding:{estado:'sin_conectar'}},1),/href="\/afiliadas\/catalogo-personal"/)
 const verified=html({...props,...connected,bienvenida:welcome,clases:[welcome,{...clase,completada:false}]},3);assert.match(verified,/data-private-player="clase_fixture"/);assert.doesNotMatch(verified,/onboardingPlayer/)
})
test('sequence with uncertain progress never exposes stale completion or lesson players; Mi negocio remains available independently',()=>{
 const stale={...clase,completada:true},other={...clase,id:'another',orden:2}
 for(const props of [{registroProgreso:false,clases:[stale]},{registroProgreso:true,clases:[stale,other]}]){
  const all={...props,onboarding:{estado:'activa',catalogoUrl:'/catalogo/mi-tienda'},secuencia:true,negocio:{facturacionUSD:30,comisionUSD:10,puntos:30}}
  const result=html(all,3);assert.match(result,/No pudimos comprobar tu avance/);assert.match(result,/Volver a intentar/);assert.match(result,/Avance por comprobar/);assert.doesNotMatch(result,/data-private-player| · Completada|lessonComplete|aria-label="Progreso de tus clases"/)
  assert.match(html(all,4),/Mi facturación/);assert.match(html(all,4),/href="\/catalogo\/mi-tienda" target="_blank"/)
 }
 const disabled=html({...connected,clases:[stale,other],registroProgreso:false,secuencia:false},3)
 assert.match(disabled,/data-private-player="clase_fixture"/);assert.match(disabled,/data-private-player="another"/);assert.doesNotMatch(disabled,/lessonComplete|data-completada="true"/)
})
test('only real canonical personal catalog opens separately; fallback management stays in-app and Andreani is official',()=>{
 for(const catalogoUrl of [undefined,'/catalogo/ab','/catalogo/admin','/catalogo/mi-tienda?x=1','/catalogo/MiTienda','https://otro.example/catalogo/mi-tienda','/catalogo/mi-tienda/extra']){
  const props={onboarding:{estado:'activa',catalogoUrl}}
  const result=html(props,1);assert.match(result,/Tu cuenta de Whop está vinculada a MujerBlack/);assert.match(result,/Gestionar vinculación/);assert.match(result,/href="\/afiliadas\/catalogo-personal"/);assert.doesNotMatch(result,/Gestionar mi catálogo|Abrir mi catálogo/)
  const business=html(props,4);assert.match(business,/Gestioná tu catálogo/);assert.match(business,/href="\/afiliadas\/catalogo-personal"/);assert.equal((business.match(/target="_blank"/g)||[]).length,1);assert.match(business,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio"/)
 }
 assert.doesNotMatch(html({onboarding:{estado:'pendiente',catalogoUrl:'/catalogo/mi-tienda'}},4),/href="\/catalogo\/mi-tienda"|andreani.com/)
})
test('accessible tab rows, wide player and live small-phone refinements remain',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.module.css'),'utf8')
 assert.match(css,/@media\(max-width:850px\)\{\.journeySteps\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
 assert.match(css,/@media\(max-width:639px\)[^\n]*\.businessTools\{grid-template-columns:minmax\(0,1fr\)/)
 assert.match(css,/\.journeySteps li\{min-width:0\}/);assert.match(css,/\.journeyStep>span:nth-child\(2\)\{min-width:0;overflow-wrap:anywhere\}/)
 assert.match(css,/\.communityPhotos figure:nth-child\(3\)\{display:block\}/);assert.match(css,/\.journeyPanel\[hidden\]\{display:none\}/)
 assert.match(css,/\.welcomePlay,\.welcomeUnavailable\{[^}]*width:100%;aspect-ratio:16\/9/);assert.match(css,/\.welcomePlayback\{display:block;width:100%;aspect-ratio:16\/9;height:auto;max-height:none/)
 assert.match(css,/@media\(max-width:480px\)\{\s*\.businessOverview\{grid-template-columns:minmax\(0,1fr\)/)
 assert.match(css,/@media\(max-width:430px\)\{\s*\.lessonGrid\{grid-template-columns:minmax\(0,1fr\)/)
})

test('mobile route swipe uses a horizontal native carousel with larger cards and desktop grid intact',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.module.css'),'utf8')
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/)
 assert.match(css,/@media\(max-width:639px\)[\s\S]*?grid-auto-flow:column;grid-auto-columns:clamp\(190px,73%,240px\);[^}]*overflow-x:auto[^}]*scroll-snap-type:x mandatory/)
 assert.match(css,/\.journeySteps li\{scroll-snap-align:start/)
 assert.match(html({}),/Deslizá para ver los cinco pasos/)
})

test('private help is an optional top navigation entry, never a sixth tab or commercial content',()=>{
 for(let step=0;step<5;step++){
  const disabled=html({},step),enabled=html({ayudaHabilitada:true},step)
  assert.doesNotMatch(disabled,/href="\/reto-diciembre\/ayuda"/)
  assert.match(enabled,/href="\/reto-diciembre\/ayuda"/); assert.equal((enabled.match(/role="tab"/g)||[]).length,5);
  assert.equal((enabled.match(/href="\/reto-diciembre\/ayuda"/g)||[]).length,1);
 }
})

test('the mobile welcome adds only a decorative editorial greeting, never content from other tabs',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.module.css'),'utf8')
 assert.match(css,/\.welcomeGreeting\{display:none\}/);assert.match(css,/@media\(max-width:639px\)[\s\S]*?\.welcomeGreeting\{position:relative;isolation:isolate;display:flex/)
 assert.match(html({}),/¡Bienvenidas!/);for(let step=1;step<5;step++)assert.doesNotMatch(html({},step),/welcomeGreeting/)
 const greeting=css.match(/\.welcomeGreeting\{position:relative[^}]*\}/)?.[0]
 const ornaments=css.match(/\.welcomeGreeting::before,\.welcomeGreeting::after[^}]*\}[\s\S]*?\.welcomeGreeting::after\{[^}]*\}/)?.[0]
 assert.match(greeting,/background:#f2dce2/)
 assert.doesNotMatch(greeting,/gradient|box-shadow|filter/)
 assert.match(ornaments,/border:1px solid #d7acb8/)
 assert.doesNotMatch(ornaments,/gradient|box-shadow|filter/)
})

test('informational WhatsApp tab is step 03 for valid enrollment independently of affiliation; no fake join or cross-module content',()=>{
 const invite='https://chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV',props={grupoWhatsAppUrl:invite,ayudaHabilitada:true,onboarding:{estado:'pendiente'},negocio:{facturacionUSD:999,comisionUSD:111,puntos:999}}
 const initial=html(props);assert.match(initial,/Grupo de WhatsApp/);assert.match(initial,/id="reto-tab-03"/);assert.match(initial,/id="reto-tab-04"[\s\S]*?Tus clases/);assert.match(initial,/id="reto-tab-05"[\s\S]*?Mi negocio/);assert.doesNotMatch(initial,/href="https:\/\/chat\.whatsapp\.com/)
 for(const estado of ['sin_conectar','pendiente','verificando','error','activa']){
  const group=html({...props,onboarding:{estado}},2);assert.match(group,/Estás en el paso 3 de 5/);assert.match(group,/Unite al grupo informativo/);assert.match(group,/Fotos, novedades y avisos del Reto Diciembre/);assert.equal((group.match(/href="https:\/\/chat\.whatsapp\.com\/ABCDEFGHIJKLMNOPQRSTUV" target="_blank" rel="noopener noreferrer"/g)||[]).length,1);assert.doesNotMatch(group,/data-private-player|Mi facturación|Mi comisión|id="clases-reto"|id="mi-negocio-reto"|Ya te uniste|Grupo completado/)
  const tab=group.match(/<button[^>]*id="reto-tab-03"[^>]*>[\s\S]*?<\/button>/)?.[0];assert.ok(tab);assert.doesNotMatch(tab,/journeyDone/)
 }
 for(const value of [undefined,null,'javascript:alert(1)','https://not-whatsapp.invalid/ABCDEFGHIJKLMNOPQRSTUV']){
  const view=html({grupoWhatsAppUrl:value},2);assert.match(view,/role="status">Próximamente/);assert.doesNotMatch(view,/href="https:\/\/chat\.whatsapp\.com|Unirme al grupo de WhatsApp|javascript:/)
 }
 assert.match(html(props,3),/Ir a mi afiliación/);assert.match(html(props,4),/Ir a mi afiliación/)
 assert.doesNotMatch(html({...props,...connected},3),/grupo-whatsapp-reto|Unirme al grupo/);assert.doesNotMatch(html({...props,...connected},4),/grupo-whatsapp-reto|Unirme al grupo/)
})

test('Mi negocio saluda según la hora argentina y mantiene el mensaje sin modificar el ranking',()=>{
 const saludo=mod.exports.saludoNegocioReto
 for(const [time,expected] of [['2026-12-03T08:59:59Z','Buenas noches'],['2026-12-03T09:00:00Z','Buenos días'],['2026-12-03T14:59:59Z','Buenos días'],['2026-12-03T15:00:00Z','Buenas tardes'],['2026-12-03T22:59:59Z','Buenas tardes'],['2026-12-03T23:00:00Z','Buenas noches'],['2026-12-04T02:00:00Z','Buenas noches']])assert.equal(saludo(new Date(time)),expected)
 const vista=html({...connected,nombre:'Flor Schauman'},4)
 assert.match(vista,/(?:Buenos días|Buenas tardes|Buenas noches), Flor/)
 assert.doesNotMatch(vista,/Otro día más para romperla\.|Un nuevo día|Tu avance, en movimiento\./)
 assert.match(vista,/Resumen<\/h3>/)
 assert.match(vista,/1 USD facturado = 1 punto/)
})

test('configured daily focus shows the supplied greeting and one contextual action only in Mi negocio',()=>{
 const fixture={...connected,mensajeDiario:{fecha:'2026-12-04',saludo:'¡Buenas tardes, Alex!',mensaje:'Hoy es un día para aprender.',accion:'agenda'}}
 const business=html(fixture,4);assert.match(business,/¡Buenas tardes, Alex!/);assert.match(business,/Hoy es un día para aprender/);assert.match(business,/href="#reto-agenda-personal"/)
 assert.doesNotMatch(business,/Otro día más para romperla.|#reto-tareas-personales/)
 for(let step=0;step<4;step++)assert.doesNotMatch(html(fixture,step),/Hoy es un día para aprender/)
 assert.match(html({...fixture,mensajeDiario:{...fixture.mensajeDiario,accion:'tareas'}},4),/href="#reto-tareas-personales"/)
 assert.match(html({...fixture,mensajeDiario:{...fixture.mensajeDiario,accion:'clases'}},4),/Ir a mis clases/)
})
