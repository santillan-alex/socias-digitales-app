/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},env={}){
 const mod={exports:{}}
 const js=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','module','exports','fetch','window',js)(name=>Object.hasOwn(deps,name)?deps[name]:require(name),mod,mod.exports,env.fetch,env.window)
 return mod.exports
}
const seller='biz_wCQ2aqZn3wJXuV',id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const actor=id(1),excluded=id(2),pending=id(3),upgrade=id(4),recovery=id(5),legacy=id(6),attempted=id(7),staleAlias=id(8),undetermined=id(9)
const reto=load('src/lib/reto-catalogo.ts')
const rules=load('src/lib/whop-single-affiliate.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{},'./whop-personal-native-links':{nativeProductLink:()=>null},'./reto-catalogo':reto})
function row(owner,state='pendiente',proof=null){const reviewed=state==='revisada';return {owner_id:owner,seller_id:seller,code:'fixture-'+owner.slice(-2),reference:'fixture-'+owner.slice(-2),affiliate_id:reviewed?(proof==='product_affiliate'?'apaf_':'aff_')+'Fixture'+owner.slice(-2):null,whop_user_id:reviewed?'user_Fixture'+owner.slice(-2):null,proof_kind:proof,proof_product_id:proof==='product_affiliate'?'prod_Fixture':null,showcase_revision:2,consent_version:2,state,revision:reviewed?2:1}}
const statuses=new Map([[pending,'ready'],[upgrade,'ready'],[recovery,'proof_pending'],[attempted,'claimed'],[staleAlias,'ready'],[undetermined,'unavailable'],[excluded,'ready'],[legacy,'legacy']])
function queue(rows,opts={}){
 const requests=[],profileReads=[]
 const from=table=>{
  const filters={}
  const q={select(columns){filters.columns=columns;return q},in(k,v){filters[k]=v;return q},eq(k,v){filters[k]=v;return q},order(){return q},limit(){return q},async maybeSingle(){if(table==='perfiles')return {data:{id:actor,estado:'activa'},error:null};if(table==='catalogo_personal_aliases')return {data:{owner_id:filters.owner_id,slug:'socia-fixture',muestra_publica:true,version_consentimiento_muestra:3,revision_muestra:filters.owner_id===staleAlias?3:2},error:null};throw Error('unexpected read')},then(resolve){if(table==='perfiles'){assert.equal(filters.columns,'id,nombre');profileReads.push([...filters.id]);return resolve({data:opts.nameFailure?null:[...filters.id.map(id=>({id,nombre:' Alumna '+id.slice(-2)+' '})),{id:excluded,nombre:'No autorizada'}],error:opts.nameFailure?{}:null})}assert.equal(table,'whop_single_affiliate_connections');const {columns,...where}=filters;requests.push(where);return resolve({data:rows.filter(r=>Object.entries(where).every(([k,v])=>r[k]===v)),error:opts.failReviewed&&filters.state==='revisada'?{}:null})}}
  return q
 }
 const m=load('src/lib/whop-single-affiliate-server.ts',{'server-only':{},'./supabase/server':{},'./supabase/admin':{createAdminClient:()=>({from})},'./admin-auth':{autorizarAdmin:async()=>opts.denied?{error:{status:403}}:{user:{id:actor,email_confirmed_at:'now'},supabase:{from}}},'./reto-catalogo':reto,'./test-accounts':{esCuentaPrueba:x=>x===excluded},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>false},'./catalogo-personal-server':{muestraPersonalHabilitada:()=>true},'./catalogo-personal':{aliasCatalogoPersonal:x=>x==='socia-fixture'},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':{},'./whop-single-affiliate':rules,'./whop-single-affiliate-provider':{},'./whop-single-affiliate-internal':{},'./reto-affiliate-gate-server':{},'./whop-oauth-server':{},'./whop-reto-merchant-admin-server':{leerEstadosAprobacionWhopRetoAdmin:async(_db,records)=>new Map(records.map(r=>[r.ownerId,statuses.get(r.ownerId)??'legacy']))}})
 return {m,requests,profileReads}
}
function flags(){Object.assign(process.env,{SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY:'true',SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED:'true',SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT:'true',SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED:'true'})}
test('registration QA in pending queue is omitted, not a total list failure; empty list remains successful',async()=>{
 flags()
 for(const rows of [[],[row(excluded)]]){
  const r=await queue(rows).m.leerCodigosWhopAdmin();assert.equal(r.status,200);assert.deepEqual(r.rows,[]);assert.equal(r.limited,false)
 }
 const denied=queue([row(pending)],{denied:true});assert.equal((await denied.m.leerCodigosWhopAdmin()).status,403);assert.deepEqual(denied.requests,[]);assert.deepEqual(denied.profileReads,[])
})
test('admin queue keeps pending row and exact reviewed product candidates, not legacy, QA, attempted, stale or unknown',async()=>{
 flags()
 const q=queue([row(excluded),row(pending),row(upgrade,'revisada','product_affiliate'),row(recovery,'revisada','product_affiliate'),row(legacy,'revisada','legacy_affiliate'),row(attempted,'revisada','product_affiliate'),row(staleAlias,'revisada','product_affiliate'),row(undetermined,'revisada','product_affiliate')])
 const result=await q.m.leerCodigosWhopAdmin();assert.equal(result.status,200)
 assert.deepEqual(result.rows.map(r=>[r.ownerId,r.state,r.merchantApproval]),[[pending,'pendiente','ready'],[upgrade,'revisada','ready'],[recovery,'revisada','proof_pending']])
 assert.deepEqual(q.requests,[{state:'pendiente'},{state:'revisada',proof_kind:'product_affiliate'}])
 assert.equal(result.rows[1].binding.proofKind,'product_affiliate');assert.deepEqual(q.profileReads,[[pending,upgrade,recovery]]);assert.deepEqual(result.rows.map(row=>row.nombre),['Alumna 03','Alumna 04','Alumna 05'])
 const partial=await queue([row(pending),row(upgrade,'revisada','product_affiliate')],{failReviewed:true}).m.leerCodigosWhopAdmin()
 assert.equal(partial.status,200);assert.deepEqual(partial.rows.map(r=>r.ownerId),[pending]);assert.equal(partial.limited,true)
 const nameFailure=await queue([row(pending)],{nameFailure:true}).m.leerCodigosWhopAdmin();assert.equal(nameFailure.status,200);assert.equal(nameFailure.rows[0].nombre,null);assert.equal(nameFailure.rows[0].merchantApproval,'ready')
})
function harness(props,env){
 const cells=[],refs=[];let i=0,j=0
 const hooks={useState(initial){const index=i++;if(!(index in cells))cells[index]=typeof initial==='function'?initial():initial;return[cells[index],value=>{cells[index]=typeof value==='function'?value(cells[index]):value}]},useRef(initial){const index=j++;return refs[index]??={current:initial}}}
 const component=load('src/app/admin/whop-single-code/SingleCodeReview.tsx',{react:hooks},env).default
 return{render(){i=0;j=0;return component(props)}}
}
function all(node){if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(all)]}
function content(node){if(typeof node==='string'||typeof node==='number')return String(node);if(!node||typeof node!=='object')return'';return React.Children.toArray(node.props?.children).map(content).join('')}
const ctl=(tree,label)=>all(tree).find(node=>node.type==='button'&&content(node)===label)
const settle=()=>new Promise(resolve=>setImmediate(resolve))
test('one admin inbox identifies candidates by name and @Whop, counts only unresolved requests',()=>{
 const base={...rules.singleCodeDto(row(pending),pending),alias:'socia-fixture',nombre:'Alumna de prueba',merchantApproval:'ready'}
 const up={...rules.singleCodeDto(row(upgrade,'revisada','product_affiliate'),upgrade),alias:'otro-catalogo',nombre:'Alumna segunda',merchantApproval:'ready'}
 const done={...rules.singleCodeDto(row(recovery,'revisada','product_affiliate'),recovery),alias:'listo-catalogo',merchantApproval:'created'}
 const tree=harness({initial:[base,up,done]},{}).render(),body=content(tree)
 assert.match(body,/Solicitudes pendientes2/);assert.match(body,/Alumna de pruebaCuenta Whop: @fixture-03Catálogo: socia-fixtureNueva afiliación/)
 assert.match(body,/Alumna segundaCuenta Whop: @fixture-04Catálogo: otro-catalogoAcceso al catálogo completo/)
 assert.ok(ctl(tree,'Aceptar solicitud'));assert.ok(ctl(tree,'Habilitar catálogo completo'));assert.equal(all(tree).filter(n=>n.type==='button').length,2)
 assert.match(content(harness({initial:[],limited:true},{}).render()),/La lista puede estar incompleta/)
})
test('reviewed product upgrade and proof recovery each require one deliberate attested action with exact current revision',async()=>{
 for(const [status,label] of [['ready','Habilitar catálogo completo'],['proof_pending','Comprobar afiliación']]){
  const calls=[],base={...rules.singleCodeDto(row(upgrade,'revisada','product_affiliate'),upgrade),alias:'socia-fixture',merchantApproval:status}
  const ui=harness({initial:[base]},{fetch:async(url,options)=>{calls.push([url,JSON.parse(options.body)]);return{ok:true,json:async()=>({estado:'already_active'})}}})
  let tree=ui.render();assert.equal(ctl(tree,label).props.disabled,true);ctl(tree,label).props.onClick();await settle();assert.equal(calls.length,0)
  assert.doesNotMatch(content(tree),/Aprobar conexión|Rechazar/)
  assert.match(content(tree),status==='ready'?/sin cambiar las comisiones/:/No se creará otra afiliación/)
  all(tree).find(n=>n.type==='input').props.onChange({target:{checked:true}})
  const button=ctl(ui.render(),label);button.props.onClick();button.props.onClick();await settle();button.props.onClick();await settle()
  assert.deepEqual(calls,[['/api/admin/whop-reto-merchant-approval',{ownerId:upgrade,expected:2,confirmed:true}]])
  tree=ui.render();assert.equal(ctl(tree,label),undefined);assert.match(content(tree),/Afiliación confirmada en Whop/);assert.match(content(tree),/Solicitudes pendientes0/)
 }
})
test('an unrelated review cannot show a general approval or fall back to legacy review',()=>{
 for(const initial of [
  {...rules.singleCodeDto(row(legacy,'revisada','legacy_affiliate'),legacy),alias:'socia-fixture',merchantApproval:'ready'},
  {...rules.singleCodeDto(row(upgrade,'revisada','product_affiliate'),upgrade),alias:'socia-fixture',merchantApproval:'claimed'},
  {...rules.singleCodeDto(row(upgrade,'revisada','product_affiliate'),upgrade),alias:'socia-fixture',merchantApproval:'legacy'}
 ]){
  const tree=harness({initial:[initial]},{}).render()
  assert.doesNotMatch(content(tree),/Aceptar solicitud|Habilitar catálogo completo|Comprobar afiliación|Aprobar conexión|Rechazar/)
  assert.equal(all(tree).some(n=>n.type==='input'),false)
 }
})

test('only exact safe-read retry state offers a separately confirmed retry; terminal, reserved and unconfirmed states cannot retry',async()=>{
 for(const state of ['read_unavailable','claimed','write_unconfirmed','write_denied','blocked','identity_unconfirmed','created','already_active']){
  const base={...rules.singleCodeDto(row(pending),pending),alias:'socia-fixture',merchantApproval:state}
  const ui=harness({initial:[base]},{}).render();assert.equal(ctl(ui,'Reintentar comprobación y aceptar'),undefined,state)
 }
 const base={...rules.singleCodeDto(row(pending),pending),alias:'socia-fixture',merchantApproval:'read_retry_ready'},calls=[]
 const ui=harness({initial:[base]},{fetch:async(url,options)=>{calls.push([url,JSON.parse(options.body)]);return{ok:true,json:async()=>({estado:'created'})}}})
 let tree=ui.render(),label='Reintentar comprobación y aceptar';assert.match(content(tree),/Falló la consulta anterior antes de enviar el alta/);assert.equal(ctl(tree,label).props.disabled,true)
 ctl(tree,label).props.onClick();await settle();assert.equal(calls.length,0)
 all(tree).find(n=>n.type==='input').props.onChange({target:{checked:true}})
 const button=ctl(ui.render(),label);button.props.onClick();button.props.onClick();await settle();assert.deepEqual(calls,[['/api/admin/whop-reto-merchant-approval',{ownerId:pending,expected:1,confirmed:true,retry:true}]])
 assert.equal(ctl(ui.render(),label),undefined)
})
