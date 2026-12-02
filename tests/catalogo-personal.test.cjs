/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={},globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports,...Object.values(globals));return m.exports}
const reto=load('src/lib/reto-catalogo.ts'),testAccounts=load('src/lib/test-accounts.ts'),rules=load('src/lib/catalogo-personal.ts',{'./reto-catalogo':reto,'./test-accounts':testAccounts})
const ranking=load('src/lib/ranking-general.ts',{'./results':load('src/lib/results.ts'),'./test-accounts':testAccounts})
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,owner=id(1),product=id(2),date='2026-12-01T12:00:00Z',url='https://whop.com/checkout/plan_synthetic'
const raw={id:product,nombre:'Cartera de prueba',descripcion:'Ficha sintética',categoria:'carteras',marca:'',opciones:'',estado:'publicado',foto_ref:'a'.repeat(64),version:7,actualizado_en:date}
const versionado={producto:reto.productoRetoPublico(raw),version:7}
const verified={ownerId:owner,identidadId:'user_fixture',verificadaAt:new Date(Date.now()-1000).toISOString(),venceAt:new Date(Date.now()+59000).toISOString(),revocadaAt:null,enlaces:[{idProducto:product,version:7,identidadId:'user_fixture',sellerId:'biz_wCQ2aqZn3wJXuV',providerProductId:'prod_fixture',providerPlanId:'plan_fixture',checkoutUrl:url}]}
test('alias explicit, bounded, no PII or arbitrary checkout/owner input',()=>{
 for(const x of ['maria','maria-ventas'])assert.equal(rules.aliasCatalogoPersonal(x),true)
 for(const x of ['admin','flor','whop','maria123','maria@example.invalid','https://evil.invalid','MAria','maria--ventas','a'])assert.equal(rules.aliasCatalogoPersonal(x),false)
 assert.equal(rules.urlCatalogoPersonal('maria','https://evil.invalid'),'https://app.sociasdigitales.com/catalogo/maria')
 assert.equal(rules.entradaAliasPersonal({alias:'maria',consentimiento:true,esperado:null}).alias,'maria');assert.equal(rules.entradaAliasPersonal({alias:'maria',consentimiento:true,esperado:true}),null)
 assert.equal(rules.entradaAliasPersonal({alias:'maria',consentimiento:true,esperado:null,checkoutUrl:url}),null)
 assert.equal(rules.entradaAliasPersonal({alias:'maria',consentimiento:true,esperado:null,owner_id:id(9)}),null)
})
test('verified-only commercial projection requires owner, identity and exact product revision, no private identifiers',()=>{
 const dto=rules.proyectarCatalogoPersonal('maria',owner,[versionado],verified)
 assert.deepEqual(dto,{alias:'maria',productos:[{...versionado.producto,checkoutUrl:url}]});assert.ok(!JSON.stringify(dto).includes(owner))
 for(const v of [null,{...verified,revocadaAt:date},{...verified,venceAt:date},{...verified,enlaces:[{...verified.enlaces[0],sellerId:'biz_other'}]},{...verified,ownerId:id(9)},{...verified,enlaces:[]},{...verified,enlaces:[{...verified.enlaces[0],version:8}]},{...verified,enlaces:[{...verified.enlaces[0],identidadId:'wrong'}]},{...verified,enlaces:[{...verified.enlaces[0],checkoutUrl:'https://whop.com.evil.invalid/checkout/x'}]}])assert.equal(rules.proyectarCatalogoPersonal('maria',owner,[versionado],v),null)
 assert.equal(rules.proyectarCatalogoPersonal('maria',owner,[{...versionado,producto:{...versionado.producto,foto_ref:'private'}}],verified),null)
})
function server(opts={}){
 const calls=[];let actual=opts.actual??null,readAlias=0,readProducts=0,identityReads=0
 const user=opts.user===undefined?{id:owner,email:'synthetic@example.invalid',email_confirmed_at:date}:opts.user
 function query(table,service){const q={select(){calls.push([service?'service-read':'read',table]);return q},eq(){return q},order(){return q},limit(){return q},
 maybeSingle:async()=>{if(table==='perfiles')return {data:{id:owner,rol:'alumna',estado:'activa',tipo_usuario:'socia',...opts.profile},error:null};if(table==='bienvenida_perfiles')return {data:opts.noSurvey?null:{usuaria_id:owner,completado_at:date},error:null};if(table==='accesos_afiliadas')return {data:opts.afiliada?{usuaria_id:owner,habilitada:true}:null,error:null};if(table==='reto_diciembre_membresias')return {data:opts.reto?{usuaria_id:owner,estado:opts.reto}:null,error:null};if(table==='catalogo_personal_aliases'){readAlias++;return {data:opts.withdrawn&&readAlias>1?null:opts.changedRevision&&readAlias>1?{...actual,revision:actual.revision+2}:actual,error:null}};throw Error(table)},
 then(resolve){readProducts++;const rows=opts.archived&&readProducts>1?[]:[raw];return resolve({data:rows,count:rows.length,error:null})}};return q}
 const session={auth:{getUser:async()=>{calls.push(['auth']);return {data:{user},error:null}}},from:t=>query(t,false)}
 const admin={auth:{admin:{getUserById:async()=>({data:{user:opts.identityRevoked&&++identityReads>1?{...user,email_confirmed_at:null}:user},error:null})}},from:t=>query(t,true),rpc:async(name,p)=>{calls.push(['rpc',name,p]);if(opts.conflict)return {data:'conflicto',error:null};if(name==='guardar_muestra_catalogo_personal'){actual={...actual,muestra_publica:p.p_publica,version_consentimiento_muestra:3,revision_muestra:(actual?.revision_muestra??0)+1};return {data:'guardado',error:null}}actual={owner_id:owner,slug:p.p_alias,consentimiento_publico:p.p_consentimiento,revision:opts.wrongRevision?99:(actual?.revision??0)+1};return {data:'guardado',error:null}}}
 const api=load('src/lib/catalogo-personal-server.ts',{'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{createClient:async()=>session},'./supabase/admin':{createAdminClient:()=>admin},'./ranking-general':ranking,'./test-accounts':testAccounts,'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>false},'./catalogo-personal':rules,'./reto-catalogo':reto,'./reto-catalogo-server':{CAMPOS_RETO_PRODUCTOS:'fixtures',pilotoRetoHabilitado:()=>opts.catalogEnabled!==false},'./catalogo-personal-provider-server':{proveedorCatalogoPersonalDisponible:()=>opts.provider===true,resolverCatalogoPersonalVerificado:async()=>opts.verified??null}},{process:{env:{SOCIAS_CATALOGO_PERSONAL_HABILITADO:opts.enabled===false?'false':'true',SOCIAS_CATALOGO_PERSONAL_MUESTRA_HABILITADO:opts.showcase===true?'true':'false',SOCIAS_CATALOGO_PERSONAL_MUESTRA_SCHEMA_READY:opts.showcaseSchema===false?'false':'true'}}})
 return {...api,calls}
}
test('disabled provider or feature never reads public aliases or provider; actual adapter hard-closed',async()=>{
 for(const o of [{enabled:false,provider:true},{catalogEnabled:false,provider:true},{provider:false}]){const s=server(o);assert.equal(await s.leerCatalogoPersonalPublico('maria'),null);assert.equal(s.calls.length,0)}
 const adapter=load('src/lib/catalogo-personal-provider-server.ts',{'server-only':{}});assert.equal(adapter.proveedorCatalogoPersonalDisponible(),false);assert.equal(await adapter.resolverCatalogoPersonalVerificado(owner,[versionado]),null)
})
test('only eligible own confirmed session reserves, other IDs never supplied, no writes for denied',async()=>{
 const s=server();assert.deepEqual(await s.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:null}),{status:200,alias:{alias:'maria',consentimiento:false,revision:1}})
 assert.deepEqual(s.calls.find(x=>x[0]==='rpc'),['rpc','guardar_alias_catalogo_personal',{p_actor:owner,p_alias:'maria',p_consentimiento:false,p_esperado:null}])
 for(const o of [{user:null},{profile:{estado:'pausada'}},{profile:{rol:'admin'}},{profile:{tipo_usuario:'gratuito',socias_farmaci_habilitada:true}},{profile:{tipo_usuario:'gratuito'},reto:'pendiente'},{profile:{tipo_usuario:'gratuito'},reto:'revocada'}]){const n=server(o);assert.notEqual((await n.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:null})).status,200);assert.ok(!n.calls.some(x=>x[0]==='rpc'))}
})
test('withdrawal while paused permitted, no alias transfer, ambiguous response not success',async()=>{
 const actual={owner_id:owner,slug:'maria',consentimiento_publico:true,revision:1}
 const paused=server({actual,profile:{estado:'pausada'}});assert.equal((await paused.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:1})).status,200)
 assert.equal((await server({actual}).guardarMiAliasPersonal({alias:'otro',consentimiento:false,esperado:1})).status,409)
 assert.equal((await server({actual,conflict:true}).guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:1})).status,409)
})
test('future mocked provider cannot leak withdrawn consent/archived product; exact current verified projection only',async()=>{
 const actual={owner_id:owner,slug:'maria',consentimiento_publico:true,revision:1}
 assert.deepEqual(await server({actual,provider:true,verified}).leerCatalogoPersonalPublico('maria'),{alias:'maria',productos:[{...versionado.producto,checkoutUrl:url}]})
 for(const o of [{withdrawn:true},{changedRevision:true},{identityRevoked:true},{archived:true},{profile:{estado:'pausada'}},{profile:{tipo_usuario:'gratuito',socias_farmaci_habilitada:true}},{actual:{...actual,consentimiento_publico:false}}])assert.equal(await server({actual,provider:true,verified,...o}).leerCatalogoPersonalPublico('maria'),null)
})
test('schema draft no direct mutability, tombstone, CAS, service-only RPC; private UI never shares URL',()=>{
 const sql=read('supabase/catalogo-personal-proposed.sql');assert.match(sql,/on delete set null/);assert.match(sql,/revoke all.*from public,anon,authenticated,service_role/);assert.match(sql,/security invoker/);assert.match(sql,/revision=p_esperado/);assert.doesNotMatch(sql,/security definer|grant.*to anon|grant (insert|update|delete).*to authenticated/)
 const view=read('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx');assert.match(view,/Reservar el alias por sí solo no autoriza su publicación/);assert.match(view,/guardado\.consentimiento\?'Retirar autorización anterior':'Alias reservado'/);assert.doesNotMatch(view,/Comprar en Whop|clipboard|app\.sociasdigitales\.com\/catalogo|Actualizar opciones de muestra|Tu alias público|type="checkbox"/)
})

test('revision CAS protects interrupted authorization; owner can withdraw while disabled or unconfirmed',async()=>{
 const actual={owner_id:owner,slug:'maria',consentimiento_publico:true,revision:7};
 const stale=server({actual});assert.equal((await stale.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:5})).status,409);assert.ok(!stale.calls.some(x=>x[0]==='rpc'))
 for(const opts of [{enabled:false},{catalogEnabled:false},{user:{id:owner,email:'synthetic@example.invalid'}},{profile:{estado:'pausada'}}]){
 const s=server({actual,...opts});assert.equal((await s.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:7})).status,200)
 }
 assert.notEqual((await server({actual,wrongRevision:true}).guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:7})).status,200)
 assert.notEqual((await server({enabled:false}).guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:null})).status,200)
})
test('commercial eligibility independent and exact, ordinary synthetic cohorts',()=>{
 const p={id:owner,rol:'alumna',estado:'activa',tipo_usuario:'gratuito'};
 assert.equal(rules.elegibleCatalogoPersonal(p,false,false),false)
 assert.equal(rules.elegibleCatalogoPersonal({...p,socias_farmaci_habilitada:true},false,false),false)
 assert.equal(ranking.participaRankingGeneral({...p,socias_farmaci_habilitada:true},new Set(),new Set()),true)
 assert.equal(rules.elegibleCatalogoPersonal({...p,socias_farmaci_habilitada:true},true,false),true)
 assert.equal(rules.elegibleCatalogoPersonal({...p,socias_farmaci_habilitada:true},false,true),true)
 for(const profile of [{...p,tipo_usuario:'socia'},{...p,tipo_usuario:'socia',socias_farmaci_habilitada:true},{...p,desafio_socias_habilitada:true,desafio_socias_estado:'habilitada',socias_farmaci_habilitada:true}])assert.equal(rules.elegibleCatalogoPersonal(profile,false,false),true)
 assert.equal(rules.elegibleCatalogoPersonal(p,true,false),true);assert.equal(rules.elegibleCatalogoPersonal(p,false,true),true)
 assert.equal(rules.elegibleCatalogoPersonal({...p,estado:'pausada'},true,true),false)
})

test('public display independent of commercial provider, explicit v3 consent only, no checkout or private IDs',async()=>{
 const actual={owner_id:owner,slug:'maria',consentimiento_publico:true,muestra_publica:true,revision_muestra:1,version_consentimiento_muestra:3,revision:1};
 const s=server({actual,showcase:true,provider:false});assert.deepEqual(await s.leerMuestraPersonalPublica('maria'),{alias:'maria',productos:[versionado.producto]});
 for(const o of [{showcase:false},{actual:{...actual,muestra_publica:false}},{actual:{...actual,version_consentimiento_muestra:2}},{withdrawn:true},{identityRevoked:true},{archived:true},{noSurvey:true},{profile:{estado:'pausada'}},{profile:{tipo_usuario:'gratuito',socias_farmaci_habilitada:true}}])assert.equal(await server({actual,showcase:true,...o}).leerMuestraPersonalPublica('maria'),null);
 const page=read('src/app/catalogo/[alias]/page.tsx');assert.doesNotMatch(page,/checkoutUrl|Comprar en Whop/);assert.match(page,/leerMuestraPersonalPublica/);
})
test('separate opt-in requires v3 and revision; independent withdrawal permitted when gate or eligibility removed',async()=>{
 const actual={owner_id:owner,slug:'maria',consentimiento_publico:true,muestra_publica:false,revision_muestra:1,version_consentimiento_muestra:null,revision:1};
 const e={publica:true,revision:1,consentVersion:3};
 for(const input of [{...e,consentVersion:2},{...e,owner_id:id(9)},{...e,revision:0}])assert.equal(rules.entradaConsentimientoMuestra(input),null);
 const s=server({actual,showcase:true});assert.deepEqual(await s.guardarMiMuestra(e),{status:200,muestra:{alias:'maria',publica:true,revision:2}});
 for(const o of [{showcase:false},{noSurvey:true},{profile:{estado:'pausada'}},{profile:{tipo_usuario:'gratuito',socias_farmaci_habilitada:true}}])assert.notEqual((await server({actual,showcase:true,...o}).guardarMiMuestra(e)).status,200);
 assert.equal((await server({actual:{...actual,muestra_publica:true,version_consentimiento_muestra:3},showcase:false,profile:{estado:'pausada'}}).guardarMiMuestra({...e,publica:false})).status,200);
})
test('status dashboard independent gate; no alias reads on closed member cards',async()=>{
 const closed=load('src/components/MiCatalogoPersonalLink.tsx',{'next/link':()=>null,'@/lib/catalogo-personal-server':{catalogoPersonalHabilitado:()=>false,leerMiCatalogoPersonal:async()=>{throw Error('no reads')}},'@/lib/catalogo-personal':rules})
 assert.equal(await closed.default(),null)
 const admin=read('src/app/admin/catalogos-personales/page.tsx')
 assert.match(admin,/autorizarAdmin\(\)/);assert.match(admin,/!catalogoPersonalAdminHabilitado\(\)\)notFound/)
 assert.doesNotMatch(admin,/createAdminClient|\.from\(|fetch\(/)
 for(const path of ['src/app/admin/afiliadas/productos/page.tsx','src/app/admin/afiliadas/productos/whop/page.tsx'])assert.match(read(path),/catalogoPersonalAdminHabilitado\(\)&&/)
 for(const path of ['src/app/inicio/page.tsx','src/app/reto-diciembre/LegacyRetoClassroom.tsx','src/app/afiliadas/page.tsx'])assert.match(read(path),/MiCatalogoPersonalLink/)
 assert.doesNotMatch(read('src/app/classroom/page.tsx'),/MiCatalogoPersonalLink|RankingGeneralAlumna/)
})

test('private alias only rejects commercial consent before session or DB, never emits links; schema-off showcase performs zero reads',async()=>{
 const actual={owner_id:owner,slug:'mi-tienda',consentimiento_publico:false,revision:1};
 const s=server({actual,showcase:true,showcaseSchema:false,provider:false});
 assert.deepEqual(await s.leerMiMuestra(),{muestra:null,elegible:false,habilitada:false});assert.equal(s.calls.length,0);
 assert.equal(await s.leerMuestraPersonalPublica('mi-tienda'),null);assert.equal(s.calls.length,0);
 assert.equal((await s.guardarMiMuestra({publica:true,revision:1,consentVersion:3})).status,403);assert.equal(s.calls.length,0);
 const privateDto=await s.leerMiCatalogoPersonal();assert.equal(privateDto.urlPropuesta,null);assert.equal(privateDto.alias.alias,'mi-tienda');
 const before=s.calls.length;assert.equal((await s.guardarMiAliasPersonal({alias:'mi-tienda',consentimiento:true,esperado:1})).status,403);assert.equal(s.calls.length,before);
 assert.equal(await s.leerCatalogoPersonalPublico('mi-tienda'),null);
 const n=server({showcaseSchema:false,provider:false});assert.equal((await n.guardarMiAliasPersonal({alias:'mi-tienda',consentimiento:false,esperado:null})).status,200);
 assert.equal((await n.leerMiCatalogoPersonal()).urlPropuesta,null);
});
test('showcase schema marker retains independent withdrawal when display gate disabled',async()=>{
 const actual={owner_id:owner,slug:'mi-tienda',consentimiento_publico:true,revision:1,muestra_publica:true,revision_muestra:1,version_consentimiento_muestra:3};
 const s=server({actual,showcase:false,showcaseSchema:true,profile:{estado:'pausada'}});
 assert.deepEqual(await s.leerMiMuestra(),{muestra:{alias:'mi-tienda',publica:true,revision:1},elegible:false,habilitada:false});
 assert.equal((await s.guardarMiMuestra({publica:false,revision:1,consentVersion:3})).status,200);
 assert.equal(await s.leerMuestraPersonalPublica('mi-tienda'),null);
});

test('new reservation with publication consent true is denied before any session or database reads',async()=>{const s=server();assert.equal((await s.guardarMiAliasPersonal({alias:'mi-tienda',consentimiento:true,esperado:null})).status,403);assert.equal(s.calls.length,0);});

test('pure Farmasi loses new commerce only; historical withdrawals remain, independent grants work',async()=>{
 const profile={tipo_usuario:'gratuito',socias_farmaci_habilitada:true}, actual={owner_id:owner,slug:'maria',consentimiento_publico:true,revision:1,muestra_publica:true,revision_muestra:1,version_consentimiento_muestra:3};
 const n=server({actual,profile,showcase:true});assert.equal((await n.leerMiCatalogoPersonal()).elegible,false);assert.equal((await n.leerMiMuestra()).elegible,false);assert.equal(await n.leerMuestraPersonalPublica('maria'),null);assert.equal((await n.guardarMiMuestra({publica:false,revision:1,consentVersion:3})).status,200);assert.equal((await n.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:1})).status,200);
 for(const o of [{afiliada:true},{reto:'aprobada'}]){const a=server({profile,...o});assert.equal((await a.guardarMiAliasPersonal({alias:'maria',consentimiento:false,esperado:null})).status,200)}
});

test('catalogue navigation is always visible at the top and status reflects own reserved alias',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const mod=load('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})},'next/link':{default:({href,children,...p})=>React.createElement('a',{href,className:p.className},children)},'@/lib/catalogo-personal':rules});
 for(const [alias,eligible,expected] of [[null,true,'Alias por reservar'],[{alias:'mi-tienda',consentimiento:false,revision:1},true,'Alias reservado'],[null,false,'Acceso no habilitado']]){
  const mark=renderToStaticMarkup(React.createElement(mod.default,{inicial:{estado:'lista',elegible:eligible,alias,urlPropuesta:null},enlacesHabilitados:false}));
  assert.match(mark,/<nav[^>]+aria-label="Volver a la plataforma"/);assert.match(mark,/href="\/inicio"[^>]*>.*Volver a mi inicio/);assert.ok(mark.indexOf('<nav')<mark.indexOf('<h1'));assert.equal((mark.match(/href="\/inicio"/g)||[]).length,1);assert.ok(mark.includes(expected));assert.doesNotMatch(mark,/Sin publicación ni compras atribuidas|No se publica nada ahora|En preparación/);
 }
});
