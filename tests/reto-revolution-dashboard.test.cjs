/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
const source=fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroom.tsx'),'utf8')
const styles=new Proxy({},{get:(_,key)=>String(key)})
function tag(name,omit=[]){return({children,...props})=>{for(const key of omit)delete props[key];return React.createElement(name,props,children)}}
const mocks={'next/link':{default:tag('a',['prefetch'])},'next/image':{default:tag('img',['priority'])},'./RetoClassroom.module.css':{default:styles},'./RetoVideo':{default:({id,registro,completada})=>React.createElement('div',{'data-private-player':id,'data-registro':String(registro===true),'data-completada':String(completada===true)},'Reproductor autorizado')}}
const mod={exports:{}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>mocks[name]??require(name),mod,mod.exports)
const Classroom=mod.exports.default
const clase={id:'clase_fixture',titulo:'Una clase del Reto',descripcion:'Contenido de esta edición',orden:1,activo:true}
const base={clases:[clase],error:false,mostrarUpgrade:true}
const html=props=>render(React.createElement(Classroom,{...base,...props}))

test('unknown affiliation remains closed without mounting protected class players or commercial metrics',()=>{
 const result=html({negocio:{facturacionUSD:900,comisionUSD:40,puntos:900},ranking:React.createElement('div',null,'Clasificación privada')})
 assert.match(result,/¡Bienvenida al/);assert.match(result,/Reto Diciembre!/);assert.match(result,/Activá tu espacio de ventas/)
 assert.doesNotMatch(result,/data-private-player|Clasificación privada|\$\s*900|\$\s*40/)
 assert.match(result,/Disponible al vincular tu cuenta/);assert.match(result,/lessonInactive/)
})
test('all unverified provider states keep lessons closed and show their real status',()=>{
 const copy={sin_conectar:'Activá tu espacio de ventas',pendiente:'Tu afiliación está pendiente en Whop',verificando:'Estamos comprobando tu afiliación',error:'No pudimos comprobar tu afiliación'}
 for(const [estado,label]of Object.entries(copy)){
  const result=html({onboarding:{estado},negocio:{facturacionUSD:999,comisionUSD:333,puntos:999}})
  assert.ok(result.includes(label),estado);assert.doesNotMatch(result,/data-private-player|\$\s*999|\$\s*333|¡Meta alcanzada!|aprobación de Flor/)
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
 assert.match(result,/Bienvenida real de Flor/);assert.doesNotMatch(result,/data-private-player/)
})
test('class progress is passed to the player and shown only when the new record is available',()=>{
 const props={onboarding:{estado:'activa'},clases:[{...clase,completada:true},{...clase,id:'clase_dos',completada:false}]}
 assert.doesNotMatch(html(props),/ · Completada| · Por ver/)
 const active=html({...props,registroProgreso:true});assert.match(active,/ · Completada/);assert.match(active,/ · Por ver/);assert.match(active,/data-registro="true" data-completada="true"/)
 assert.doesNotMatch(html({...props,onboarding:{estado:'sin_conectar'},registroProgreso:true}),/data-private-player| · Completada| · Por ver/)
})
test('revenue and commission remain separate, and milestones use the supplied revenue points only',()=>{
 const result=html({onboarding:{estado:'activa'},negocio:{facturacionUSD:1000,comisionUSD:75,puntos:300}})
 assert.match(result,/Mi facturación/);assert.match(result,/Mi comisión/);assert.match(result,/\$\s*1\.000/);assert.match(result,/\$\s*75/)
 assert.match(result,/1 USD facturado = 1 punto/);assert.match(result,/USD 1 = ARS 1\.700/)
 assert.match(result,/ARS 510\.000 de facturación/);assert.match(result,/ARS 1\.700\.000 de facturación/)
 assert.match(result,/Premio por definir/);assert.match(result,/Zapatillas GirlBlack/)
 assert.equal((result.match(/¡Meta alcanzada!/g)||[]).length,1)
 assert.match(result,/max="300" value="300"/);assert.match(result,/max="1000" value="300"/)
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
 const result=html({})
 for(const name of ['flor-bienvenida.webp','flor-encuentro.webp','comunidad-encuentro.webp','comunidad-socias.webp','flor-proximo-paso.webp']){
  assert.ok(result.includes('/reto-diciembre/'+name));assert.ok(fs.statSync(path.join(__dirname,'../public/reto-diciembre',name)).size>0)
 }
 assert.doesNotMatch(result,/reto-diciembre-editorial|Imagen ilustrativa|revolution-portada|Who.s next/i)
 assert.match(html({activos:{portadaSrc:'/portada-aprobada.webp'}}),/src="\/portada-aprobada.webp"/)
})
test('community permission and upgrade visibility control their respective entry points',()=>{
 assert.doesNotMatch(html({comunidad:{habilitada:false},mostrarUpgrade:false}),/href="\/comunidad"|socias-siguiente|flor-proximo-paso/)
 const enabled=html({comunidad:{habilitada:true}});assert.match(enabled,/href="\/comunidad"/);assert.match(enabled,/seis meses de acompañamiento/)
})
test('action links reject unsafe schemes and preserve the server supplied personal catalog',()=>{
 const unsafe=html({onboarding:{estado:'activa',catalogoUrl:'javascript:alert(1)'},brochureUrl:'javascript:alert(2)'})
 assert.doesNotMatch(unsafe,/javascript:/);assert.match(unsafe,/href="\/afiliadas\/catalogo-personal"/);assert.match(unsafe,/href="\/socias"/)
 const personal=html({onboarding:{estado:'activa',catalogoUrl:'/catalogo/mi-tienda'}});assert.match(personal,/href="\/catalogo\/mi-tienda"/)
})
test('class errors stay distinct from empty results and long content remains intact',()=>{
 assert.match(html({error:true,clases:null}),/role="alert"/);assert.match(html({error:true,clases:null}),/No pudimos cargar las clases/)
 const empty=html({clases:[]});assert.match(empty,/Todavía no hay clases publicadas/);assert.doesNotMatch(empty,/role="alert"/)
 const long='Título muy largo para comprobar el ajuste de una clase del Reto'.repeat(4)
 assert.ok(html({clases:[{...clase,titulo:long}]}).includes(long))
})
