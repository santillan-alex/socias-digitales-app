/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
const source=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.tsx'),'utf8')
const styles=new Proxy({},{get:(_,key)=>String(key)})
function tag(name,omit=[]){return({children,...props})=>{for(const key of omit)delete props[key];return React.createElement(name,props,children)}}
function loadPure(relative,deps={}){
 const m={exports:{}};const src=fs.readFileSync(path.join(__dirname,'../src',relative),'utf8')
 new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>deps[name]??require(name),m,m.exports)
 return m.exports
}
const sequence=loadPure('lib/reto-class-sequence.ts'),catalog=loadPure('lib/catalogo-personal.ts',{'./reto-catalogo':{},'./test-accounts':{}})
const mocks={'@/components/reto/RetoRedesDeferred':{default:()=>React.createElement('div',{'data-redes':'own'},'Para redes.')},'@/lib/reto-class-sequence':sequence,'@/lib/catalogo-personal':catalog,'next/link':{default:tag('a',['prefetch'])},'next/image':{default:tag('img',['priority'])},'./RetoClassroom.module.css':{default:styles},'./RetoVideo':{default:({id,registro,completada})=>React.createElement('div',{'data-private-player':id,'data-registro':String(registro===true),'data-completada':String(completada===true)},'Reproductor autorizado')}}
const mod={exports:{}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>mocks[name]??require(name),mod,mod.exports)
const Classroom=mod.exports.default
const clase={id:'clase_fixture',titulo:'Una clase del Reto',descripcion:'Contenido de esta edición',orden:1,activo:true}
const base={clases:[clase],error:false,mostrarUpgrade:true}
const html=props=>render(React.createElement(Classroom,{...base,...props}))

test('unknown affiliation remains closed without mounting protected class players or commercial metrics',()=>{
 const result=html({negocio:{facturacionUSD:900,comisionUSD:40,puntos:900},ranking:React.createElement('div',null,'Clasificación privada')})
 assert.match(result,/Activá tu espacio de ventas/);assert.match(result,/02 · Tu afiliación/);assert.match(result,/El video de bienvenida todavía no está disponible/)
 assert.doesNotMatch(result,/data-private-player|Clasificación privada|\$\s*900|\$\s*40/)
 assert.doesNotMatch(result,/id="clases-reto"|id="mi-negocio-reto"|id="comunidad-reto"|Kit de cocina|lessonInactive|Tu recorrido del Reto/)
 assert.equal((result.match(/href="\/afiliadas\/catalogo-personal"/g)||[]).length,1)
})
test('all unverified provider states keep lessons closed and show their real status',()=>{
 const copy={sin_conectar:'Activá tu espacio de ventas',pendiente:'Completá tu vinculación',verificando:'Estamos comprobando tu afiliación',error:'No pudimos comprobar tu afiliación'}
 for(const [estado,label]of Object.entries(copy)){
  const result=html({onboarding:{estado},negocio:{facturacionUSD:999,comisionUSD:333,puntos:999}})
  assert.ok(result.includes(label),estado);assert.doesNotMatch(result,/data-private-player|\$\s*999|\$\s*333|¡Meta alcanzada!|aprobación de Flor|id="clases-reto"|id="mi-negocio-reto"|id="comunidad-reto"|socias-siguiente/)
 }
})
test('verified affiliation mounts only active Reto lessons, excluding the separate welcome lesson',()=>{
 const welcome={...clase,id:'bienvenida_fixture'},inactive={...clase,id:'inactive_fixture',activo:false}
 const result=html({clases:[welcome,clase,inactive],bienvenida:welcome,onboarding:{estado:'activa'}})
 assert.equal((result.match(/data-private-player="bienvenida_fixture"/g)||[]).length,1)
 assert.equal((result.match(/data-private-player="clase_fixture"/g)||[]).length,1)
 assert.doesNotMatch(result,/data-private-player="inactive_fixture"|Disponible al vincular tu cuenta/)
})
test('a supplied welcome player is available before affiliation without mounting the rest of the classroom',()=>{
 const result=html({videoBienvenida:React.createElement('div',{'data-welcome':'public'},'Bienvenida real de Flor')})
 assert.match(result,/Bienvenida real de Flor/);assert.match(result,/onboardingPlayer/);assert.doesNotMatch(result,/data-private-player|id="afiliacion-paso"|id="clases-reto"|id="mi-negocio-reto"|id="comunidad-reto"/)
})
test('class progress is passed to the player and shown only when the new record is available',()=>{
 const props={onboarding:{estado:'activa'},clases:[{...clase,completada:true},{...clase,id:'clase_dos',completada:false}]}
 assert.doesNotMatch(html(props),/ · Completada| · Disponible/)
 const active=html({...props,registroProgreso:true});assert.match(active,/ · Completada/);assert.match(active,/ · Disponible/);assert.match(active,/data-registro="true" data-completada="true"/)
 assert.doesNotMatch(html({...props,onboarding:{estado:'sin_conectar'},registroProgreso:true}),/data-private-player| · Completada| · Disponible/)
})
test('revenue and commission remain separate, and milestones use the supplied revenue points only',()=>{
 const result=html({onboarding:{estado:'activa'},negocio:{facturacionUSD:1000,comisionUSD:75,puntos:300}})
 assert.match(result,/Mi facturación/);assert.match(result,/Mi comisión/);assert.match(result,/\$\s*1\.000/);assert.match(result,/\$\s*75/)
 assert.match(result,/1 USD facturado = 1 punto/);assert.match(result,/USD 1 = ARS 1\.700/)
 assert.match(result,/ARS 510\.000 de facturación/);assert.match(result,/ARS 1\.700\.000 de facturación/)
 assert.match(result,/Kit de cocina/);assert.match(result,/Zapatillas GirlBlack/);assert.match(result,/\$50\.000 ARS/);assert.match(result,/ARS 2\.550\.000 de facturación/)
 assert.equal((result.match(/¡Meta alcanzada!/g)||[]).length,1)
 assert.match(result,/max="300" value="300"/);assert.match(result,/max="1000" value="300"/);assert.match(result,/max="1500" value="300"/)
})
test('missing or invalid business data is not rendered as zero or as an achieved milestone',()=>{
 for(const value of [null,undefined,NaN,-1,Infinity]){
  const result=html({onboarding:{estado:'activa'},negocio:{facturacionUSD:value,comisionUSD:value,puntos:value}})
  assert.doesNotMatch(result,/¡Meta alcanzada!|<progress/);assert.match(result,/Tus importes aparecerán cuando haya ventas verificadas/)
 }
 const zero=html({onboarding:{estado:'activa'},negocio:{facturacionUSD:0,comisionUSD:0,puntos:0}})
 assert.match(zero,/value="0"/);assert.doesNotMatch(zero,/¡Meta alcanzada!|Tus importes aparecerán/)
})
test('new ranking is shown only after affiliation and never falls back to the old commission ranking',()=>{
 const ranking=React.createElement('section',null,'Ranking de facturación verificada')
 assert.match(html({onboarding:{estado:'activa'},ranking}),/Ranking de facturación verificada/)
 assert.doesNotMatch(html({ranking}),/Ranking de facturación verificada/)
 assert.match(html({onboarding:{estado:'activa'}}),/La clasificación aparecerá cuando esté disponible/)
 assert.doesNotMatch(source,/RankingGeneralAlumna|MiCatalogoPersonalLink/)
})
test('real Revolution artwork and community photos replace illustrative generated artwork',()=>{
 const result=html({onboarding:{estado:'activa'}})
 for(const name of ['flor-bienvenida.webp','flor-encuentro.webp','comunidad-encuentro.webp','comunidad-socias.webp','flor-rutina.webp','flor-evento-hotmart.webp','flor-viaje-mar.webp','flor-viaje-india.webp','flor-proximo-paso.webp']){
  assert.ok(result.includes('/reto-diciembre/'+name));assert.ok(fs.statSync(path.join(__dirname,'../public/reto-diciembre',name)).size>0)
 }
 const gallery=result.split('class="communityPhotos"')[1].split('class="communityBottom"')[0];assert.equal((gallery.match(/<img /g)||[]).length,7)
 assert.doesNotMatch(result,/reto-diciembre-editorial|Imagen ilustrativa|revolution-portada|Who.s next/i)
 assert.match(html({onboarding:{estado:'activa'},activos:{portadaSrc:'/portada-aprobada.webp'}}),/src="\/portada-aprobada.webp"/)
})
test('community permission and upgrade visibility control their respective entry points',()=>{
 assert.doesNotMatch(html({onboarding:{estado:'activa'},comunidad:{habilitada:false},mostrarUpgrade:false}),/href="\/comunidad"|socias-siguiente|flor-proximo-paso/)
 const enabled=html({onboarding:{estado:'activa'},comunidad:{habilitada:true}});assert.match(enabled,/href="\/comunidad"/);assert.match(enabled,/seis meses de acompañamiento/)
 assert.doesNotMatch(html({comunidad:{habilitada:true},calendario:React.createElement('div',null,'Agenda privada')}),/href="\/comunidad"|socias-siguiente|Agenda privada/)
})
test('action links reject unsafe schemes and preserve the server supplied personal catalog',()=>{
 const unsafe=html({onboarding:{estado:'activa',catalogoUrl:'javascript:alert(1)'},brochureUrl:'javascript:alert(2)'})
 assert.doesNotMatch(unsafe,/javascript:/);assert.match(unsafe,/href="\/afiliadas\/catalogo-personal"/);assert.match(unsafe,/href="\/socias"/)
 const personal=html({onboarding:{estado:'activa',catalogoUrl:'/catalogo/mi-tienda'}});assert.equal((personal.match(/href="\/catalogo\/mi-tienda" target="_blank" rel="noopener noreferrer"/g)||[]).length,3);assert.match(personal,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio" target="_blank" rel="noopener noreferrer"/);assert.match(personal,/Cotizar envío/)
})
test('class errors stay distinct from empty results and long content remains intact',()=>{
 assert.match(html({onboarding:{estado:'activa'},error:true,clases:null}),/role="alert"/);assert.match(html({onboarding:{estado:'activa'},error:true,clases:null}),/No pudimos cargar las clases/)
 const empty=html({onboarding:{estado:'activa'},clases:[]});assert.match(empty,/Todavía no hay clases publicadas/);assert.doesNotMatch(empty,/role="alert"/)
 const long='Título muy largo para comprobar el ajuste de una clase del Reto'.repeat(4)
 assert.ok(html({onboarding:{estado:'activa'},clases:[{...clase,titulo:long}]}).includes(long))
 const unavailable=html({error:true,clases:null});assert.match(unavailable,/No pudimos comprobar tu video de bienvenida/);assert.match(unavailable,/Volver a intentar/);assert.doesNotMatch(unavailable,/href="\/afiliadas\/catalogo-personal"|id="clases-reto"/)
})

test('sequence opens completed classes and only the next incompleted lesson in actual order',()=>{
 const one={...clase,id:'class_one',titulo:'Primera clase',orden:1,completada:true}
 const two={...clase,id:'class_two',titulo:'Segunda clase',orden:2,completada:false}
 const three={...clase,id:'class_three',titulo:'Tercera clase',orden:3,completada:false}
 const props={onboarding:{estado:'activa'},clases:[three,one,two],registroProgreso:true,secuencia:true}
 const result=html(props)
 assert.match(result,/data-private-player="class_one"/);assert.match(result,/data-private-player="class_two"/);assert.doesNotMatch(result,/data-private-player="class_three"/)
 assert.ok(result.indexOf('Primera clase')<result.indexOf('Segunda clase'));assert.ok(result.indexOf('Segunda clase')<result.indexOf('Tercera clase'))
 assert.match(result,/Completá la clase anterior para seguir/);assert.match(result,/aria-label="Progreso de tus clases" max="3" value="1"/);assert.match(result,/Estás en el paso 3 de 4/)
 const insert=html({...props,clases:[{...one,completada:false},{...two,completada:true},three]})
 assert.match(insert,/data-private-player="class_one"/);assert.match(insert,/data-private-player="class_two"/)
 assert.doesNotMatch(insert,/data-private-player="class_three"/)
 const allDone=html({...props,clases:[one,{...two,completada:true},{...three,completada:true}]});assert.match(allDone,/Estás en el paso 4 de 4/);assert.match(allDone,/aria-label="Progreso de tus clases" max="3" value="3"/)
})
test('a typed published welcome precedes affiliation until its completion, and progress failure does not falsely complete it',()=>{
 const welcome={...clase,id:'welcome',tipo:'bienvenida',completada:false}
 const props={clases:[welcome,clase],bienvenida:welcome,secuencia:true,registroProgreso:true}
 const first=html(props);assert.match(first,/01 · Bienvenida/);assert.match(first,/Cuando termine el video, pasarás automáticamente/);assert.match(first,/data-private-player="welcome"/);assert.doesNotMatch(first,/data-private-player="clase_fixture"|href="\/afiliadas\/catalogo-personal"|id="afiliacion-paso"|id="clases-reto"|id="mi-negocio-reto"/)
 const done=html({...props,bienvenida:{...welcome,completada:true}});assert.match(done,/02 · Tu afiliación/);assert.match(done,/Bienvenida completada/);assert.match(done,/href="\/afiliadas\/catalogo-personal"/);assert.doesNotMatch(done,/data-private-player|id="bienvenida-reto"|id="clases-reto"|id="mi-negocio-reto"/)
 const unknown=html({...props,bienvenida:{...welcome,completada:true},registroProgreso:false});assert.match(unknown,/No pudimos comprobar tu avance en la bienvenida/);assert.match(unknown,/01 · Bienvenida/);assert.doesNotMatch(unknown,/href="\/afiliadas\/catalogo-personal"|data-completada="true"/)
 const unpublished=html({clases:[clase],secuencia:true,registroProgreso:false});assert.match(unpublished,/02 · Tu afiliación/);assert.match(unpublished,/href="\/afiliadas\/catalogo-personal"/);assert.match(unpublished,/El video de bienvenida todavía no está disponible/);assert.doesNotMatch(unpublished,/Bienvenida completada|data-private-player|id="mi-negocio-reto"/)
 // A currently verified member is never reset into onboarding by an old or
 // missing welcome progress record; access and class sequence remain intact.
 const verified=html({...props,onboarding:{estado:'activa'},bienvenida:{...welcome,completada:false},clases:[welcome,{...clase,completada:false}]});assert.match(verified,/id="mi-negocio-reto"|id="clases-reto"/);assert.match(verified,/data-private-player="clase_fixture"/);assert.doesNotMatch(verified,/onboardingPlayer/)
})
test('when sequence is enabled and progress cannot be confirmed, neither stale done flags nor lesson players are exposed',()=>{
 const stale={...clase,completada:true},other={...clase,id:'another',orden:2}
 for(const props of [{registroProgreso:false,clases:[stale]},{registroProgreso:true,clases:[stale,other]}]){
  const result=html({...props,onboarding:{estado:'activa',catalogoUrl:'/catalogo/mi-tienda'},secuencia:true,negocio:{facturacionUSD:30,comisionUSD:10,puntos:30}})
  assert.match(result,/No pudimos comprobar tu avance/);assert.match(result,/Volver a intentar/);assert.match(result,/Avance por comprobar/);assert.doesNotMatch(result,/data-private-player| · Completada|lessonComplete|aria-label="Progreso de tus clases"/)
  assert.match(result,/Mi facturación/);assert.match(result,/href="\/catalogo\/mi-tienda" target="_blank"/)
 }
 const disabled=html({onboarding:{estado:'activa'},clases:[stale,other],registroProgreso:false,secuencia:false})
 assert.match(disabled,/data-private-player="clase_fixture"/);assert.match(disabled,/data-private-player="another"/);assert.doesNotMatch(disabled,/lessonComplete|data-completada="true"/)
})
test('only real canonical personal catalog opens separately; fallback management stays in-app and Andreani is official',()=>{
 for(const catalogoUrl of [undefined,'/catalogo/ab','/catalogo/admin','/catalogo/mi-tienda?x=1','/catalogo/MiTienda','https://otro.example/catalogo/mi-tienda','/catalogo/mi-tienda/extra']){
  const result=html({onboarding:{estado:'activa',catalogoUrl}});assert.match(result,/Gestionar mi catálogo/);assert.match(result,/href="\/afiliadas\/catalogo-personal"/);assert.doesNotMatch(result,/href="\/afiliadas\/catalogo-personal" target=|Abrir mi catálogo/)
  assert.equal((result.match(/target="_blank"/g)||[]).length,1);assert.match(result,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio"/)
 }
 assert.doesNotMatch(html({onboarding:{estado:'pendiente',catalogoUrl:'/catalogo/mi-tienda'}}),/href="\/catalogo\/mi-tienda"|andreani.com/)
})

test('immersive route keeps responsive two-step columns, one-column business tools and the seven-photo gallery',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.module.css'),'utf8')
 assert.match(css,/@media\(max-width:850px\)\{\.journeySteps\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
 assert.match(css,/@media\(max-width:639px\)[^\n]*\.businessTools\{grid-template-columns:minmax\(0,1fr\)/)
 assert.match(css,/\.journeySteps li\{min-width:0\}/);assert.match(css,/\.journeyStep>span:nth-child\(2\)\{min-width:0;overflow-wrap:anywhere\}/)
 assert.match(css,/\.communityPhotos figure:nth-child\(3\)\{display:block\}/);assert.match(css,/\.welcomeRetry\{grid-column:1\/-1/)
 assert.match(css,/\.onboardingPlayer\{[^}]*aspect-ratio:16\/9;min-width:0/);assert.match(css,/\.onboardingPlayer :global\(video\)\{display:block;width:100%;height:auto;max-height:none/)
 assert.match(css,/@media\(max-width:639px\)\{\.onboardingWelcome,\.onboardingAffiliate\{[^}]+\}[^\n]*\.onboardingFoot>\.darkButton\{width:100%/)
})

test('Para redes is available only with verified own affiliation',()=>{
 assert.match(html({onboarding:{estado:'activa'}}),/data-redes="own"/)
 for(const estado of ['sin_conectar','pendiente','verificando','error'])assert.doesNotMatch(html({onboarding:{estado}}),/data-redes="own"/)
})
