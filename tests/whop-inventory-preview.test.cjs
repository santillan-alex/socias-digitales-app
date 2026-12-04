// Synthetic provider fixtures only; no real credentials, network, DB or payments.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const account=load('src/lib/whop-connection.ts'),id=account.WHOP_EXPECTED_BUSINESS
const photo=load('src/lib/whop-photo.ts'),domain=load('src/lib/whop-inventory.ts',{'./whop-connection':account,'./whop-photo':photo}),probe=load('src/lib/whop-catalog-probe.ts',{'./whop-connection':account}),key='fixture-secret-only'
const conn=load('src/lib/whop-connection-server.ts',{'server-only':{},'./admin-auth':{},'./whop-connection':account})
const server=load('src/lib/whop-inventory-server.ts',{'server-only':{},'./whop-connection':account,'./whop-connection-server':conn,'./whop-catalog-probe':probe,'./whop-inventory':domain})
const product=(n=1,over={})=>({id:'prod_fixture'+n,title:n===2?'Demo affiliates':'Mochila sintética '+n,visibility:'visible',account:{id},default_variant:{id:'plan_fixture'+n,visibility:'visible',billing_type:'one_time',initial_price:{amount:'20000.00',currency:'ars'}},gallery_images:[],metadata:{secret:key},...over})
const page=(rows,next=null,total=undefined)=>({data:rows,page_info:{has_next_page:next!==null,end_cursor:next,...(total===undefined?{}:{total_count:total,total_count_capped:false})}})
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}})
const env={VERCEL_ENV:'production',WHOP_API_KEY:key,SOCIAS_WHOP_INVENTARIO_PREVIEW_ENABLED:'true'}
const active={id,title:'MujerBlack',route:'mujerblack',status:'active'}
const run=async(pages,extra={})=>{const calls=[];const out=await server.leerInventarioWhop({...env,...extra},async(url,options)=>{calls.push([url,options]);return calls.length===1?json(active):json(pages[calls.length-2])});return {out,calls}}
test('25 synthetic store entries including Demo retained, pagination exact, no secret/gallery URL/metadata',async()=>{
 const ps=Array.from({length:25},(_,i)=>product(i+1))
 const {out,calls}=await run(Array.from({length:5},(_,i)=>page(ps.slice(i*5,i*5+5),i===4?null:'cursor'+(i+1),25)))
 assert.equal(out.estado,'lista');assert.ok(domain.esResultadoInventario(out));assert.equal(out.productos.length,25);assert.equal(out.productos[1].titulo,'Demo affiliates')
 assert.equal(calls.length,6);assert.equal(calls[0][0],'https://api.whop.com/api/v1/accounts/me')
 for(const [n,[u,o]] of calls.slice(1).entries()){const url=new URL(u);assert.equal(url.origin,'https://api.whop.com');assert.equal(url.pathname,'/api/v1/products');assert.equal(url.searchParams.get('account_id'),id);assert.equal(url.searchParams.get('first'),'5');assert.equal(url.searchParams.get('visibilities'),'visible');assert.equal(url.searchParams.get('after'),n===0?null:'cursor'+n);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers['Api-Version-Date'],'2026-11-30')}
 assert.doesNotMatch(JSON.stringify(out),/fixture-secret-only|metadata|gallery_images|cursor/)
})
test('invalid non-ARS, hidden or recurring default variant not selectable; photo metadata only',()=>{
 const base=product().default_variant
 for(const v of [null,{...base,visibility:'hidden'},{...base,billing_type:'renewal'},{...base,initial_price:{amount:'1',currency:'usd'}},{...base,initial_price:{amount:'-1',currency:'ars'}},{...base,initial_price:{amount:'1.001',currency:'ars'}}]){
  const p=domain.proyectarPaginaInventario(page([product(1,{default_variant:v})]),key);assert.equal(p.rows[0].varianteId,null);assert.equal(p.rows[0].precioARS,null)
 }
 const p=domain.proyectarPaginaInventario(page([product(1,{gallery_images:[{id:'file_fixture',content_type:'image/png',url:'https://example.invalid/private'}]})]),key)
 assert.equal(p.rows[0].foto,'informada');assert.doesNotMatch(JSON.stringify(p),/example.invalid/)
})
test('reject wrong account, hidden/invalid IDs, credential text and bad cursor rather than partial results',()=>{
 for(const p of [product(1,{account:{id:'biz_other'}}),product(1,{visibility:'hidden'}),product(1,{id:'bad'}),product(1,{title:key})])assert.equal(domain.proyectarPaginaInventario(page([p]),key),null)
 assert.equal(domain.proyectarPaginaInventario(page([product()],key),key),null)
 assert.equal(domain.proyectarPaginaInventario(page([], 'next'),key),null)
})
test('duplicate row, variant, cursor, changing total or page cap invalidates whole inventory',async()=>{
 for(const pages of [[page([product(1)],'a'),page([product(1)])],[page([product(1)],'a'),page([product(2,{default_variant:product(1).default_variant})])],[page([product(1)],'a'),page([product(2)],'a')],[page([product(1)],'a',2),page([product(2)],null,3)],[page([product(1)],null,2)],Array.from({length:domain.INVENTORY_MAX_PAGES},(_,i)=>page([product(i+1)],'next'+i))]){
  const {out}=await run(pages);assert.equal(out.estado,'incompleto');assert.deepEqual(out.productos,[])
 }
})
test('gate off or wrong deployment never sends provider request, wrong account or deny stops first',async()=>{
 for(const extra of [{SOCIAS_WHOP_INVENTARIO_PREVIEW_ENABLED:'false'},{VERCEL_ENV:'preview'}])assert.equal((await run([],extra)).calls.length,0)
 for(const identity of [{id:'biz_wrong',status:'active'},{id,status:'inactive'}]){let calls=0;const out=await server.leerInventarioWhop(env,async()=>{calls++;return json(identity)});assert.equal(calls,1);assert.notEqual(out.estado,'lista')}
 let calls=0;const out=await server.leerInventarioWhop(env,async()=>++calls===1?json(active):json({error:key},403));assert.equal(out.estado,'sin_permiso');assert.equal(calls,2);assert.deepEqual(out.productos,[]);assert.ok(!JSON.stringify(out).includes(key))
})
test('entrypoint checks origin body and active admin, gate before provider GET',async()=>{
 let calls=0,auth=403,gate=false
 const route=load('src/app/api/admin/afiliadas/productos/whop/inventory/route.ts',{'@/lib/whop-connection-server':{autorizarChequeoWhop:async()=>({status:auth}),whopJson:conn.whopJson},'@/lib/whop-inventory-server':{inventarioWhopHabilitado:()=>gate},'@/lib/whop-public-catalog-server':{leerInventarioWhopParaEspejo:async()=>{calls++;return {estado:'fixture'}}},'@/lib/metrics':{origenMetricasPermitido:(o,u)=>o===new URL(u).origin},'@/lib/class-cover-server':{leerImagenAcotada:async r=>new Uint8Array(await r.arrayBuffer())}})
 const url='https://example.invalid/api/admin/afiliadas/productos/whop/inventory',rq=(origin='https://example.invalid',body=undefined,query='')=>new Request(url+query,{method:'POST',headers:{origin},body})
 assert.equal(route.GET,undefined);assert.equal((await route.POST(rq())).status,403);auth=200;assert.equal((await route.POST(rq())).status,404);gate=true
 for(const q of [rq('https://other.invalid'),rq(undefined,'body'),rq(undefined,undefined,'?account=other')])assert.equal((await route.POST(q)).status,403)
 assert.equal(calls,0);assert.equal((await route.POST(rq())).status,200);assert.equal(calls,1)
})
test('UI mounts only gated admin and selection is local/no import action; mapping SQL is private read only',()=>{
 const page=read('src/app/admin/afiliadas/productos/whop/page.tsx'),ui=read('src/app/admin/afiliadas/productos/whop/WhopInventario.tsx'),sql=read('supabase/whop-product-mapping-proposed.sql')
 assert.match(page,/auth.status===200&&inventarioWhopHabilitado\(\)&&<WhopInventario espejo=\{espejoWhopHabilitado\(\)\}\/>/);assert.match(ui,/useState<string\[\]>\(\[\]\)/);assert.match(ui,/La consulta no modifica fichas manuales/);assert.equal((ui.match(/fetch\(/g)||[]).length,1);assert.doesNotMatch(ui,/localStorage|sessionStorage|Comprar|window\.open/)
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all.*public,anon,authenticated,service_role/);assert.match(sql,/grant select.*service_role/);assert.doesNotMatch(sql,/grant (insert|update|delete)|create function/i)
})
test('synthetic component render: Demo visible unselected, unsupported ARS variant disabled; no buy or write controls',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
 const fixture={estado:'lista',cuenta:id,consultadoEn:new Date().toISOString(),productos:[...domain.proyectarPaginaInventario(page([product(2),product(3,{default_variant:null})])).rows]}
 let call=0
 const hooks={...React,useState(initial){const n=call++;return [n===0?fixture:initial,()=>{}]},useRef:()=>({current:false})}
 const view=load('src/app/admin/afiliadas/productos/whop/WhopInventario.tsx',{'react':hooks,'@/lib/whop-inventory':domain,'./WhopPublicarEspejo':{default:()=>null}})
 const html=renderToStaticMarkup(React.createElement(view.default))
 assert.match(html,/Demo affiliates/);assert.match(html,/0 seleccionadas para revisión local/);assert.match(html,/Precio ARS de pago único no comprobado/);assert.match(html,/disabled=""/);assert.doesNotMatch(html,/checked=""|Comprar|Importar ahora|whop\.com\/checkout/)
})

test('minimum query shape and specific safe diagnostics, no partial rows',async()=>{
 const ok=await run([page([product(1,{title:'  Mochila sintética 1  '})])])
 assert.equal(ok.out.estado,'lista');assert.equal(ok.out.productos[0].titulo,'Mochila sintética 1')
 const u=new URL(ok.calls[1][0]);assert.deepEqual([...u.searchParams.keys()].sort(),['account_id','first','include_total_count','visibilities'])
 for(const [value,state] of [[{},'estructura_invalida'],[page([product(1,{account:{id:'biz_other'}})]),'cuenta_inconsistente'],[page([product(1,{title:'abc\nxyz'})]),'fila_invalida']]){
  const {out}=await run([value]);assert.equal(out.estado,state);assert.deepEqual(out.productos,[])
 }
 for(const [status,state] of [[400,'solicitud_rechazada'],[500,'proveedor_no_disponible']]){
  let calls=0;const out=await server.leerInventarioWhop(env,async()=>++calls===1?json(active):json({error:key},status));assert.equal(out.estado,state);assert.deepEqual(out.productos,[]);assert.ok(!JSON.stringify(out).includes(key))
 }
 let calls=0;const out=await server.leerInventarioWhop(env,async()=>{if(++calls===1)return json(active);throw Error(key)});assert.equal(out.estado,'transporte');assert.ok(!JSON.stringify(out).includes(key))
 calls=0;const invalid=await server.leerInventarioWhop(env,async()=>++calls===1?json(active):new Response(key,{headers:{'content-type':'text/plain'}}));assert.equal(invalid.estado,'respuesta_invalida');assert.deepEqual(invalid.productos,[]);assert.ok(!JSON.stringify(invalid).includes(key))
})

test('public product gallery URLs only, exact same product and no credentials or signed query',()=>{
 const good='https://whop.com/core/images/whop/i/mujerblack/prod_fixture1/?v=abc'
 const sample=product(1,{gallery_images:[{id:'file_fixture',content_type:'image/jpeg',url:good}]})
 const p=domain.proyectarPaginaInventario(page([sample]),key)
 assert.equal(p.rows[0].fotoUrl,good);assert.equal(p.rows[0].fotoHost,'whop.com')
 for(const url of ['https://whop.com/core/images/whop/i/mujerblack/prod_other/?v=abc','https://img-v2-prod.whop.com/img?a=secret','https://evil.example/img.jpg','https://img-v2-prod.whop.com.evil.example/img.jpg','https://img-v2-prod.whop.com:123/img.jpg','https://img-v2-prod.whop.com/'+key]){
  const img=domain.proyectarPaginaInventario(page([product(1,{gallery_images:[{id:'file_fixture',content_type:'image/jpeg',url}]})]),key).rows[0]
  assert.equal(img.fotoUrl,undefined)
 }
 const unapproved='https://example-whop-bucket.s3.amazonaws.com/path.jpg?X-Amz-Signature=private'
 const s=domain.proyectarPaginaInventario(page([product(1,{gallery_images:[{id:'file_fixture',content_type:'image/png',url:unapproved}]})]),key).rows[0]
 assert.equal(s.fotoUrl,undefined);assert.equal(s.fotoHost,'example-whop-bucket.s3.amazonaws.com');assert.doesNotMatch(JSON.stringify(s),/Signature|path.jpg/)
})

test('official public merchant and product routes produce a bounded direct product link, never guessed affiliate code',()=>{
 const route='cartera-michael-kors-jet-set-negra'
 const raw=product(1,{account:{id,route:'mujerblack'},route})
 const parsed=domain.proyectarPaginaInventario(page([raw]),key)
 assert.equal(parsed.rows[0].productoUrl,'https://whop.com/mujerblack/'+route)
 for(const bad of ['../../login','foo?affiliate=bad','https://other.invalid','foo#bar','foo%2Fbar','MujerBlack']){
  assert.equal(domain.proyectarPaginaInventario(page([{...raw,route:bad}]),key).rows[0].productoUrl,undefined)
 }
 assert.equal(domain.proyectarPaginaInventario(page([{...raw,account:{id,route:'otra'}}]),key).rows[0].productoUrl,undefined)
 assert.equal(domain.proyectarPaginaInventario(page([{...raw,default_variant:null}]),key).rows[0].productoUrl,undefined)
})


test('known test, OAuth, shipping and unrelated records are excluded; current catalogue status is explicit',()=>{
 const retail=domain.proyectarPaginaInventario(page([product(1)])).rows[0];assert.equal(domain.esProductoComercialReto(retail),true);assert.equal(domain.estadoInventarioReto(retail,new Set()),'pendiente');assert.equal(domain.estadoInventarioReto(retail,new Set([retail.productoId])),'publicado');
 for(const productoId of ['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg'])assert.equal(domain.estadoInventarioReto({...retail,productoId},new Set()),'excluido');
 assert.equal(domain.estadoInventarioReto({...retail,titulo:'PRUEBA INTERNA — NUEVA'},new Set()),'excluido');
})
