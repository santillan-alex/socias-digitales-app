/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},env={},extra=''){
 const mod={exports:{}}
 const js=ts.transpileModule(read(file)+extra,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','module','exports','fetch','navigator','window',js)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports,env.fetch,env.navigator,env.window)
 return mod.exports
}
function harness(file,props,deps={},env={},extra='',name='default'){
 const cells=[],refs=[];let i=0,j=0
 const hooks={useState(initial){const index=i++;if(!(index in cells))cells[index]=typeof initial==='function'?initial():initial;return[cells[index],value=>{cells[index]=typeof value==='function'?value(cells[index]):value}]},useRef(initial){const index=j++;return refs[index]??={current:initial}}}
 const component=load(file,{react:hooks,...deps},env,extra)[name]
 return{render(){i=0;j=0;return component(props)},cells}
}
function all(node){if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(all)]}
function text(node){if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return'';return React.Children.toArray(node.props?.children).map(text).join('')}
function control(tree,label){const result=all(tree).find(node=>['button','a'].includes(node.type)&&text(node)===label);assert.ok(result,'Control presente: '+label);return result}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
const ownerFile='src/app/afiliadas/catalogo-personal/SingleCodeOwner.tsx',cardsFile='src/components/reto-catalogo/WhopMirrorCards.tsx',adminFile='src/app/admin/whop-single-code/SingleCodeReview.tsx'
const native='https://whop.com/mujerblack/producto-fixture?a=fixture-A1'
const parser=value=>{
 const match=typeof value==='string'&&/^https:\/\/whop\.com\/mujerblack\/producto-fixture\?a=([A-Za-z0-9-]+)$/.exec(value)
 return match?{reference:value,code:match[1]}:value==='fixture-A1'?{reference:value,code:value}:null
}
const ownerDeps={'@/lib/whop-single-affiliate':{parseSingleReferenceInput:parser}}
const cardDeps={'@/lib/whop-public-catalog':{formatearARS:value=>value,enlaceProductoWhop:()=>true,fotoCatalogoPublica:()=>null,WHOP_MIRROR_CATEGORY_LABELS:{}}}
const record={ownerId:'owner-fixture',state:'pendiente',revision:3,reference:{reference:native,code:'fixture-A1'}}
const bound={sellerId:'biz_Fixture',affiliateId:'aff_Fixture',userId:'user_Fixture',code:'fixture-A1'}
const owner=(props={},env={})=>harness(ownerFile,{initial:null,enabled:true,eligible:true,...props},ownerDeps,env)

test('checkout navigation accepts only exact individual official checkout URLs, with separate Flor and personal shapes',()=>{
 const {checkoutURL}=load(cardsFile,cardDeps)
 const personal=['https://whop.com/checkout/ch_FixtureA1','https://whop.com/checkout/ch_FixtureA1/'],general=['https://whop.com/mujerblack/producto-fixture/checkout/plan_Fixture1/','https://whop.com/producto-fixture/checkout/plan_Fixture1','https://whop.com/checkout/plan_Fixture1']
 for(const url of personal){assert.equal(checkoutURL(url),url);assert.equal(checkoutURL(url,true),null)}
 for(const url of general){assert.equal(checkoutURL(url,true),url);assert.equal(checkoutURL(url),null)}
 for(const url of [null,1,native,native.replace('?a=','/?a='),' '+native,native+' ',native+'#x',native+'&utm_source=x',native+'&a=other',native.replace('fixture-A1',''),native.replace('https:','http:'),native.replace('whop.com','whop.com.evil.invalid'),native.replace('whop.com','evil.invalid@whop.com'),native.replace('whop.com','whop.com:443'),native.replace('mujerblack','other'),native.replace('producto-fixture','../producto-fixture'),native.replace('fixture-A1','fixture%2D1'),'https://whop.com/checkout/ch_fixture?x=1',general[0]+'?a=foo',general[0]+'#x',general[0].replace('https:','http:'),general[0].replace('mujerblack','other'),general[0].replace('producto-fixture','..'),general[0].replace('whop.com','whop.com.evil.invalid')]){assert.equal(checkoutURL(url),null,String(url));assert.equal(checkoutURL(url,true),null,String(url))}
})
test('personal catalog URLs stay on the current origin with a bounded alias',()=>{
 const {catalogoPersonalPath}=load(ownerFile,ownerDeps)
 for(const url of ['/catalogo/maria','/catalogo/maria-ventas'])assert.equal(catalogoPersonalPath(url),url)
 for(const url of [null,'https://evil.invalid/catalogo/maria','//evil.invalid/catalogo/maria','/catalogo/maria?next=evil','/catalogo/maria#x','/catalogo/../maria','/catalogo/maria%2fother','/catalogo/ab','/catalogo/'+ 'a'.repeat(33),'/catalogo/Maria','/catalogo/maria--ventas'])assert.equal(catalogoPersonalPath(url),null)
})
test('pending and reviewed screens describe real stages without claiming paid commissions',()=>{
 const pending=text(owner({initial:record,catalogoUrl:'/catalogo/maria'}).render())
 assert.match(pending,/Flor está revisando tu enlace/);assert.doesNotMatch(pending,/Ver mi catálogo|comisión confirmada|comisiones automáticas/)
 const tree=owner({initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/maria'}).render()
 assert.match(text(tree),/Conexión aprobada por Flor/);assert.equal(control(tree,'Ver mi catálogo').props.href,'/catalogo/maria')
 assert.doesNotMatch(text(tree),/comisión confirmada|comisiones automáticas/)
 const inactive=owner({initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/maria',eligible:false}).render()
 assert.doesNotMatch(text(inactive),/Ver mi catálogo|Copiar enlace/);assert.ok(control(inactive,'Retirar conexión'))
 const unsafe=owner({initial:{...record,state:'revisada'},catalogoUrl:'https://evil.invalid'}).render()
 assert.doesNotMatch(text(unsafe),/Ver mi catálogo|Copiar enlace/)
})
test('owner submit requires a full referral link and actual consent, not a raw code',async()=>{
 const calls=[],ui=owner({}, {fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return{ok:true,json:async()=>({record:{...record,revision:1}})}}})
 let tree=ui.render(),input=all(tree).find(node=>node.type==='input'&&node.props.type==='text')
 input.props.onChange({target:{value:'fixture-A1'}});tree=ui.render()
 all(tree).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}})
 assert.equal(control(ui.render(),'Enviar a Flor').props.disabled,true)
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='text').props.onChange({target:{value:native}})
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:false}})
 assert.equal(control(ui.render(),'Enviar a Flor').props.disabled,true)
 all(ui.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await settle();assert.equal(calls.length,0)
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}})
 const form=all(ui.render()).find(node=>node.type==='form');form.props.onSubmit({preventDefault(){}});form.props.onSubmit({preventDefault(){}});await settle()
 assert.equal(calls.length,1);assert.deepEqual(calls[0],{url:'/api/whop-single-code',body:{action:'submit',expected:null,consentVersion:2,reference:native}})
 assert.match(text(ui.render()),/Enlace enviado/);assert.doesNotMatch(text(ui.render()),/Conexión aprobada/)
})
test('uncertain owner save blocks repeated writes and offers a read-only reload',async()=>{
 let calls=0,reloads=0
 const ui=owner({}, {fetch:async()=>{calls++;return{ok:true,json:async()=>({record:{...record,revision:99}})}},window:{location:{reload(){reloads++}}}})
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='text').props.onChange({target:{value:native}})
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}})
 const form=all(ui.render()).find(node=>node.type==='form');form.props.onSubmit({preventDefault(){}});await settle()
 assert.match(text(ui.render()),/No pudimos comprobar el cambio/);assert.equal(control(ui.render(),'Enviar a Flor').props.disabled,true)
 all(ui.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await settle();assert.equal(calls,1)
 control(ui.render(),'Actualizar').props.onClick();assert.equal(reloads,1)
})
test('Reto verification accepts only the confirmed automatic transition for the submitted code',async()=>{
 for(const code of ['fixture-A1','different']){
  const ui=owner({automatic:true,whopConnected:true,catalogoUrl:'/catalogo/maria'},{fetch:async()=>({ok:true,json:async()=>({record:{...record,state:'revisada',revision:2,binding:{code}},diagnostic:'connection_verified'})})})
  all(ui.render()).find(node=>node.type==='input'&&node.props.type==='text').props.onChange({target:{value:native}})
  all(ui.render()).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}})
  all(ui.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await settle()
  if(code==='fixture-A1'){assert.match(text(ui.render()),/Vinculación verificada/);assert.match(text(ui.render()),/catálogo ya está listo/);assert.doesNotMatch(text(ui.render()),/Flor revisará|No pudimos comprobar/)}
  else{assert.match(text(ui.render()),/No pudimos comprobar/);assert.doesNotMatch(text(ui.render()),/Vinculación verificada/)}
 }
})
test('Reto pending owner connects Whop and checks only their own current pending revision',async()=>{
 for(const revision of [4,9]){
  let calls=0
  const ui=owner({initial:record,automatic:true,whopConnected:true},{fetch:async(url,options)=>{calls++;assert.equal(url,'/api/whop-single-code/reverify');assert.equal(options.method,'POST');assert.equal(options.body,undefined);return{ok:true,json:async()=>({record:{...record,state:'revisada',revision,binding:bound},diagnostic:'connection_verified'})}}})
  const check=control(ui.render(),'Comprobar vinculación');check.props.onClick();check.props.onClick();await settle();assert.equal(calls,1)
  if(revision===4){assert.match(text(ui.render()),/Vinculación verificada/);assert.doesNotMatch(text(ui.render()),/Flor está revisando/)}
  else{assert.match(text(ui.render()),/No pudimos comprobar la vinculación/);assert.doesNotMatch(text(ui.render()),/Vinculación verificada/)}
 }
 const disconnected=owner({initial:record,automatic:true,whopConnected:false,whopAvailable:true}).render()
 assert.ok(control(disconnected,'Conectar Whop'));assert.doesNotMatch(text(disconnected),/Comprobar vinculación/)
 const connect=all(disconnected).find(node=>node.type==='form');assert.equal(connect.props.action,'/api/whop/connect');assert.equal(connect.props.method,'post')
})
test('automatic pending feedback distinguishes affiliation status, provider availability, identity and enrollment without exposing raw diagnostics',async()=>{
 const cases=[
  ['whop_no_exact_match',/Whop todavía no muestra una afiliación activa/],['whop_incomplete',/no devolvió todos los datos/],
  ['whop_catalog_approval_required',/Falta la aprobación de Flor para ofrecer todo el catálogo/],
  ['whop_http_403',/no permitió consultar tu afiliación/],['whop_http_404',/no encontró el producto o la afiliación/],['whop_http_429',/limitando las consultas/],['whop_http_503',/no está respondiendo correctamente/],
  ['reference_stale',/no coincide con el catálogo vigente/],['whop_identity_mismatch',/pertenece a otra cuenta Whop/],['whop_account_in_use',/ya está vinculada a otro perfil/],
  ['reto_activation_unconfirmed',/todavía no se pudo confirmar la activación/],['reto_not_eligible',/inscripción o la visibilidad/],
  ['whop_http_503 secret-provider-body',null],['unknown-private-provider-output',null],['connection_verified',null]
 ]
 for(const [diagnostic,message] of cases){
  for(const submit of [true,false]){
   const ui=owner({initial:submit?null:record,automatic:true,whopConnected:true,catalogoUrl:'/catalogo/maria'},{fetch:async()=>({ok:true,json:async()=>({record:{...record,revision:submit?1:record.revision},diagnostic,error:'private-provider-error'})})})
   if(submit){all(ui.render()).find(n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:native}});all(ui.render()).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});all(ui.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}})}
   else control(ui.render(),'Comprobar vinculación').props.onClick()
   await settle();const tree=ui.render(),messageText=text(tree)
   assert.match(messageText,message??(submit?/Tu enlace quedó guardado/:/Tu vinculación todavía no se pudo confirmar/))
   assert.doesNotMatch(messageText,/private-provider|secret-provider|unknown-private|whop_http_|Vinculación verificada|catálogo ya está listo|Ver mi catálogo/)
   assert.equal(control(tree,'Comprobar vinculación').props.disabled,false)
  }
 }
 const legacy=owner({}, {fetch:async()=>({ok:true,json:async()=>({record:{...record,revision:1},diagnostic:'whop_no_exact_match'})})})
 all(legacy.render()).find(n=>n.type==='input'&&n.props.type==='text').props.onChange({target:{value:native}});all(legacy.render()).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});all(legacy.render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){}})
 await settle();assert.match(text(legacy.render()),/Flor revisará tu conexión/);assert.doesNotMatch(text(legacy.render()),/no muestra una afiliación activa/)
})
test('recognized non-success response explains an activation failure but blocks uncertain retries until read-only reload',async()=>{
 let calls=0;const ui=owner({initial:record,automatic:true,whopConnected:true,catalogoUrl:'/catalogo/maria'},{fetch:async()=>{calls++;return{ok:false,status:409,json:async()=>({diagnostic:'reto_activation_unconfirmed',record:{...record,state:'revisada',revision:4},error:'private-response'})}}})
 control(ui.render(),'Comprobar vinculación').props.onClick();await settle();const tree=ui.render()
 assert.match(text(tree),/todavía no se pudo confirmar la activación/);assert.doesNotMatch(text(tree),/Vinculación verificada|Ver mi catálogo|private-response/)
 assert.ok(control(tree,'Actualizar estado'));assert.doesNotMatch(text(tree),/Comprobar vinculación/);assert.equal(calls,1)
})
test('a reviewed row without confirmed Reto activation never displays automatic success',async()=>{
 const ui=owner({initial:record,automatic:true,whopConnected:true},{fetch:async()=>({ok:true,json:async()=>({record:{...record,state:'revisada',revision:4,binding:bound},diagnostic:'reto_activation_unconfirmed'})})})
 control(ui.render(),'Comprobar vinculación').props.onClick();await settle()
 assert.doesNotMatch(text(ui.render()),/Vinculación verificada|catálogo ya está listo/)
 assert.match(text(ui.render()),/todavía no se pudo confirmar/)
})
test('a prior manual review alone never becomes automatic verification on the owner screen',async()=>{
 const prior={...record,state:'revisada'}
 const ui=owner({initial:prior,automatic:true,whopConnected:true},{fetch:async()=>({ok:true,json:async()=>({record:prior,diagnostic:'whop_identity_required'})})})
 assert.doesNotMatch(text(ui.render()),/Vinculación verificada|Ver mi catálogo|Copiar enlace/)
 control(ui.render(),'Comprobar vinculación').props.onClick();await settle()
 assert.doesNotMatch(text(ui.render()),/Vinculación verificada|catálogo ya está listo/)
 const verified=owner({initial:prior,automatic:true,whopConnected:true,initialVerified:true,catalogoUrl:'/catalogo/maria'}).render()
 assert.match(text(verified),/Vinculación verificada/);assert.ok(control(verified,'Ver mi catálogo'))
})
test('a verified prior product proof labels the personal catalog without promising the entire catalog',()=>{
 const tree=owner({initial:{...record,state:'revisada',binding:{proofKind:'product_affiliate',proofProductId:'prod_Fixture'}},automatic:true,whopConnected:true,initialVerified:true,catalogoUrl:'/catalogo/maria'}).render()
 assert.match(text(tree),/Tu catálogo personal/);assert.match(text(tree),/algunos pueden requerir la aprobación general de Flor/)
 assert.doesNotMatch(text(tree),/¡Tu catálogo está listo!|catálogo completo disponible/)
 assert.equal(control(tree,'Ver mi catálogo').props.href,'/catalogo/maria');assert.ok(control(tree,'Copiar enlace'))
})
test('catalog copy confirms only after clipboard success and uses the current origin',async()=>{
 let finish,copied
 const ui=owner({initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/maria'}, {navigator:{clipboard:{writeText:value=>{copied=value;return new Promise(resolve=>{finish=resolve})}}},window:{location:{origin:'https://app.sociasdigitales.com'}}})
 control(ui.render(),'Copiar enlace').props.onClick();assert.equal(copied,'https://app.sociasdigitales.com/catalogo/maria')
 assert.ok(control(ui.render(),'Copiando…'));assert.doesNotMatch(text(ui.render()),/Enlace copiado\./)
 finish();await settle();assert.ok(control(ui.render(),'Copiado'));assert.match(text(ui.render()),/Enlace copiado\./)
})
test('clipboard failure remains an error with a manual copy fallback',async()=>{
 const ui=owner({initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/maria'}, {navigator:{clipboard:{writeText:async()=>{throw Error()}}},window:{location:{origin:'https://app.sociasdigitales.com'}}})
 control(ui.render(),'Copiar enlace').props.onClick();await settle()
 assert.match(text(ui.render()),/No pudimos copiarlo/);assert.doesNotMatch(text(ui.render()),/Enlace copiado\./);assert.ok(control(ui.render(),'Copiar enlace'))
})
test('withdrawal invalidates a clipboard operation still in flight',async()=>{
 let finish
 const ui=owner({initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/maria'}, {navigator:{clipboard:{writeText:()=>new Promise(resolve=>{finish=resolve})}},window:{location:{origin:'https://app.sociasdigitales.com'}},fetch:async()=>({ok:true,json:async()=>({record:{...record,state:'retirada',revision:4}})})})
 control(ui.render(),'Copiar enlace').props.onClick();control(ui.render(),'Retirar conexión').props.onClick();await settle();finish();await settle()
 assert.match(text(ui.render()),/Conexión retirada/);assert.doesNotMatch(text(ui.render()),/Enlace copiado\./)
})
test('admin approval requires attestation and a current alias, then checks the exact readback',async()=>{
 const calls=[],ui=harness(adminFile,{initial:[{...record,alias:'maria'}]}, {}, {fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return{ok:true,json:async()=>({record:{...record,state:'revisada',revision:4}})}}})
 assert.equal(control(ui.render(),'Aprobar conexión').props.disabled,true)
 control(ui.render(),'Aprobar conexión').props.onClick();await settle();assert.equal(calls.length,0)
 all(ui.render()).find(node=>node.type==='input').props.onChange({target:{checked:true}})
 const approve=control(ui.render(),'Aprobar conexión');approve.props.onClick();approve.props.onClick();await settle()
 assert.equal(calls.length,1);assert.deepEqual(calls[0].body,{ownerId:record.ownerId,expected:3,decision:'revisada',confirmed:true})
 assert.match(text(ui.render()),/El catálogo usará su código en los productos autorizados/);assert.doesNotMatch(text(ui.render()),/No habilita ventas automáticas/)
 const noAlias=harness(adminFile,{initial:[{...record,alias:null}]}).render();assert.equal(control(noAlias,'Aprobar conexión').props.disabled,true)
})
test('ambiguous admin response blocks another review without claiming approval',async()=>{
 let calls=0,reloads=0
 const ui=harness(adminFile,{initial:[{...record,alias:'maria'}]}, {}, {fetch:async()=>{calls++;return{ok:true,json:async()=>({record:{...record,state:'revisada',revision:7}})}},window:{location:{reload(){reloads++}}}})
 all(ui.render()).find(node=>node.type==='input').props.onChange({target:{checked:true}})
 control(ui.render(),'Aprobar conexión').props.onClick();await settle()
 assert.equal(control(ui.render(),'Aprobar conexión').props.disabled,true);assert.equal(all(ui.render()).find(node=>node.type==='input').props.disabled,true)
 assert.doesNotMatch(text(ui.render()),/Conexión aprobada\./);control(ui.render(),'Rechazar').props.onClick();await settle();assert.equal(calls,1)
 control(ui.render(),'Actualizar y comprobar').props.onClick();assert.equal(reloads,1)
})
test('Reto merchant approval requires explicit confirmation, exactly one request, and does not promise the Reto was activated',async()=>{
 const calls=[],row={...record,alias:'maria',merchantApproval:'ready',reference:{reference:'fixture-A1',code:'fixture-A1'}}
 const ui=harness(adminFile,{initial:[row]},{},{fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return{ok:true,json:async()=>({estado:'created'})}}})
 let tree=ui.render();assert.match(text(tree),/Cuenta Whop: @fixture-A1/);assert.doesNotMatch(text(tree),/Aprobar conexión|Rechazar/)
 assert.equal(control(tree,'Aceptar solicitud').props.disabled,true);control(tree,'Aceptar solicitud').props.onClick();await settle();assert.equal(calls.length,0)
 all(tree).find(n=>n.type==='input').props.onChange({target:{checked:true}})
 const approval=control(ui.render(),'Aceptar solicitud');approval.props.onClick();approval.props.onClick();await settle();approval.props.onClick();await settle()
 assert.deepEqual(calls,[{url:'/api/admin/whop-reto-merchant-approval',body:{ownerId:record.ownerId,expected:3,confirmed:true}}])
 tree=ui.render();assert.match(text(tree),/Afiliación confirmada en Whop/);assert.match(text(tree),/sin otra aprobación de Flor/);assert.doesNotMatch(text(tree),/Aceptar solicitud|Reto aprobado|Aprobar conexión|Rechazar/)
})
test('new Reto rows never expose legacy review and unavailable or prior attempted rows expose no approval action',()=>{
 for(const merchantApproval of ['waiting','attempt_exists','disabled','created','already_active','blocked','identity_unconfirmed','read_unavailable','write_denied','write_unconfirmed','claimed','unavailable']){
  const tree=harness(adminFile,{initial:[{...record,alias:'maria',merchantApproval}]}).render()
  assert.doesNotMatch(text(tree),/Aceptar solicitud|Aprobar conexión|Rechazar/);assert.equal(all(tree).some(n=>n.type==='input'),false)
 }
 const noAlias=harness(adminFile,{initial:[{...record,alias:null,merchantApproval:'ready'}]}).render();assert.equal(control(noAlias,'Aceptar solicitud').props.disabled,true)
})
test('uncertain merchant response does not expose provider content nor authorize a repeated write',async()=>{
 let calls=0;const ui=harness(adminFile,{initial:[{...record,alias:'maria',merchantApproval:'ready'}]}, {}, {fetch:async()=>{calls++;return{ok:false,json:async()=>({estado:'private-provider-message'})}}})
 all(ui.render()).find(node=>node.type==='input').props.onChange({target:{checked:true}})
 const approval=control(ui.render(),'Aceptar solicitud');approval.props.onClick();await settle();approval.props.onClick();await settle()
 assert.equal(calls,1);assert.doesNotMatch(text(ui.render()),/private-provider|Afiliación confirmada en Whop|Aceptar solicitud/);assert.ok(control(ui.render(),'Actualizar y comprobar'))
})
test('fresh Reto member can request official affiliation from own connected account with distinct explicit consent and no fabricated URL',async()=>{
 const calls=[],raw={...record,revision:1,reference:{reference:'fixture-A1',code:'fixture-A1'}},ui=owner({automatic:true,whopConnected:true,merchantAvailable:true},{fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return{ok:true,json:async()=>({record:raw,merchantRequested:true})}}})
 let tree=ui.render(),request=control(tree,'Enviar solicitud a Flor')
 assert.equal(request.props.disabled,true);request.props.onClick();await settle();assert.equal(calls.length,0)
 const checkboxes=all(tree).filter(n=>n.type==='input'&&n.props.type==='checkbox')
 checkboxes[1].props.onChange({target:{checked:true}});assert.equal(control(ui.render(),'Enviar solicitud a Flor').props.disabled,true)
 checkboxes[0].props.onChange({target:{checked:true}})
 request=control(ui.render(),'Enviar solicitud a Flor');request.props.onClick();request.props.onClick();await settle();request.props.onClick();await settle()
 assert.deepEqual(calls,[{url:'/api/whop-reto-merchant-approval/request',body:{confirmed:true,expected:null,consentVersion:1}}])
 tree=ui.render();assert.match(text(tree),/solicitud de afiliación está registrada/);assert.ok(control(tree,'Comprobar vinculación'));assert.doesNotMatch(text(tree),/Enviar solicitud a Flor|Ver mi catálogo|Vinculación verificada/)
})
test('merchant intake stays gated to own connected Reto, available and unrequested, retaining native link reverify',()=>{
 const allOn={automatic:true,whopConnected:true,merchantAvailable:true}
 for(const delta of [{automatic:false},{whopConnected:false},{merchantAvailable:false},{merchantRequested:true},{eligible:false},{enabled:false},{initial:{...record,state:'revisada'},initialVerified:true}]){
  assert.doesNotMatch(text(owner({...allOn,...delta}).render()),/Enviar solicitud a Flor/)
 }
 const pending=owner({...allOn,initial:record}).render()
 assert.ok(control(pending,'Comprobar vinculación'));assert.doesNotMatch(text(pending),/Enviar solicitud a Flor/)
 const requested=owner({...allOn,initial:{...record,reference:{reference:'fixture-A1',code:'fixture-A1'}},merchantRequested:true}).render()
 assert.match(text(requested),/solicitud de afiliación está registrada/);assert.ok(control(requested,'Comprobar vinculación'));assert.doesNotMatch(text(requested),/Enviar solicitud a Flor|Ver mi catálogo/)
})
test('merchant intake accepts reviewed only with exact verification and revision; uncertainty requires refresh',async()=>{
 for(const verified of [true,false]){
  const ui=owner({automatic:true,whopConnected:true,merchantAvailable:true,catalogoUrl:'/catalogo/maria'},{fetch:async()=>({ok:true,json:async()=>({record:{...record,revision:2,state:'revisada',reference:{reference:'fixture-A1',code:'fixture-A1'},binding:{code:'fixture-A1'}},diagnostic:verified?'connection_verified':'unknown-provider-text',merchantRequested:true})})})
  all(ui.render()).filter(n=>n.type==='input'&&n.props.type==='checkbox')[0].props.onChange({target:{checked:true}})
  control(ui.render(),'Enviar solicitud a Flor').props.onClick();await settle()
  const tree=ui.render()
  if(verified){assert.match(text(tree),/Vinculación verificada/);assert.ok(control(tree,'Ver mi catálogo'))}
  else{assert.match(text(tree),/No pudimos confirmar tu solicitud/);assert.ok(control(tree,'Actualizar estado'));assert.doesNotMatch(text(tree),/Vinculación verificada|Ver mi catálogo|unknown-provider-text|Enviar solicitud a Flor/)}
 }
})
function buy(env,props={}){return harness(cardsFile,{alias:'maria',id:'prod_fixture',onAgotado:()=>{},...props},cardDeps,env,'\nexports.__PersonalBuy=PersonalBuy;','__PersonalBuy')}
test('personal and Flor buy use exact one-product POST and navigate only to confirmed individual checkout',async()=>{
 for(const [general,alias,path,url,label] of [[false,'maria','/api/catalogo/maria/checkout','https://whop.com/checkout/ch_Fixture1','Comprar'],[true,undefined,'/api/catalogo/publico/checkout-general','https://whop.com/mujerblack/producto-fixture/checkout/plan_Fixture1/','Comprar en Whop']]){
  let finish;const requests=[],assigned=[]
  const ui=buy({fetch:(u,opts)=>{requests.push([u,opts.method,JSON.parse(opts.body),opts.credentials,opts.cache]);return new Promise(resolve=>{finish=()=>resolve({ok:true,json:async()=>({url})})})},window:{location:{assign:url=>assigned.push(url)}}},{general,alias})
  const button=control(ui.render(),label);button.props.onClick();button.props.onClick()
  assert.deepEqual(requests,[[path,'POST',{productId:'prod_fixture'},'same-origin','no-store']]);assert.ok(control(ui.render(),'Comprobando…'));finish();await settle();assert.deepEqual(assigned,[url])
 }
})
test('invalid or lost checkout responses never navigate or repeat a possibly ambiguous request',async()=>{
 for(const response of [{ok:true,json:async()=>({url:native})},{ok:true,json:async()=>({url:'https://whop.com/checkout/plan_fixture'})},{ok:true,json:async()=>({url:'https://whop.com/checkout/ch_fixture',mode:'native'})},{ok:false,json:async()=>({url:'https://whop.com/checkout/ch_fixture'})},null]){
  let calls=0,reloads=0;const assigned=[]
  const ui=buy({fetch:async()=>{calls++;if(!response)throw Error();return response},window:{location:{assign:url=>assigned.push(url),reload(){reloads++}}}})
  const button=control(ui.render(),'Comprar');button.props.onClick();await settle();control(ui.render(),'Comprar').props.onClick();await settle()
  assert.equal(calls,1);assert.deepEqual(assigned,[]);assert.equal(control(ui.render(),'Comprar').props.disabled,true);assert.match(text(ui.render()),/No pudimos comprobar el enlace/)
  control(ui.render(),'Actualizar y reintentar').props.onClick();assert.equal(reloads,1)
 }
})
test('Flor never falls back to native detail or a personal checkout and sold out is explicit',async()=>{
 for(const response of [{ok:true,json:async()=>({url:native})},{ok:true,json:async()=>({url:'https://whop.com/checkout/ch_fixture'})},{ok:false,status:422,json:async()=>({diagnostic:'product_sold_out'})}]){
  const assigned=[];let soldOut=0;const ui=buy({fetch:async()=>response,window:{location:{assign:u=>assigned.push(u)}}},{general:true,alias:undefined,onAgotado:()=>{soldOut++}})
  control(ui.render(),'Comprar en Whop').props.onClick();await settle();assert.deepEqual(assigned,[])
  if(response.status===422)assert.equal(soldOut,1) // The enclosing MirrorCard now replaces this control with its disabled sold-out action.
  else{assert.equal(soldOut,0);assert.equal(control(ui.render(),'Comprar en Whop').props.disabled,true)}
 }
})
test('alias reservation refreshes the next stage only after the saved revision is confirmed',async()=>{
 for(const revision of [1,9]){
  let refreshes=0
  const deps={'next/link':props=>React.createElement('a',props),'next/navigation':{useRouter:()=>({refresh(){refreshes++}})},'@/lib/catalogo-personal':{aliasCatalogoPersonal:value=>value==='maria',esAliasPersonal:value=>value?.alias==='maria'}}
  const ui=harness('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx',{inicial:{estado:'lista',elegible:true,alias:null},enlacesHabilitados:true},deps,{window:{confirm:()=>true},fetch:async()=>({ok:true,json:async()=>({alias:{alias:'maria',consentimiento:false,revision}})})})
  all(ui.render()).find(node=>node.type==='input').props.onChange({target:{value:'maria'}})
  await all(ui.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}})
  assert.equal(refreshes,revision===1?1:0)
 }
})
test('first guided consent creates an assigned link with one exact POST, no student alias input and no early publication link',async()=>{
 for(const result of [{alias:'socia-'+'a'.repeat(24),publica:true,revision:2},{alias:'https://fixture.invalid',publica:true,revision:2}]){
  const calls=[];let refreshes=0
  const ui=harness('src/app/afiliadas/catalogo-personal/MuestraPersonal.tsx',{inicial:null,elegible:true,habilitada:true,automatic:true},{'next/navigation':{useRouter:()=>({refresh(){refreshes++}})}},{fetch:async(url,options)=>{calls.push([url,JSON.parse(options.body)]);return {ok:true,json:async()=>({muestra:result})}}})
  let tree=ui.render();assert.equal(all(tree).some(n=>n.type==='input'&&n.props.type==='text'),false);assert.equal(control(tree,'Autorizar y continuar').props.disabled,true)
  control(tree,'Autorizar y continuar').props.onClick();await settle();assert.equal(calls.length,0)
  all(ui.render()).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}})
  tree=ui.render();control(tree,'Autorizar y continuar').props.onClick();control(tree,'Autorizar y continuar').props.onClick();await settle()
  assert.deepEqual(calls,[['/api/catalogo-personal/automatico',{publica:true,consentVersion:3}]])
  assert.equal(refreshes,result.alias.startsWith('socia-')?1:0);assert.doesNotMatch(text(ui.render()),/Ver mi catálogo|Copiar enlace/)
 }
 const ready=owner({automatic:true,whopConnected:true,initialVerified:true,initial:{...record,state:'revisada'},catalogoUrl:'/catalogo/alex-santillan'}).render()
 assert.match(text(ready),/https:\/\/app\.sociasdigitales\.com\/catalogo\/alex-santillan/)
})
test('long references wrap and interactive forms retain accessible mobile targets',()=>{
 const html=renderToStaticMarkup(owner().render())
 assert.match(html,/aria-label="Vinculación de tu catálogo"/);assert.match(html,/id="enlace-whop-personal"/);assert.match(html,/text-base/);assert.match(html,/min-h-11/)
 const admin=renderToStaticMarkup(harness(adminFile,{initial:[{...record,alias:'maria'}]}).render())
 assert.match(admin,/break-all/);assert.match(admin,/min-h-11/)
})

async function catalogPage({single=true,eligible=true,links=[],native=true}={}){
 const Mi=()=>null,Muestra=()=>null,Single=()=>null,Native=()=>null
 const deps={'next/navigation':{redirect(){throw Error('unexpected redirect')}},'./MuestraPersonal':{default:Muestra},'./MiCatalogoPersonal':{default:Mi},'./NativeLinksOwner':{default:Native},'./SingleCodeOwner':{default:Single},'@/lib/catalogo-personal-server':{leerMiCatalogoPersonal:async()=>({estado:'lista',elegible:true,alias:null}),leerMiMuestra:async()=>({muestra:{alias:'maria',publica:true,revision:2},elegible:true,habilitada:true})},'@/lib/whop-personal-native-links-server':{leerMisEnlacesNativos:async()=>({enabled:native,eligible:true,products:[],links})},'@/lib/whop-single-affiliate-server':{leerMiCodigoWhop:async()=>({enabled:single,eligible,products:[],record:null,pilotAvailable:false})}}
 deps['@/lib/whop-reto-merchant-admin-server']={leerMiSolicitudAfiliacionWhopReto:async()=>({available:false,requested:false})}
 deps['@/lib/reto-diciembre-server']={estadoRetoDiciembre:async()=>({estado:'sin_solicitud'})}
 deps['@/lib/whop-oauth-server']={leerMiIdentidadWhopVerificada:async()=>null,whopOAuthDisponibleParaMi:async()=>false}
 deps['@/lib/reto-experience']={retoExperienciaNuevaPara:()=>false}
 deps['@/lib/reto-affiliate-gate-server']={soyInscriptaRetoDiciembreValida:async()=>false,leerMiAfiliacionReto:async()=>({estado:'sin_acceso'})}
 const tree=await load('src/app/afiliadas/catalogo-personal/page.tsx',deps).default()
 return{tree,Mi,Muestra,Single,Native}
}
test('one-link flow takes precedence without exposing a second manual form',async()=>{
 const {tree,Mi,Muestra,Single,Native}=await catalogPage({native:false})
 assert.equal(all(tree).find(node=>node.type===Mi).props.enlacesHabilitados,true)
 assert.equal(all(tree).find(node=>node.type===Muestra).props.enlacesHabilitados,true)
 assert.ok(all(tree).find(node=>node.type===Single));assert.equal(all(tree).some(node=>node.type===Native),false)
})
test('prior manual authorizations stay visible with withdrawal available while new manual submissions close',async()=>{
 const links=['pendiente','aprobada','rechazada','retirada'].map((state,index)=>({productId:'prod_fixture'+index,url:native,state,revision:1,showcaseRevision:2}))
 const {tree,Native}=await catalogPage({links})
 const history=all(tree).find(node=>node.type==='details');assert.ok(history);assert.equal(history.props.open,true);assert.match(text(history),/Enlaces anteriores/)
 const block=all(history).find(node=>node.type===Native);assert.deepEqual(block.props.initial,links);assert.equal(block.props.enabled,false);assert.equal(block.props.eligible,false)
 const dependencies={'@/lib/whop-personal-native-links':{parseNativeLinkBatch:()=>null,nativeBatchCoverage:()=>({mixed:false,total:0,saved:0,approved:0,missing:[]}),NATIVE_LINK_MAX:30,NATIVE_PASTE_MAX:100000}}
 const historical=harness('src/app/afiliadas/catalogo-personal/NativeLinksOwner.tsx',block.props,dependencies).render()
 assert.equal(all(historical).some(node=>node.type==='form'),false)
 assert.equal(all(historical).filter(node=>node.type==='button'&&text(node)==='Retirar enlace').length,3)
})
test('legacy manual linking remains available when the one-link flow is disabled or ineligible',async()=>{
 for(const options of [{single:false},{eligible:false}]){
  const {tree,Native,Single}=await catalogPage(options)
  const block=all(tree).find(node=>node.type===Native);assert.ok(block);assert.equal(block.props.enabled,true);assert.equal(block.props.eligible,true)
  assert.equal(all(tree).some(node=>node.type===Single),false)
 }
})
test('public catalog consent remains informative and does not imply Whop approval',()=>{
 const Component=load('src/app/afiliadas/catalogo-personal/MuestraPersonal.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})}}).default
 const html=renderToStaticMarkup(React.createElement(Component,{inicial:{alias:'maria',publica:false,revision:1},elegible:true,habilitada:true,enlacesHabilitados:true}))
 assert.match(html,/esperá la aprobación de Flor/);assert.match(html,/catálogo informativo, sin atribución comercial/);assert.doesNotMatch(html,/Whop está aprobado|comisiones garantizadas/)
})

test('first automatic activation reveals the already consented catalog only after confirmed success',async()=>{
 const ui=owner({initial:null,automatic:true,whopConnected:true,initialVerified:false,catalogoUrl:'/catalogo/maria'},{fetch:async()=>({ok:true,json:async()=>({record:{...record,state:'revisada',revision:2,binding:{code:'fixture-A1'}},diagnostic:'connection_verified'})})})
 assert.doesNotMatch(text(ui.render()),/Ver mi catálogo|Copiar enlace/)
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='text').props.onChange({target:{value:native}})
 all(ui.render()).find(node=>node.type==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:true}})
 all(ui.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await settle()
 assert.match(text(ui.render()),/Vinculación verificada/);assert.equal(control(ui.render(),'Ver mi catálogo').props.href,'/catalogo/maria')
})

test('automatic Reto prioritizes connecting/account-level affiliation; pasting a product is optional legacy fallback',()=>{
 const disconnected=owner({automatic:true,whopConnected:false,whopAvailable:true}).render()
 assert.ok(control(disconnected,'Conectar Whop'));assert.doesNotMatch(text(disconnected),/Tu enlace de Whop|Activar mi catálogo/)
 const connected=owner({automatic:true,whopConnected:true,merchantAvailable:true}).render()
 assert.ok(control(connected,'Enviar solicitud a Flor'));const fallback=all(connected).find(n=>n.type==='details'&&text(n).includes('Vinculación anterior con un enlace'))
 assert.ok(fallback);assert.notEqual(fallback.props.open,true);assert.ok(all(fallback).some(n=>n.type==='input'&&n.props.id==='enlace-whop-personal'))
 assert.match(text(connected),/No necesitás copiar los enlaces de los productos/)
 const legacy=owner({automatic:false}).render();assert.ok(all(legacy).some(n=>n.type==='input'&&n.props.id==='enlace-whop-personal'))
})

function visibleNodes(node){
 if(!node||typeof node!=='object')return[]
 const children=React.Children.toArray(node.props?.children)
 return[node,...(node.type==='details'&&!node.props.open?children.filter(n=>n?.type==='summary'):children).flatMap(visibleNodes)]
}
function primaryLabels(tree){return visibleNodes(tree).filter(n=>n.type==='button'&&n.props.className?.includes('bg-[#294A38]')).map(text)}
test('returning from Whop makes the separate final request prominent; no submission occurs without consent',async()=>{
 let calls=0
 const ui=owner({automatic:true,whopConnected:true,merchantAvailable:true},{fetch:async()=>{calls++;throw Error()}})
 let tree=ui.render(),visible=visibleNodes(tree)
 assert.match(text(tree),/Último paso: solicitá tu afiliación/)
 assert.match(text(tree),/Cuenta Whop conectada/)
 assert.match(text(tree),/Para que Flor reciba tu solicitud, marcá la autorización/)
 let button=control(tree,'Enviar solicitud a Flor');assert.equal(button.props.disabled,true)
 button.props.onClick();await settle();assert.equal(calls,0)
 const consent=visible.find(n=>n.type==='input'&&n.props.type==='checkbox')
 assert.ok(consent);consent.props.onChange({target:{checked:true}})
 tree=ui.render();assert.equal(control(tree,'Enviar solicitud a Flor').props.disabled,false)
 assert.equal(calls,0);assert.deepEqual(primaryLabels(tree),['Enviar solicitud a Flor'])
 const requested=owner({automatic:true,whopConnected:true,merchantAvailable:true,merchantRequested:true,initial:record}).render()
 assert.match(text(requested),/Último paso: comprobá tu afiliación/);assert.match(text(requested),/solicitud de afiliación está registrada para Flor/)
 assert.deepEqual(primaryLabels(requested),['Comprobar vinculación'])
 const recovery=owner({automatic:true,whopConnected:true,merchantAvailable:false}).render()
 assert.match(text(recovery),/Conectar tu cuenta no envía la solicitud a Flor/);assert.deepEqual(primaryLabels(recovery),['Actualizar estado'])
})
test('automatic Reto presents one primary action for every step and keeps optional links inside closed help',()=>{
 const base={automatic:true,whopAvailable:true,merchantAvailable:true,catalogoUrl:'/catalogo/maria'}
 const cases=[
  [{whopConnected:false},'Conectar Whop'],
  [{whopConnected:true},'Enviar solicitud a Flor'],
  [{whopConnected:true,initial:record},'Comprobar vinculación'],
  [{whopConnected:true,initial:record,merchantRequested:true},'Comprobar vinculación'],
  [{whopConnected:true,initial:{...record,state:'revisada'},initialVerified:true},'Copiar enlace'],
  [{whopConnected:true,merchantAvailable:false},'Actualizar estado'],
  [{whopConnected:false,whopAvailable:false},'Actualizar estado']
 ]
 for(const [options,label] of cases){
  const tree=owner({...base,...options}).render()
  assert.deepEqual(primaryLabels(tree),[label])
  assert.equal(visibleNodes(tree).some(n=>n.type==='input'&&n.props.id==='enlace-whop-personal'),false)
  assert.equal(visibleNodes(tree).some(n=>n.type==='button'&&text(n)==='Retirar conexión'),false)
 }
})
test('merchant rejection gives only an exact safe diagnostic and a read-only recovery action',async()=>{
 for(const [estado,pattern] of [['identity_unconfirmed',/comprobar tu identidad/],['denied',/comprobar tu acceso/],['blocked',/estado de tu vinculación cambió/],['invalid_request',/procesar la solicitud/],['unavailable',/confirmar tu solicitud/],['private-provider-response',/confirmar tu solicitud/]]){
  let calls=0,reload=0
  const ui=owner({automatic:true,whopConnected:true,merchantAvailable:true},{window:{location:{reload(){reload++}}},fetch:async()=>{calls++;return{ok:false,status:409,json:async()=>({estado,error:'provider-sensitive-data'})}}})
  visibleNodes(ui.render()).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}})
  const button=control(ui.render(),'Enviar solicitud a Flor');button.props.onClick();button.props.onClick();await settle()
  const tree=ui.render()
  assert.deepEqual(primaryLabels(tree),['Actualizar estado']);assert.match(text(tree),pattern);assert.doesNotMatch(text(tree),/private-provider|provider-sensitive|Enviar solicitud a Flor|Ver mi catálogo/)
  control(tree,'Actualizar estado').props.onClick();assert.equal(reload,1);assert.equal(calls,1)
 }
})
test('durably registered merchant request survives transient affiliate verification and shows check, not another request',async()=>{
 const pending={...record,revision:1,reference:{reference:'fixture-A1',code:'fixture-A1'}},calls=[]
 const ui=owner({automatic:true,whopConnected:true,merchantAvailable:true,catalogoUrl:'/catalogo/maria'},{fetch:async(url)=>{calls.push(url);return{ok:true,json:async()=>({record:pending,merchantRequested:true,diagnostic:'whop_verification_unavailable'})}}})
 visibleNodes(ui.render()).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}})
 control(ui.render(),'Enviar solicitud a Flor').props.onClick();await settle()
 const result=ui.render();assert.deepEqual(primaryLabels(result),['Comprobar vinculación'])
 assert.match(text(result),/solicitud de afiliación está registrada/);assert.doesNotMatch(text(result),/Enviar solicitud a Flor|Ver mi catálogo|Vinculación verificada/);assert.deepEqual(calls,['/api/whop-reto-merchant-approval/request'])
})
test('a new visibility authorization never labels an older connection ready; offers explicit safe revalidation without withdrawal',()=>{
 const props={automatic:true,whopConnected:true,merchantAvailable:true,initial:{...record,state:'revisada',showcaseRevision:2,binding:bound},showcaseRevision:3,initialVerified:true,catalogoUrl:'/catalogo/maria'}
 const tree=owner(props).render()
 assert.deepEqual(primaryLabels(tree),['Revalidar mi catálogo'])
 assert.match(text(tree),/Al revalidar, autorizás a Socias/)
 assert.doesNotMatch(text(tree),/Vinculación verificada|Ver mi catálogo|Copiar enlace|Comprobar vinculación|Enviar solicitud a Flor|Retirar conexión anterior/)
 for(const initial of [{...props.initial,binding:null},{...props.initial,binding:{...bound,proofKind:'product_affiliate',proofProductId:'prod_Fixture'}},{...props.initial,state:'pendiente',binding:null}]){
  const unsupported=owner({...props,initial}).render();assert.deepEqual(primaryLabels(unsupported),['Actualizar estado']);assert.doesNotMatch(text(unsupported),/Revalidar mi catálogo|Retirar conexión anterior/)
 }
 const reconnect=owner({...props,whopConnected:false,whopAvailable:true}).render()
 assert.match(text(reconnect),/misma cuenta personal de Whop/);assert.doesNotMatch(text(reconnect),/o creá una|Retirar conexión anterior/)
})

test('exact denied checkout permission is described without exposing provider data or navigating',async()=>{
 const assigned=[];const ui=buy({fetch:async()=>({ok:false,status:422,json:async()=>({diagnostic:'permission_application_required',error:'PRIVATE-SYNTHETIC-PROVIDER-BODY'})}),window:{location:{assign:url=>assigned.push(url)}}})
 control(ui.render(),'Comprar').props.onClick();await settle();const tree=ui.render();assert.deepEqual(assigned,[]);assert.match(text(tree),/Este producto todavía no está habilitado para comprar desde este catálogo/);assert.doesNotMatch(text(tree),/permission_application_required|PRIVATE-SYNTHETIC|No pudimos comprobar el enlace/);assert.equal(control(tree,'Comprar').props.disabled,true)
})

test('stale reviewed owner revalidates exact consent and the same existing binding, code and public alias with one write',async()=>{
 const initial={...record,state:'revisada',showcaseRevision:2,binding:bound},next={...initial,revision:4,showcaseRevision:3},requests=[]
 const props={automatic:true,whopConnected:true,merchantAvailable:true,initial,showcaseRevision:3,catalogoUrl:'/catalogo/maria'}
 const ui=owner(props,{fetch:async(url,opts)=>{requests.push({url,body:JSON.parse(opts.body),credentials:opts.credentials});return {ok:true,json:async()=>({record:next,diagnostic:'connection_verified'})}}})
 const b=control(ui.render(),'Revalidar mi catálogo');b.props.onClick();b.props.onClick();await settle();const tree=ui.render()
 assert.deepEqual(requests,[{url:'/api/whop-single-code/revalidate-consent',body:{expected:3,showcaseRevision:3,confirmed:true},credentials:'same-origin'}])
 assert.match(text(tree),/catálogo quedó revalidado con tu mismo enlace y código/);assert.equal(control(tree,'Ver mi catálogo').props.href,'/catalogo/maria')
 assert.doesNotMatch(text(tree),/Revalidar mi catálogo|Enviar solicitud a Flor|Retirar conexión anterior/)
 for(const invalid of [{...next,ownerId:'other'},{...next,revision:7},{...next,showcaseRevision:2},{...next,reference:{...next.reference,code:'changed'}},{...next,binding:{...bound,affiliateId:'aff_Other'}}]){
  let calls=0;const f=owner(props,{fetch:async()=>{calls++;return {ok:true,json:async()=>({record:invalid,diagnostic:'connection_verified'})}}})
  const c=control(f.render(),'Revalidar mi catálogo');c.props.onClick();await settle();const rejected=f.render()
  assert.match(text(rejected),/Tu conexión anterior se conserva/);assert.deepEqual(primaryLabels(rejected),['Actualizar estado']);assert.doesNotMatch(text(rejected),/Ver mi catálogo|Vinculación verificada/);assert.equal(calls,1)
 }
 const failed=owner(props,{fetch:async()=>({ok:false,status:409,json:async()=>({diagnostic:'reference_stale',error:'PRIVATE'})})})
 control(failed.render(),'Revalidar mi catálogo').props.onClick();await settle();assert.match(text(failed.render()),/consultá al equipo antes de cambiar tu conexión/);assert.doesNotMatch(text(failed.render()),/Retirá la conexión|PRIVATE/)
})
test('registered pending request never submits again after no match, uncertain verification or refresh',async()=>{
 for(const diagnostic of ['whop_no_exact_match','whop_catalog_approval_required','whop_verification_unavailable','private-provider-body']){
  const calls=[],pending={...record,revision:7,showcaseRevision:3}
  const ui=owner({automatic:true,whopConnected:true,merchantAvailable:true,merchantRequested:true,initial:pending,showcaseRevision:3},{fetch:async(url,opts)=>{calls.push(url);assert.equal(opts.body,undefined);return {ok:true,json:async()=>({record:pending,diagnostic})}}})
  const b=control(ui.render(),'Comprobar vinculación');b.props.onClick();b.props.onClick();await settle();const tree=ui.render()
  assert.deepEqual(primaryLabels(tree),['Comprobar vinculación']);assert.match(text(tree),/No hace falta enviarla otra vez/)
  assert.doesNotMatch(text(tree),/Enviar solicitud a Flor|Ver mi catálogo|private-provider-body|creá una/)
  assert.deepEqual(calls,['/api/whop-single-code/reverify'])
 }
})
test('legacy pending with no recorded request checks first and offers first consent only after explicit provider non-match',async()=>{
 const calls=[],pending={...record,showcaseRevision:3},props={automatic:true,whopConnected:true,merchantAvailable:true,initial:pending,showcaseRevision:3}
 const ui=owner(props,{fetch:async(url)=>{calls.push(url);return {ok:true,json:async()=>({record:pending,diagnostic:'whop_no_exact_match'})}}})
 assert.deepEqual(primaryLabels(ui.render()),['Comprobar vinculación'])
 control(ui.render(),'Comprobar vinculación').props.onClick();await settle();const tree=ui.render()
 assert.deepEqual(primaryLabels(tree),['Enviar solicitud a Flor']);assert.equal(control(tree,'Enviar solicitud a Flor').props.disabled,true);assert.match(text(tree),/primera solicitud con esta misma cuenta/)
 assert.deepEqual(calls,['/api/whop-single-code/reverify'])
 for(const diagnostic of ['whop_verification_unavailable','whop_http_429','whop_incomplete']){
  const f=owner(props,{fetch:async()=>({ok:true,json:async()=>({record:pending,diagnostic})})})
  control(f.render(),'Comprobar vinculación').props.onClick();await settle();assert.deepEqual(primaryLabels(f.render()),['Comprobar vinculación'])
 }
})
test('Flor read-only checks exact pending owner/revision, preserves row, never creates affiliate or approves on unknown',async()=>{
 const row={...record,revision:7,alias:'maria',merchantApproval:'ready'}
 for(const [estado,pattern] of [['provider_verified',/La alumna puede tocar «Comprobar vinculación»/],['pending',/La solicitud existente se conserva/],['unavailable',/No pudimos consultar el estado/],['stale',/La solicitud cambió/],['blocked',/No se modificó la vinculación/],['private-provider',/No pudimos consultar el estado/]]){
  const calls=[],ui=harness(adminFile,{initial:[row]}, {}, {fetch:async(url,opts)=>{calls.push({url,body:JSON.parse(opts.body),credentials:opts.credentials});return {ok:true,json:async()=>({estado,diagnostico:'PRIVATE'})}}})
  const button=control(ui.render(),'Comprobar vinculación');button.props.onClick();button.props.onClick();await settle()
  const tree=ui.render();assert.match(text(tree),pattern);assert.match(text(tree),/Solicitudes pendientes1/);assert.doesNotMatch(text(tree),/PRIVATE|private-provider|Conexión aprobada/)
  assert.deepEqual(calls,[{url:'/api/admin/whop-single-code/comprobar-pendiente',body:{ownerId:record.ownerId,expected:7,confirmed:true},credentials:'same-origin'}])
  if(estado==='provider_verified'||estado==='stale')assert.doesNotMatch(text(tree),/Aceptar solicitud/)
 }
})
