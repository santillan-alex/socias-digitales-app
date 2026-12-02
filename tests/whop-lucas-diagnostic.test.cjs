/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>deps[n]??require(n));return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',productId='prod_CJ3s5vm0KsCRr',variantId='plan_psM8j7IyE5QqG'
const product={id:productId,route:'cartera-michael-kors-jet-set-negra',visibility:'visible',account:{id:seller,route:'mujerblack'},default_variant:{id:variantId,visibility:'visible',billing_type:'one_time'}}
const row={id:'apaf_fixture',product:{id:productId},status:'active',user:{id:'user_fixture',username:'lucassion',email:'synthetic@example.invalid'},total_reward_amount_usd:{amount:'12.00'}}
const page=(rows=[row],next=null,total=rows.length)=>({data:rows,page_info:{has_next_page:next!==null,end_cursor:next},total_count:total})
function fixture(values,opts={}){
 const calls=[],env={SOCIAS_WHOP_LUCAS_DIAGNOSTIC_ENABLED:opts.disabled?'false':'true',WHOP_API_KEY:'synthetic_key'}
 const server=load('src/lib/whop-lucas-diagnostic-server.ts',{'server-only':{},'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id:opts.foreign?'biz_other':seller}}),leerAcotado:r=>r.json()}})
 const f=async(url,init)=>{calls.push({url,method:init.method,cache:init.cache,redirect:init.redirect});const x=values.shift();if(x===undefined)throw Error();return new Response(JSON.stringify(x.body??x),{status:x.status??200,headers:{'content-type':'application/json'}})}
 return {calls,run:()=>server.comprobarAfiliacionLucas(env,f)}
}
test('disabled or foreign account never reads provider product or roster',async()=>{
 for(const o of [{disabled:true},{foreign:true}]){const f=fixture([],o);assert.notEqual((await f.run()).estado,'coincidencia_activa');assert.equal(f.calls.length,0)}
})
test('exact fixed product and active username, only minimized status, no commission claim',async()=>{
 const f=fixture([product,page()]);assert.deepEqual(await f.run(),{estado:'coincidencia_activa',atribucionComprobada:false});assert.equal(f.calls.length,2);assert.equal(f.calls[0].url,'https://api.whop.com/api/v1/products/'+productId);const u=new URL(f.calls[1].url);assert.equal(u.pathname,'/api/v1/product_affiliates');assert.equal(u.searchParams.get('query'),'lucassion');assert.equal(u.searchParams.get('product_ids'),productId);assert.equal(u.searchParams.get('account_id'),seller);assert.equal(u.searchParams.get('status'),'active');assert.ok(f.calls.every(c=>c.method==='GET'&&c.cache==='no-store'&&c.redirect==='error'))
})
test('forbidden, missing, prefix and duplicate/partial pagination fail closed',async()=>{
 const prefix={...row,id:'apaf_prefix',user:{id:'user_prefix',username:'lucassion-other'}}
 for(const [data,state] of [[[product,{status:403,body:{error:'denied'}}],'sin_permiso'],[[product,page([],null,0)],'sin_coincidencia'],[[product,page([prefix])],'sin_coincidencia'],[[product,page([row],'c1',2),page([row],null,2)],'incompleto'],[[product,page([row],null,2)],'incompleto'],[[{...product,route:'other'}],'producto_no_confirmado'],[[product,page([row,{...row,id:'apaf_other'}])],'incompleto']]){
  const r=await fixture(data).run();assert.deepEqual(r,{estado:state,atribucionComprobada:false})
 }
 assert.equal((await fixture([product,page([prefix],'c1',2),page([row],null,2)]).run()).estado,'coincidencia_activa')
})
test('only authorized empty same-origin POST; UI gate off',()=>{
 const route=read('src/app/api/admin/afiliadas/productos/whop/lucas-diagnostic/route.ts'),ui=read('src/app/admin/afiliadas/productos/whop/page.tsx')
 assert.match(route,/autorizarChequeoWhop\(\)/);assert.match(route,/leerImagenAcotada\(request,0\)/);assert.match(route,/origenMetricasPermitido/);assert.match(ui,/auth.status===200&&diagnosticoLucasHabilitado\(\)&&<LucasDiagnostic/);assert.doesNotMatch(route,/request.json\(/)
})
