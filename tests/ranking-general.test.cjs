const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(file,deps={},globals={}){
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','module','exports',...Object.keys(globals),code)(name=>deps[name]??require(name),m,m.exports,...Object.values(globals));return m.exports
}
const testAccounts=load('src/lib/test-accounts.ts')
const rules=load('src/lib/ranking-general.ts',{'./results':load('src/lib/results.ts'),'./test-accounts':testAccounts})
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const perfil=(n,over={})=>({id:id(n),nombre:'Afiliada '+n,rol:'alumna',estado:'activa',tipo_usuario:'gratuito',desafio_socias_habilitada:false,desafio_socias_estado:'no_aplica',socias_farmaci_habilitada:false,...over})
const perfiles=[
 perfil(1,{tipo_usuario:'socia'}),perfil(2,{tipo_usuario:'desafio',desafio_socias_habilitada:true,desafio_socias_estado:'habilitada'}),perfil(3,{socias_farmaci_habilitada:true}),perfil(4),perfil(5),perfil(6),perfil(7,{tipo_usuario:'desafio',desafio_socias_estado:'pendiente'}),perfil(8,{rol:'admin',tipo_usuario:'socia'}),perfil(9,{estado:'pausada',tipo_usuario:'socia'}),perfil(10,{id:testAccounts.CUENTAS_PRUEBA_IDS[0],tipo_usuario:'socia'}),perfil(11,{rol:'afiliada'}),perfil(12,{tipo_usuario:'desafio',desafio_socias_habilitada:true,desafio_socias_estado:'bloqueada'}),
]
const accesos=[{usuaria_id:id(5),habilitada:true},{usuaria_id:id(1),habilitada:true},{usuaria_id:id(9),habilitada:true}]
const reto=[{usuaria_id:id(4),estado:'aprobada'},{usuaria_id:id(1),estado:'aprobada'}]
const totals=[{owner_id:id(1),points:'250'},{owner_id:id(2),points:'250'},{owner_id:id(3),points:'100'},{owner_id:id(6),points:'999999'},{owner_id:id(9),points:'20000'},{owner_id:testAccounts.CUENTAS_PRUEBA_IDS[0],points:'900000'}]
test('ranking union is active approved Socias, Desafío, Farmasi, Reto, and granted free Affiliates only; dedup and exclude tests/admin/paused',()=>{
 const rows=rules.filasRankingGeneral(perfiles,accesos,reto,totals)
 assert.equal(rows.length,5);assert.deepEqual(rows.map(r=>r.id).sort(),[1,2,3,4,5].map(id))
 assert.deepEqual(rows.filter(r=>r.posicion!==null).map(r=>r.posicion),[1,1,3])
 for(const n of [4,5])assert.deepEqual(rules.propioRankingGeneral(rows,id(n)),{puntos:'0',posicion:null})
 assert.deepEqual(rules.propioRankingGeneral(rows,id(1)),{puntos:'250',posicion:1})
 assert.equal(rules.propioRankingGeneral(rows,id(6)),null)
})
test('read-only verified ledger points exact, ties, duplicate or invalid records fail closed',()=>{
 const rows=rules.filasRankingGeneral(perfiles,accesos,reto,[{owner_id:id(1),points:'9999999999999999999999'},{owner_id:id(2),points:'9999999999999999999999'},{owner_id:id(3),points:'1'}])
 assert.deepEqual(rows.slice(0,3).map(r=>r.posicion),[1,1,3]);assert.match(rules.formatearPuntosGeneral('100025'),/1.000,25/)
 for(const replacement of [[{owner_id:id(1),points:'-1'}],[{owner_id:id(1),points:'001'}],[totals[0],totals[0]]])assert.equal(rules.filasRankingGeneral(perfiles,accesos,reto,replacement),null)
 assert.equal(rules.filasRankingGeneral([...perfiles,perfiles[0]],accesos,reto,totals),null)
 assert.equal(rules.filasRankingGeneral(perfiles,[...accesos,accesos[0]],reto,totals),null)
 assert.equal(rules.filasRankingGeneral(perfiles,accesos,[...reto,{usuaria_id:id(6),estado:'pendiente'}],totals),null)
})
function server({enabled=true,usdEnabled=false,user={id:id(1)},own=perfiles[0],ownAccess=null,ownReto=null,policy={points_per_usd_hundredths:100},totalRows=totals,partial=false,serviceError=false,ownError=false}={}){
 const calls=[];const rows={perfiles,accesos_afiliadas:accesos,reto_diciembre_membresias:reto,ranking_december_policy:policy,ranking_december_totals:totalRows,ranking_usd_totals:totalRows}
 function query(table,service){
  const q={select(columns){calls.push([service?'svc':'session',table,columns]);return q},eq(){return q},neq(){return q},not(){return q},order(){return q},limit(){return q},
   maybeSingle:async()=>({data:service?rows[table]:({perfiles:own,accesos_afiliadas:ownAccess,reto_diciembre_membresias:ownReto}[table]),error:!service&&ownError}),
   then(resolve){const data=rows[table];return resolve({data,count:Array.isArray(data)?data.length+(partial&&table==='ranking_december_totals'?1:0):null,error:serviceError&&table==='ranking_december_totals'})}}
  return q
 }
 const fake=load('src/lib/ranking-general-server.ts',{
 'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user}})},from:t=>query(t,false)})},'./supabase/admin':{isAdminSupabaseConfigured:()=>true,createAdminClient:()=>({from:t=>query(t,true),rpc:t=>{calls.push(['rpc',t]);return query(t,true)}})},'./ranking-general':rules,'./test-accounts':testAccounts,'./ranking-usd':{rankingUsdHabilitado:v=>v==='true'}
 },{process:{env:{SOCIAS_RANKING_GENERAL_ENABLED:enabled?'true':'false',SOCIAS_RANKING_USD_ENABLED:usdEnabled?'true':'false'}}})
 return{...fake,calls}
}
test('student receives own projection only, never peer IDs/names or evidence, legacy currency/commissions not queried',async()=>{
 const f=server();assert.deepEqual(await f.leerRankingGeneralPropio(),{estado:'listo',puntos:'250',posicion:1})
 const routes=f.calls.flat().filter(x=>typeof x==='string').join(' ')
 assert.match(routes,/ranking_december_totals/);assert.doesNotMatch(routes,/ventas_afiliadas|comisiones_total|archivo_url|comprador_email|receipt_digest/)
 const gratis=server({user:{id:id(5)},own:perfiles[4],ownAccess:accesos[0]});assert.deepEqual(await gratis.leerRankingGeneralPropio(),{estado:'listo',puntos:'0',posicion:null})
 const retoOnly=server({user:{id:id(4)},own:perfiles[3],ownReto:reto[0]});assert.deepEqual(await retoOnly.leerRankingGeneralPropio(),{estado:'listo',puntos:'0',posicion:null})
})
test('disabled, unauthorized or pure-free student never performs service aggregation',async()=>{
 for(const config of [{enabled:false},{user:null},{user:{id:id(6)},own:perfiles[5]},{user:{id:id(9)},own:perfiles[8]},{user:{id:id(8)},own:perfiles[7]},{user:{id:testAccounts.CUENTAS_PRUEBA_IDS[0]},own:perfiles[9]}]){
  const f=server(config);const result=await f.leerRankingGeneralPropio();assert.ok(['deshabilitado','denegado'].includes(result.estado));assert.equal(f.calls.some(x=>x[0]==='svc'||x[0]==='rpc'),false)
 }
 const f=server();assert.deepEqual(await f.leerRankingGeneralFlor(),{estado:'denegado'});assert.equal(f.calls.some(x=>x[0]==='svc'||x[0]==='rpc'),false)
})
test('Flor alone receives complete roster; missing rule distinct from confirmed zero, failures/partial return error',async()=>{
 const admin={user:{id:id(8)},own:perfiles[7]}
 const full=server(admin);const result=await full.leerRankingGeneralFlor();assert.equal(result.estado,'listo');assert.equal(result.filas.length,5)
 const pending=await server({...admin,policy:null,totalRows:[]}).leerRankingGeneralFlor();assert.equal(pending.estado,'sin_regla');assert.equal(pending.filas.length,5);assert.ok(pending.filas.every(r=>r.posicion===null))
 assert.deepEqual(await server({policy:null,totalRows:[]}).leerRankingGeneralPropio(),{estado:'sin_regla'})
 for(const extra of [{partial:true},{serviceError:true},{policy:null},{policy:{points_per_usd_hundredths:0}}])assert.deepEqual(await server(extra).leerRankingGeneralPropio(),{estado:'error'})
})
test('SSR student only private score/position, honest empty; Flor top and full list in separate admin view',async()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const {RankingGeneralAlumna,RankingGeneralFlor}=load('src/components/RankingGeneral.tsx',{
 'next/link':{default:props=>React.createElement('a',props)},'@/lib/ranking-general':rules,
 '@/lib/ranking-usd':{RANKING_USD_COBERTURA:'Nueva fuente'},'./RankingUsdComisiones':{default:()=>null},'@/lib/ranking-general-server':{usarFuenteRankingUsd:()=>false,leerRankingGeneralPropio:async()=>({estado:'listo',puntos:'0',posicion:null}),leerRankingGeneralFlor:async()=>({estado:'listo',filas:rules.filasRankingGeneral(perfiles,accesos,reto,totals)})}
 })
 const own=render(await RankingGeneralAlumna());assert.match(own,/Mis puntos/);assert.match(own,/Mi posición/);assert.match(own,/Todavía no tenés actividad puntuada/);assert.doesNotMatch(own,/Afiliada [1-5]/)
 const top=render(await RankingGeneralFlor({}));assert.match(top,/Top afiliadas/);assert.match(top,/Afiliada 1/);assert.doesNotMatch(top,/Afiliada 4/);assert.match(top,/href="\/admin\/ranking-general"/)
 const list=render(await RankingGeneralFlor({completo:true}));for(let i=1;i<=5;i++)assert.match(list,new RegExp('Afiliada '+i));assert.match(list,/Sin actividad/)
})

test('explicit USD source uses only verified new ledger, never combines December or asks for old policy',async()=>{
 const f=server({usdEnabled:true,policy:null,totalRows:[{owner_id:id(1),points:'2550'}]})
 assert.deepEqual(await f.leerRankingGeneralPropio(),{estado:'listo',puntos:'2550',posicion:1})
 const calls=JSON.stringify(f.calls)
 assert.match(calls,/ranking_usd_totals/);assert.doesNotMatch(calls,/ranking_december_(totals|policy)/)
 assert.equal(rules.formatearPuntosGeneral('2550'),'25,5')
})
test('USD dashboard exposes own sale intake and compact shortcuts; Flor top stays free of review controls until full list',async()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const {RankingGeneralAlumna,RankingGeneralFlor}=load('src/components/RankingGeneral.tsx',{
 'next/link':{default:props=>React.createElement('a',props)},'@/lib/ranking-general':rules,'@/lib/ranking-usd':{RANKING_USD_COBERTURA:'Comisiones individuales verificadas en USD · 1 USD = 1 punto'},
 './RankingUsdComisiones':{default:({admin=false})=>React.createElement('div',{'data-intake':admin?'flor':'alumna'})},
 '@/lib/ranking-general-server':{usarFuenteRankingUsd:()=>true,leerRankingGeneralPropio:async()=>({estado:'listo',puntos:'2550',posicion:1}),leerRankingGeneralFlor:async()=>({estado:'listo',filas:rules.filasRankingGeneral(perfiles,accesos,reto,totals)})}
 })
 const own=render(await RankingGeneralAlumna());assert.match(own,/1 USD = 1 punto/);assert.match(own,/25,5/);assert.match(own,/data-intake="alumna"/);assert.doesNotMatch(own,/edición de diciembre/i)
 const compact=render(await RankingGeneralAlumna({compacto:true}));assert.match(compact,/href="\/inicio#mi-ranking"/);assert.doesNotMatch(compact,/data-intake/)
 const top=render(await RankingGeneralFlor({}));assert.match(top,/Top afiliadas/);assert.doesNotMatch(top,/data-intake/)
 const full=render(await RankingGeneralFlor({completo:true}));assert.match(full,/data-intake="flor"/)
})

test('Diciembre dashboard keeps individual ranking and commission intake inside closed details',async()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const {RankingGeneralAlumna}=load('src/components/RankingGeneral.tsx',{
 'next/link':{default:props=>React.createElement('a',props)},'@/lib/ranking-general':rules,'@/lib/ranking-usd':{RANKING_USD_COBERTURA:'Comisiones individuales verificadas en USD'},
 './RankingUsdComisiones':{default:()=>React.createElement('div',{'data-intake':'alumna'})},
 '@/lib/ranking-general-server':{usarFuenteRankingUsd:()=>true,leerRankingGeneralPropio:async()=>({estado:'listo',puntos:'2550',posicion:1})}
 })
 const html=render(await RankingGeneralAlumna({panelDiciembre:true}))
 assert.match(html,/Mis puntos/);assert.match(html,/Mi posición/);assert.match(html,/1 USD de comisión verificada = 1 punto/);assert.match(html,/<details[^>]*><summary[^>]*>Mis comisiones verificadas/);assert.match(html,/data-intake="alumna"/);assert.doesNotMatch(html,/<details[^>]*\bopen\b|\/inicio#mi-ranking/)
})
