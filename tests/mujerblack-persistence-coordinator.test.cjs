const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(f,deps={}){const m={exports:{}};const t=ts.transpileModule(read(f),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});assert.equal((t.diagnostics??[]).length,0);new Function('require','module','exports',t.outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),photos=load('src/lib/whop-photo.ts'),catalog=load('src/lib/whop-public-catalog.ts',{'./whop-connection':account,'./whop-photo':photos}),reconcile=load('src/lib/whop-catalog-reconcile.ts',{'./whop-connection':account,'./whop-public-catalog':catalog}),shipping=load('src/lib/envios-catalogo.ts'),manual=load('src/lib/mujerblack-manual-envios.ts',{'./envios-catalogo':shipping}),coordinator=load('src/lib/mujerblack-persistence-coordinator.ts',{'./whop-catalog-reconcile':reconcile,'./mujerblack-manual-envios':manual})
const now=Date.parse('2026-12-02T05:00:00Z'),iso=new Date(now).toISOString(),old=new Date(now-60_000).toISOString(),future=new Date(now+3_600_000).toISOString(),actor='00000000-0000-4000-8000-000000000001'
const observation={paymentId:'pay_A',orderDigest:'a'.repeat(64),paymentUpdatedAt:old,observedAt:iso,destinationPostal:'2000'}
const action=(n=2,cents=1000)=>({actionId:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),esperada:0,evidenciaDigest:'b'.repeat(64),tipo:'cotizar',cotizacion:{importeCentavos:cents,destinoPostal:'2000',entrega:'domicilio',pesoGramos:1000,altoCm:15,anchoCm:30,largoCm:40,cotizadaAt:old,venceAt:future}})
const env={SOCIAS_MANUAL_SHIPPING_ENABLED:'true'},catalogEnv={SOCIAS_WHOP_RECONCILE_ENABLED:'true'}
function orders(overrides={}){
 let state=null,calls={auth:0,observations:0,reads:0,writes:0}
 const deps={verificarAdminActivo:async()=>{calls.auth++;return {id:actor}},observarPedido:async()=>{calls.observations++;return observation},store:{leer:async()=>{calls.reads++;return state&&structuredClone(state)},compareAndAppend:async({actorId,paymentId,expectedRevision,next})=>{calls.writes++;assert.equal(actorId,actor);assert.equal(paymentId,'pay_A');if((state?.revision??0)!==expectedRevision)return 'conflicto';state=structuredClone(next);return 'guardado'}},...overrides}
 return {deps,calls,set:r=>state=r}
}
test('disabled gate and denied admin do not read provider or private store',async()=>{
 const {deps,calls}=orders()
 assert.deepEqual(await coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action()},{},deps,()=>now),{estado:'deshabilitado'})
 assert.equal(calls.auth+calls.observations+calls.reads+calls.writes,0)
 deps.verificarAdminActivo=async()=>null
 assert.deepEqual(await coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action()},env,deps,()=>now),{estado:'denegado'})
 assert.equal(calls.observations+calls.reads+calls.writes,0)
})
test('manual CAS success requires exact durable readback and returns no evidence/history',async()=>{
 const {deps,calls}=orders()
 const input={paymentId:'pay_A',accion:action()},result=await coordinator.guardarRegistroManual(input,env,deps,()=>now)
 assert.equal(result.estado,'guardado');assert.equal(result.vista.revision,1);assert.equal(result.vista.cotizacion.importeCentavos,1000)
 assert.doesNotMatch(JSON.stringify(result),/orderDigest|evidenciaDigest|eventos|paymentId/)
 assert.equal((await coordinator.guardarRegistroManual(input,env,deps,()=>now)).estado,'repetido')
 assert.equal(calls.writes,1)
})
test('two legitimate simultaneous quotes cannot both succeed; stale response is conflict',async()=>{
 const {deps}=orders()
 const results=await Promise.all([coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action(2)},env,deps,()=>now),coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action(3,1100)},env,deps,()=>now)])
 assert.equal(results.filter(r=>r.estado==='guardado').length,1);assert.equal(results.filter(r=>r.estado==='conflicto').length,1)
})
test('ambiguous write or changed readback never returns success',async()=>{
 const first=orders();first.deps.store.compareAndAppend=async()=> 'desconocido'
 assert.equal((await coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action()},env,first.deps,()=>now)).estado,'requiere_revision')
 const stale=orders();stale.deps.store.leer=async()=>null;stale.deps.store.compareAndAppend=async()=> 'guardado'
 assert.equal((await coordinator.guardarRegistroManual({paymentId:'pay_A',accion:action()},env,stale.deps,()=>now)).estado,'requiere_revision')
})
function catalogFixture(){
 let state={intent:{revision:2,desiredIds:['prod_A','prod_B']},snapshot:{revision:5,observedAt:old,items:[]}},writes=0
 const row={productoId:'prod_A',varianteId:'plan_A',titulo:'Producto A',precioARS:'100.00'}
 const deps={verificarAdminActivo:async()=>({id:actor}),leerInventarioVerificado:async()=>({estado:'lista',cuenta:account.WHOP_EXPECTED_BUSINESS,productos:[row],consultadoEn:iso}),store:{leer:async()=>structuredClone(state),compareAndRefresh:async({expected,observedAt,items})=>{writes++;if(state.intent.revision!==expected.selectionRevision||state.snapshot.revision!==expected.snapshotRevision)return 'conflicto';state={...state,snapshot:{revision:(expected.snapshotRevision??0)+1,observedAt,items}};return 'guardado'}}}
 return {deps,getWrites:()=>writes,getState:()=>state}
}
test('catalog coordinator preserves private selection and verifies exact readback',async()=>{
 const f=catalogFixture()
 assert.deepEqual(await coordinator.reconciliarCatalogoPrivado({},f.deps,()=>now),{estado:'deshabilitado'});assert.equal(f.getWrites(),0)
 const result=await coordinator.reconciliarCatalogoPrivado(catalogEnv,f.deps,()=>now)
 assert.deepEqual(result,{estado:'guardado',revision:6,pendientes:['prod_B']})
 assert.deepEqual(f.getState().intent,{revision:2,desiredIds:['prod_A','prod_B']})
})
test('no refresh on incomplete or no visible selected products',async()=>{
 const f=catalogFixture();f.deps.leerInventarioVerificado=async()=>({estado:'incompleto',cuenta:account.WHOP_EXPECTED_BUSINESS,productos:[],consultadoEn:iso})
 assert.equal((await coordinator.reconciliarCatalogoPrivado(catalogEnv,f.deps,()=>now)).estado,'sin_cambio')
 f.deps.leerInventarioVerificado=async()=>({estado:'lista',cuenta:account.WHOP_EXPECTED_BUSINESS,productos:[],consultadoEn:iso})
 assert.equal((await coordinator.reconciliarCatalogoPrivado(catalogEnv,f.deps,()=>now)).estado,'requiere_revision');assert.equal(f.getWrites(),0)
})
