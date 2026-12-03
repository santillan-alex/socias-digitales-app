/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const lib=load('src/lib/reto-ranking-live.ts')
const row=(id,pos=id,own=false)=>({nombre:'Usuaria '+id,puntos:100-id,posicion:pos,esMiCuenta:own,internal_id:'private',commission:1234})
const ready={estado:'listo',miPosicion:2,filas:[{nombre:'A',puntos:50,posicion:1,esMiCuenta:false},{nombre:'B',puntos:20,posicion:2,esMiCuenta:true}]}
const failed=lib.rankingRetoNoDisponible()
const flush=async()=>{await Promise.resolve();await Promise.resolve()}

test('DTO transmits only the public top ten and own position, no other names or hidden financial data',()=>{
 const raw={estado:'listo',filas:[...Array.from({length:15},(_,i)=>row(i+1,i+1,i===11)),{nombre:'Sin venta',puntos:0,posicion:null,esMiCuenta:false}]}
 const visible=lib.rankingRetoVisible(raw);assert.equal(visible.miPosicion,12);assert.equal(visible.filas.length,10);assert.ok(visible.filas.every(r=>!r.esMiCuenta));assert.doesNotMatch(JSON.stringify(visible),/Usuaria 11|Usuaria 12|private|commission|Sin venta/)
 assert.deepEqual(lib.leerRankingRetoVisible(visible),visible)
 for(const estado of ['denegado','deshabilitado','error'])assert.deepEqual(lib.rankingRetoVisible({estado,filas:raw.filas}),{estado,miPosicion:null,filas:[]})
 assert.deepEqual(lib.rankingRetoVisible({estado:'listo',filas:[{nombre:'Ana',puntos:0,posicion:null,esMiCuenta:true}]}),{estado:'listo',miPosicion:null,filas:[]})
})
test('malformed or overbroad responses never render a ranking',()=>{
 assert.deepEqual(lib.leerRankingRetoVisible(ready),ready)
 for(const view of [{...ready,private:true},{...ready,estado:'denegado'},{...ready,miPosicion:1.2},{...ready,filas:[{...ready.filas[0],userId:'private'}]},{...ready,filas:[{...ready.filas[0],posicion:null}]},{...ready,filas:[{...ready.filas[0],puntos:Infinity}]},{...ready,filas:[{...ready.filas[0],puntos:-1}]},{...ready,filas:[...ready.filas,ready.filas[1]]},{...ready,filas:Array(11).fill(ready.filas[0])}])assert.equal(lib.leerRankingRetoVisible(view),null)
})
test('GET calls only the existing authorization/verified-ledger reader, forbids queries and sets private no-store',async()=>{
 let calls=0,state={estado:'listo',filas:[row(1,1,true),...Array.from({length:20},(_,i)=>row(i+2))]}
 const route=load('src/app/api/reto-diciembre/ranking/route.ts',{'@/lib/reto-business-server':{leerRankingNegocioReto:async()=>{calls++;if(state==='throw')throw Error('private');return state}},'@/lib/reto-ranking-live':lib})
 const req=new Request('https://app.sociasdigitales.com/api/reto-diciembre/ranking')
 let res=await route.GET(req);assert.equal(res.status,200);assert.match(res.headers.get('Cache-Control'),/private, no-store/);assert.equal(res.headers.get('Vary'),'Cookie');let body=await res.json();assert.equal(body.miPosicion,1);assert.equal(body.filas.length,10);assert.doesNotMatch(JSON.stringify(body),/private|commission|Usuaria 11/)
 for(const [estado,status] of [['denegado',403],['deshabilitado',404],['error',503]]){state={estado,filas:[row(1)]};res=await route.GET(req);assert.equal(res.status,status);assert.deepEqual(await res.json(),{estado,filas:[],miPosicion:null});assert.match(res.headers.get('Cache-Control'),/private, no-store/)}
 state='throw';res=await route.GET(req);assert.equal(res.status,503);assert.deepEqual(await res.json(),failed)
 res=await route.GET(new Request(req.url+'?owner=other'));assert.equal(res.status,400);assert.deepEqual(await res.json(),failed);assert.equal(calls,5)
})
test('browser requests same-origin GET with abort signal; terminal states and invalid responses fail closed',async()=>{
 const controller=new AbortController(),fetcher=async(path,opts)=>{assert.equal(path,'/api/reto-diciembre/ranking');assert.equal(opts.method,'GET');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'same-origin');assert.equal(opts.signal,controller.signal);return Response.json(ready)}
 assert.deepEqual(await lib.obtenerRankingReto(controller.signal,fetcher),ready)
 for(const [status,estado] of [[401,'denegado'],[403,'denegado'],[404,'deshabilitado'],[500,'error']])assert.deepEqual(await lib.obtenerRankingReto(controller.signal,async()=>Response.json({private:'forbidden'},{status})),lib.rankingRetoNoDisponible(estado))
 assert.deepEqual(await lib.obtenerRankingReto(controller.signal,async()=>Response.json({estado:'listo',filas:[],miPosicion:null,private:{}})),failed)
})
function fixture(){
 let now=0,id=0,visible=true;const timers=new Map(),published=[],requests=[]
 const clock={ahora:()=>now,intervalo(cb,ms){assert.equal(ms,60_000);timers.set(++id,{cb,at:now+ms,interval:ms});return id},cancelarIntervalo(id){timers.delete(id)},timeout(cb,ms){assert.equal(ms,20_000);timers.set(++id,{cb,at:now+ms,interval:0});return id},cancelarTimeout(id){timers.delete(id)}}
 async function advance(ms){const until=now+ms;while(true){const next=[...timers].filter(([,t])=>t.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [id,timer]=next;now=timer.at;if(timer.interval)timer.at+=timer.interval;else timers.delete(id);timer.cb();await flush()}now=until;await flush()}
 const ctrl=lib.montarActualizacionRankingReto({visible:()=>visible,reloj:clock,obtener:signal=>new Promise((resolve,reject)=>requests.push({signal,resolve,reject})),publicar:v=>published.push(v)})
 return {advance,requests,published,ctrl,timers,show(value){visible=value;ctrl.alCambiarVisibilidad()}}
}
test('SSR avoids duplicate on mount, one foreground interval request, focus/visibility dedupe and publish refreshed result',async()=>{
 const f=fixture();assert.equal(f.requests.length,0);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,0);await f.advance(59_999);assert.equal(f.requests.length,0);await f.advance(1);assert.equal(f.requests.length,1)
 f.ctrl.alCambiarVisibilidad();await f.advance(10_000);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,1)
 f.requests[0].resolve(ready);await flush();assert.deepEqual(f.published,[ready]);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,2)
 f.requests[1].resolve({...ready,miPosicion:3,filas:[]});await flush();assert.equal(f.published.at(-1).miPosicion,3);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,2);f.ctrl.cerrar();assert.equal(f.timers.size,0)
})
test('hidden/blur aborts in-flight request and never publishes or polls hidden; return starts again, stale result ignored',async()=>{
 const f=fixture();await f.advance(60_000);assert.equal(f.requests.length,1);f.show(false);assert.equal(f.requests[0].signal.aborted,true);await f.advance(180_000);assert.equal(f.requests.length,1);f.requests[0].resolve(ready);await flush();assert.deepEqual(f.published,[])
 f.show(true);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,2);f.requests[1].resolve(ready);await flush();assert.deepEqual(f.published,[ready]);f.ctrl.cerrar()
})
test('transient failures remove unverified rows, retry visible later, timeout aborts, denial stops until new server snapshot',async()=>{
 const f=fixture();await f.advance(60_000);f.requests[0].reject(Error('network'));await flush();assert.deepEqual(f.published,[failed]);await f.advance(60_000);assert.equal(f.requests.length,2);await f.advance(20_000);assert.equal(f.requests[1].signal.aborted,true);assert.deepEqual(f.published,[failed,failed]);f.requests[1].resolve(ready);await flush();assert.deepEqual(f.published,[failed,failed]);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,3)
 f.requests[2].resolve(lib.rankingRetoNoDisponible('denegado'));await flush();assert.equal(f.published.at(-1).estado,'denegado');await f.advance(180_000);f.ctrl.alCambiarVisibilidad();assert.equal(f.requests.length,3);assert.equal(f.timers.size,0)
})
test('cleanup aborts pending and prevents a delayed resolution from overwriting new authorization',async()=>{
 const f=fixture();await f.advance(60_000);f.ctrl.cerrar();assert.equal(f.requests[0].signal.aborted,true);assert.equal(f.timers.size,0);f.requests[0].resolve(ready);await flush();assert.deepEqual(f.published,[])
})
test('server component excludes QA and passes only projected DTO; component connects focus, blur and visibility listeners',()=>{
 const wrapper=read('src/components/reto/RetoRanking.tsx'),client=read('src/components/reto/RetoRankingLive.tsx');assert.match(wrapper,/if\(vistaPrevia\)return/);assert.match(wrapper,/lectura=\{rankingRetoVisible\(lectura\)\}/);assert.doesNotMatch(wrapper,/['"]use client['"]/);assert.match(client,/lectura\.estado==='denegado'\|\|lectura\.estado==='deshabilitado'/);assert.match(client,/document\.visibilityState==='visible'&&document\.hasFocus\(\)/)
 for(const event of ['focus','blur','visibilitychange']){assert.match(client,new RegExp("addEventListener\\('"+event));assert.match(client,new RegExp("removeEventListener\\('"+event))}
 assert.match(client,/control\.cerrar\(\)/);assert.match(read('src/components/reto/RetoVentas.module.css'),/\.sourceHead strong\{font-family:var\(--font-poppins\),sans-serif/)
})
