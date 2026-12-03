/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports);return mod.exports}
const owner='00000000-0000-4000-8000-000000000001'
const simple=(label)=>props=>React.createElement('div',{'data-component':label,'data-automatic':String(props.automatic===true),'data-available':String(props.whopAvailable===true),'data-connected':String(props.whopConnected===true)})
function elements(node){if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(elements)]}
async function page({estado='aprobada',identityOwner=owner,available=true,record=null,alias=true,nativeLinks=[],eligible=true,reserved=true,privateSample=false,pilot=true,inscripta=true,afiliacion='verificada',merchantAvailable=false,merchantRequested=false,catalogState='lista',muestraEligible=true,muestraEnabled=true,codeEnabled=true,codeEligible=eligible,muestraAlias='tienda-ejemplo'}={}){
 const Mi=simple('Mi'),Muestra=simple('Muestra'),Single=simple('Single'),Native=simple('Native'),calls=[]
 const deps={'next/navigation':{redirect:value=>{throw Error(value)}},'./MuestraPersonal':{default:Muestra},'./MiCatalogoPersonal':{default:Mi},'./SingleCodeOwner':{default:Single},'./NativeLinksOwner':{default:Native},'@/lib/catalogo-personal-server':{leerMiCatalogoPersonal:async()=>({estado:catalogState,elegible:eligible,alias:reserved?{alias:'tienda-ejemplo',consentimiento:false,revision:1}:null}),leerMiMuestra:async()=>({muestra:alias?{alias:muestraAlias,publica:!privateSample,revision:1}:null,elegible:muestraEligible,habilitada:muestraEnabled})},'@/lib/whop-personal-native-links-server':{leerMisEnlacesNativos:async()=>({enabled:true,eligible:true,links:nativeLinks,products:[]})},'@/lib/whop-single-affiliate-server':{leerMiCodigoWhop:async()=>({enabled:codeEnabled,eligible:codeEligible,record,products:[],pilotAvailable:false})},'@/lib/reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado,usuariaId:owner})},'@/lib/whop-oauth-server':{leerMiIdentidadWhopVerificada:async()=>{calls.push('identity');return identityOwner?{ownerId:identityOwner,userId:'user_fixture'}:null},whopOAuthDisponibleParaMi:async()=>{calls.push('available');return available}}}
 deps['@/lib/whop-reto-merchant-admin-server']={leerMiSolicitudAfiliacionWhopReto:async()=>({available:merchantAvailable,requested:merchantRequested})}
 deps['@/lib/reto-experience']={retoExperienciaNuevaPara:id=>pilot&&id===owner}
 deps['@/lib/reto-affiliate-gate-server']={soyInscriptaRetoDiciembreValida:async()=>inscripta,leerMiAfiliacionReto:async()=>{calls.push('affiliate');return{estado:afiliacion}}}
 const tree=await load('src/app/afiliadas/catalogo-personal/page.tsx',deps).default()
 return{tree,calls,Mi,Muestra,Single,Native}
}
test('approved Reto cohort receives automatic owner flow and own verified Whop state',async()=>{
 const r=await page({record:{state:'revisada',binding:{userId:'user_fixture'}}}),all=elements(r.tree)
 for(const component of [r.Mi,r.Muestra,r.Single])assert.equal(all.find(n=>n.type===component).props.automatic,true)
 const single=all.find(n=>n.type===r.Single);assert.equal(single.props.whopAvailable,true);assert.equal(single.props.whopConnected,true);assert.equal(single.props.catalogoUrl,'/catalogo/tienda-ejemplo')
 assert.deepEqual(r.calls.sort(),['affiliate','available','identity'])
 assert.ok(all.findIndex(n=>n.type===r.Single)<all.findIndex(n=>n.type===r.Muestra))
 assert.ok(all.some(n=>n.props?.id==='conexion-whop'))
})
test('missing prerequisites show only the next real stage, with no Whop action until alias and consent are saved',async()=>{
 const noAlias=await page({eligible:false,reserved:false,alias:false}),na=elements(noAlias.tree)
 assert.equal(na.some(n=>n.type===noAlias.Single||n.type===noAlias.Native||n.type===noAlias.Muestra),false)
 const first=await page({reserved:false,alias:false}),f=elements(first.tree)
 assert.equal(f.some(n=>n.type===first.Single||n.type===first.Native),false)
 assert.equal(f.find(n=>n.type===first.Muestra).props.inicial,null)
 const privateSample=await page({privateSample:true}),ps=elements(privateSample.tree)
 assert.ok(ps.some(n=>n.type===privateSample.Muestra))
 assert.equal(ps.some(n=>n.type===privateSample.Single||n.type===privateSample.Native),false)
 const unavailable=await page({eligible:false}),u=elements(unavailable.tree)
 assert.equal(u.some(n=>n.type===unavailable.Single||n.type===unavailable.Native),false)
 assert.match(render(unavailable.tree),/no está disponible.*Actualizar estado/)
})
test('every valid automatic owner gets consent, verified next step, or a visible refresh when reads disagree',async()=>{
 const mismatchCases=[
  {reserved:false,privateSample:true}, // catalog reserved while page reads showcase
  {reserved:true,alias:false},
  {reserved:false,alias:true},
  {muestraAlias:'otra-tienda',privateSample:true},
  {muestraAlias:'otra-tienda'},
  {eligible:false,privateSample:true},
  {muestraEligible:false,privateSample:true},
  {muestraEnabled:false,privateSample:true},
  {reserved:false,alias:false,muestraEnabled:false},
  {codeEnabled:false},
  {codeEligible:false},
  {catalogState:'error'},
  {catalogState:'deshabilitado'}
 ]
 for(const config of mismatchCases){
  const r=await page(config),all=elements(r.tree),html=render(r.tree)
  assert.match(html,/no está disponible.*Actualizar estado/,JSON.stringify(config))
  assert.ok(all.some(n=>n.type==='a'&&n.props.href==='/afiliadas/catalogo-personal'),JSON.stringify(config))
  assert.equal(all.some(n=>n.type===r.Single),false,JSON.stringify(config))
  assert.equal(all.some(n=>n.type===r.Muestra&&n.props.inicial?.publica===false),false,JSON.stringify(config))
  if(config.privateSample)assert.equal(all.some(n=>n.type===r.Muestra),false,JSON.stringify(config))
 }
 const first=await page({identityOwner:null,reserved:false,alias:false})
 const consent=elements(first.tree).find(n=>n.type===first.Muestra);assert.ok(consent);assert.equal(consent.props.inicial,null)
 const privateOwner=await page({identityOwner:null,privateSample:true})
 assert.ok(elements(privateOwner.tree).find(n=>n.type===privateOwner.Muestra));assert.doesNotMatch(render(privateOwner.tree),/Actualizar estado/)
})
test('recovery keeps historical withdrawal available but disables the connection action when prerequisites change',async()=>{
 const r=await page({reserved:false,privateSample:true,record:{state:'pendiente',revision:4}}),all=elements(r.tree)
 const single=all.find(n=>n.type===r.Single);assert.ok(single);assert.equal(single.props.eligible,false)
 assert.match(render(r.tree),/Actualizar estado.*Gestionar conexión anterior/)
 assert.ok(all.some(n=>n.type==='details'&&!n.props.open&&elements(n).some(child=>child.type===r.Single&&child.props.eligible===false)))
})
test('no authenticated session redirects before reading OAuth or presenting a catalog action',async()=>{
 await assert.rejects(page({catalogState:'sin_sesion'}),/\/login\?next=%2Fafiliadas%2Fcatalogo-personal/)
})
test('revoked, survey-incomplete and unrelated cohorts retain legacy defaults without OAuth reads',async()=>{
 for(const estado of ['revocada','encuesta','sin_solicitud','deshabilitado','error']){
  const r=await page({estado}),single=elements(r.tree).find(n=>n.type===r.Single)
  assert.equal(single.props.automatic,false,estado);assert.equal(single.props.whopAvailable,false);assert.equal(single.props.whopConnected,false);assert.deepEqual(r.calls,[])
 }
})
test('pending valid pilot can connect Whop but reviewed alone never marks the catalog ready',async()=>{
 const r=await page({estado:'pendiente',afiliacion:'pendiente',record:{state:'revisada',binding:{userId:'user_fixture'}}}),all=elements(r.tree),single=all.find(n=>n.type===r.Single),muestra=all.find(n=>n.type===r.Muestra)
 assert.equal(single.props.automatic,true);assert.equal(single.props.whopAvailable,true);assert.equal(single.props.initialVerified,false);assert.equal(single.props.catalogoUrl,'/catalogo/tienda-ejemplo');assert.equal(muestra.props.catalogoHabilitado,false)
 const denied=await page({estado:'pendiente',inscripta:false});assert.equal(elements(denied.tree).find(n=>n.type===denied.Single).props.automatic,false);assert.deepEqual(denied.calls,[])
})
test('an approved cohort outside the pilot retains the legacy catalog with no OAuth prompt',async()=>{
 const r=await page({pilot:false}),all=elements(r.tree),single=all.find(n=>n.type===r.Single),mi=all.find(n=>n.type===r.Mi)
 assert.equal(single.props.automatic,false);assert.equal(single.props.whopAvailable,false);assert.equal(mi.props.retoEstado,undefined);assert.deepEqual(r.calls,[])
 assert.ok(all.findIndex(n=>n.type===r.Muestra)<all.findIndex(n=>n.type===r.Single))
})
test('a foreign or absent identity never looks connected, and unavailable OAuth is passed honestly',async()=>{
 for(const identityOwner of [null,'00000000-0000-4000-8000-000000000099']){
  const r=await page({identityOwner,available:false}),single=elements(r.tree).find(n=>n.type===r.Single)
  assert.equal(single.props.automatic,true);assert.equal(single.props.whopConnected,false);assert.equal(single.props.whopAvailable,false)
 }
})
test('historical original links retain withdrawal visibility with new manual submissions disabled',async()=>{
 const nativeLinks=[{productId:'prod_fixture',state:'aprobada',revision:1}],r=await page({nativeLinks}),history=elements(r.tree).find(n=>n.type===r.Native)
 assert.ok(history);assert.deepEqual(history.props.initial,nativeLinks);assert.equal(history.props.enabled,false);assert.equal(history.props.eligible,false)
})
const next={'next/navigation':{useRouter:()=>({refresh(){}})},'next/link':{default:({children,...props})=>{delete props.prefetch;return React.createElement('a',props,children)}}}
const rules={'@/lib/catalogo-personal':{aliasCatalogoPersonal:()=>true,esAliasPersonal:()=>true}}
test('Reto copy returns to the Reto and removes a second Flor approval; default legacy copy is preserved',()=>{
 const Component=load('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx',{...next,...rules}).default
 const props={inicial:{estado:'lista',elegible:true,alias:{alias:'mi-tienda',consentimiento:false,revision:1}},enlacesHabilitados:true}
 const automatic=render(React.createElement(Component,{...props,automatic:true})),legacy=render(React.createElement(Component,props))
 assert.match(automatic,/href="\/reto-diciembre"/);assert.match(automatic,/Volver al Reto/);assert.doesNotMatch(automatic,/Nombre reservado|mi-tienda|type="text"|Conectar mi cuenta|Afiliarme a MujerBlack|Flor revisará|Consultá con Flor|Una vez aprobada/)
 const first=render(React.createElement(Component,{inicial:{estado:'lista',elegible:true,alias:null},automatic:true}));assert.doesNotMatch(first,/Nombre de tu catálogo|type="text"|Reservar mi alias/)
 assert.match(legacy,/href="\/inicio"/);assert.match(legacy,/Flor revisará la vinculación/);assert.match(legacy,/Afiliarme a Flor en Whop/)
 const pending=render(React.createElement(Component,{inicial:{estado:'lista',elegible:false,alias:null},retoEstado:'pendiente'}));assert.match(pending,/No pudimos comprobar tu inscripción completa al Reto/);assert.match(pending,/Volver al Reto/);assert.doesNotMatch(pending,/type="text"|Flor revisará/)
})
test('automatic public view keeps informative consent and explains actual Whop verification',()=>{
 const Component=load('src/app/afiliadas/catalogo-personal/MuestraPersonal.tsx',next).default
 const props={inicial:{alias:'mi-tienda',publica:false,revision:1},elegible:true,habilitada:true,enlacesHabilitados:true}
 const automatic=render(React.createElement(Component,{...props,automatic:true})),legacy=render(React.createElement(Component,props))
 assert.match(automatic,/solo cuando Whop confirme tu afiliación/);assert.match(automatic,/catálogo informativo, sin atribución comercial/);assert.doesNotMatch(automatic,/aprobación de Flor|comisiones garantizadas/)
 const first=render(React.createElement(Component,{...props,inicial:null,automatic:true}));assert.match(first,/enlace único y permanente/);assert.match(first,/Después conectás Whop y solicitás tu afiliación/);assert.match(first,/Autorizar y continuar/);assert.match(first,/type="checkbox"/);assert.doesNotMatch(first,/type="text"|mi-tienda|Copiar enlace|Ver mi catálogo/)
 assert.match(legacy,/esperá la aprobación de Flor/)
})

test('first activation receives its consented catalog path but SSR keeps the CTA hidden until real verification',async()=>{
 const r=await page({estado:'pendiente',afiliacion:'sin_conectar',record:null}),single=elements(r.tree).find(n=>n.type===r.Single)
 assert.equal(single.props.initial,null);assert.equal(single.props.initialVerified,false);assert.equal(single.props.catalogoUrl,'/catalogo/tienda-ejemplo')
 const Component=load('src/app/afiliadas/catalogo-personal/SingleCodeOwner.tsx',{'@/lib/whop-single-affiliate':{parseSingleReferenceInput:()=>null}}).default
 assert.doesNotMatch(render(React.createElement(Component,single.props)),/Ver mi catálogo|Copiar enlace/)
 const privateSample=await page({privateSample:true});assert.equal(elements(privateSample.tree).some(n=>n.type===privateSample.Single),false)
})

test('merchant request state is passed only to the connected automatic Reto owner',async()=>{
 const config={merchantAvailable:true,merchantRequested:true}
 for(const [options,expected] of [[config,true],[{...config,identityOwner:null},false],[{...config,pilot:false},false]]){
  const r=await page(options),single=elements(r.tree).find(n=>n.type===r.Single);assert.equal(single.props.merchantAvailable,expected);assert.equal(single.props.merchantRequested,expected)
 }
})
