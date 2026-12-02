/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>deps[n]??require(n));return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',vid='plan_psM8j7IyE5QqG'
const c={id:'ch_fixture',created_at:'2026-12-02T09:47:20Z',account_id:seller,mode:'payment',affiliate_code:'lucassion',redirect_url:null,purchase_url:'https://whop.com/checkout/ch_fixture/',variant:{id:vid,visibility:'visible',billing_type:'one_time',release_method:'buy_now',currency:'ars',initial_price:504000}}
const page=(data=[c],next=null)=>({data,page_info:{has_next_page:next!==null,end_cursor:next}})
function fixture(responses,opts={}){
 const calls=[],env={SOCIAS_WHOP_LUCAS_CHECKOUT_RECOVERY_ENABLED:opts.disabled?'false':'true',WHOP_API_KEY:'synthetic_key'}
 const s=load('src/lib/whop-lucas-recovery-server.ts',{'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id:opts.foreign?'biz_wrong':seller}}),leerAcotado:r=>r.json()}})
 const transport=async(url,init)=>{calls.push({url,method:init.method,cache:init.cache,redirect:init.redirect});const x=responses.shift();if(x===undefined)throw Error();return new Response(JSON.stringify(x.body??x),{status:x.status??200,headers:{'content-type':'application/json'}})}
 return {calls,run:()=>s.recuperarCheckoutLucas(env,transport)}
}
test('disabled or foreign account never reads configs',async()=>{for(const o of [{disabled:true},{foreign:true}]){const f=fixture([],o);assert.notEqual((await f.run()).estado,'configuracion_encontrada');assert.equal(f.calls.length,0)}})
test('exact bounded list and unique unchanged GET readback, no provider POST, no attribution claim',async()=>{
 const f=fixture([page(),c]);assert.deepEqual(await f.run(),{estado:'configuracion_encontrada',url:c.purchase_url,atribucionComprobada:false})
 assert.equal(f.calls.length,2);assert.ok(f.calls.every(x=>x.method==='GET'&&x.cache==='no-store'&&x.redirect==='error'));const u=new URL(f.calls[0].url);assert.equal(u.pathname,'/api/v1/checkout_configurations');assert.equal(u.searchParams.get('account_id'),seller);assert.equal(u.searchParams.get('variant_id'),vid);assert.equal(u.searchParams.get('created_after'),'2026-12-02T09:45:00.000Z');assert.equal(u.searchParams.get('created_before'),'2026-12-02T09:50:00.000Z');assert.equal(f.calls[1].url,'https://api.whop.com/api/v1/checkout_configurations/ch_fixture')
})
test('empty or exact wrong-code read does not claim creation; ambiguous results remain blocked',async()=>{
 const other={...c,id:'ch_other',affiliate_code:'other',purchase_url:'https://whop.com/checkout/ch_other/'}
 for(const [data,state] of [[[page([])],'sin_configuracion'],[[page([other])],'sin_configuracion'],[[{status:403,body:{error:'forbidden'}}],'sin_permiso'],[[page([c,{...c,id:'ch_other',purchase_url:'https://whop.com/checkout/ch_other/'}])],'incompleto'],[[page([c],'cursor'),page([c])],'incompleto'],[[page([{...c,created_at:'2026-12-02T08:30:00Z'}])],'incompleto'],[[page([c]),{...c,affiliate_code:'other'}],'incompleto'],[[page([{...c,purchase_url:'https://evil.invalid'}])],'incompleto'],[[page([c]),{...c,variant:{...c.variant,initial_price:1}}],'incompleto']]){
 const f=fixture(data);assert.deepEqual(await f.run(),{estado:state,url:null,atribucionComprobada:false});assert.ok(f.calls.every(x=>x.method==='GET'))
 }
 assert.equal((await fixture([page([other],'cursor'),page([c]),c]).run()).estado,'configuracion_encontrada')
})
test('active admin empty same-origin POST locally, gated UI, server provider never POST',()=>{const route=read('src/app/api/admin/afiliadas/productos/whop/lucas-recovery/route.ts'),view=read('src/app/admin/afiliadas/productos/whop/page.tsx'),server=read('src/lib/whop-lucas-recovery-server.ts');assert.match(route,/autorizarChequeoWhop\(\)/);assert.match(route,/leerImagenAcotada\(request,0\)/);assert.match(route,/origenMetricasPermitido/);assert.match(view,/auth.status===200&&recuperacionLucasHabilitada\(\)&&<LucasRecovery/);assert.doesNotMatch(server,/method:'POST'/)})
