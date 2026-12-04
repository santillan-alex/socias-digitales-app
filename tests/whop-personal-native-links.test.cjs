/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const load=(p,deps={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',owner='00000000-0000-4000-8000-000000000001',admin='00000000-0000-4000-8000-000000000002',productId='prod_fixture',url='https://whop.com/mujerblack/cartera-fixture?a=fixture'
const reto=load('src/lib/reto-catalogo.ts'),photo=load('src/lib/whop-photo.ts'),mirrorRules=load('src/lib/whop-public-catalog.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-photo':photo})
const rules=load('src/lib/whop-personal-native-links.ts',{'./whop-public-catalog':mirrorRules,'./reto-catalogo':reto})
const mirror={estado:'lista',consultadoEn:'2026-12-02T10:00:00Z',productos:[{id:productId,nombre:'Cartera sintética',precioARS:'504000',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/cartera-fixture'}]}
const expected={action:'submit',productId,url,expected:null,consentVersion:1}
test('exact owner-copied native URL only, no arbitrary URL, route rewriting or guessed link',()=>{
 assert.deepEqual(rules.nativeProductLink(url),{url,productUrl:mirror.productos[0].productoUrl});assert.equal(rules.matchesNativeMirror(productId,url,mirror),true)
 for(const x of ['https://whop.com.evil.invalid/mujerblack/cartera-fixture?a=fixture','https://whop.com/other/cartera-fixture?a=fixture','https://whop.com/mujerblack/cartera-fixture?a=fixture&a=other','https://whop.com/mujerblack/cartera-fixture?a=fi%78ture','https://whop.com/mujerblack/a/../cartera-fixture?a=fixture','https://whop.com/mujerblack/cartera-fixture?a=fixture#x','https://whop.com/mujerblack/cartera-fixture'])assert.equal(rules.nativeProductLink(x),null)
 assert.equal(rules.matchesNativeMirror('prod_other',url,mirror),false)
 assert.equal(rules.nativeLinkInput({...expected,ownerId:owner}),null);assert.equal(rules.nativeLinkInput({...expected,consentVersion:2}),null)
 assert.equal(rules.nativeReviewInput({ownerId:owner,productId,expected:1,decision:'aprobada'}),null)
})
test('public DTO only approved exact current mirror and display consent revision; no generic URL fallback',()=>{
 const row={productId,url,state:'aprobada',revision:2,showcaseRevision:3}
 assert.deepEqual(rules.projectNativeLinks([row],mirror,3),{[productId]:url})
 for(const r of [{...row,state:'pendiente'},{...row,state:'retirada',url:null},{...row,showcaseRevision:2},{...row,url:'https://whop.com/mujerblack/other?a=fixture'}])assert.deepEqual(rules.projectNativeLinks([r],mirror,3),{})
 assert.deepEqual(rules.projectNativeLinks([row],{estado:'error',productos:[],consultadoEn:null},3),{});assert.deepEqual(rules.projectNativeLinks([row,row],mirror,3),{})
})
function setup(opts={}){
 let current=opts.row??null,calls=[],a={owner_id:owner,slug:'maria',muestra_publica:opts.withdrawShowcase!==true,revision_muestra:3,version_consentimiento_muestra:3}
 const user={id:opts.admin?admin:owner,email:'synthetic@example.invalid',email_confirmed_at:'x',is_anonymous:opts.anonymous}
 function q(table){let filters={},change=null,insert=false;const x={select(){return x},eq(k,v){filters[k]=v;return x},order(){return x},limit(){return x},update(v){change=v;return x},insert(v){change=v;insert=true;return x},async maybeSingle(){if(table==='perfiles')return{data:{id:admin,estado:'activa'},error:null};if(table==='catalogo_personal_aliases')return{data:opts.foreignAlias?{...a,owner_id:admin}:a,error:null};return{data:current&&current.owner_id===filters.owner_id&&current.product_id===filters.product_id?current:null,error:null}},then(resolve){if(change){calls.push({change,filters});if(!opts.conflict&&(insert&&!current||current&&filters.owner_id===current.owner_id&&filters.product_id===current.product_id&&filters.revision===current.revision&&(!filters.state||filters.state===current.state)))current={...current,...change};return resolve({error:null})}return resolve({data:current&&(filters.owner_id===undefined||current.owner_id===filters.owner_id)?[current]:[],error:null})}};return x}
 const db={auth:{getUser:async()=>({data:{user},error:null})},from:q},service={from:q}
 const m=load('src/lib/whop-personal-native-links-server.ts',{'server-only':{},'./supabase/server':{createClient:async()=>db},'./supabase/admin':{createAdminClient:()=>service},'./admin-auth':{autorizarAdmin:async()=>opts.admin?{user,supabase:db}:{error:{status:403}}},'./catalogo-personal-server':{muestraPersonalHabilitada:()=>true,leerMiMuestra:async()=>({elegible:opts.eligible!==false,muestra:{alias:'maria',revision:3,publica:a.muestra_publica},habilitada:true}),leerMuestraPersonalPublica:async()=>a.muestra_publica&&opts.publicDenied!==true?{alias:'maria',productos:[]}:null},'./whop-public-catalog-server':{leerEspejoWhopPublico:async()=>mirror},'./catalogo-personal':{aliasCatalogoPersonal:x=>x==='maria'},'./reto-catalogo':reto,'./test-accounts':{esCuentaPrueba:()=>false},'./catalogo-test-pilot':{permitePilotoComercialPrueba:()=>false},'./whop-personal-native-links':rules})
 return {m,calls,get row(){return current}}
}
test('own authenticated submission only; consent, gate, and product mismatch fail closed; withdrawal purges URL',async()=>{
 const oldSchema=process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY,oldEnabled=process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED
 try{process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY='true';process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED='true'
 const s=setup();assert.equal((await s.m.guardarMiEnlaceNativo(expected)).status,200);assert.equal(s.row.owner_id,owner);assert.equal(s.row.state,'pendiente');assert.equal(s.row.native_url,url)
 for(const o of [{anonymous:true},{eligible:false},{withdrawShowcase:true}]){const x=setup(o);assert.notEqual((await x.m.guardarMiEnlaceNativo(expected)).status,200);assert.equal(x.calls.length,0)}
 const wrong=setup();assert.equal((await wrong.m.guardarMiEnlaceNativo({...expected,productId:'prod_other'})).status,422);assert.equal(wrong.calls.length,0)
 assert.equal((await s.m.guardarMiEnlaceNativo(expected)).status,409)
 process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED='false';assert.equal((await s.m.guardarMiEnlaceNativo({action:'withdraw',productId,expected:1})).status,200);assert.equal(s.row.native_url,null);assert.equal(s.row.state,'retirada')
 }finally{if(oldSchema===undefined)delete process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY;else process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY=oldSchema;if(oldEnabled===undefined)delete process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED;else process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED=oldEnabled}
})
test('Flor review must be explicit, pending exact revision, own display consent still current; public checks again',async()=>{
 const a=process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY,b=process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED
 try{process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY='true';process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED='true'
 const s=setup();await s.m.guardarMiEnlaceNativo(expected)
 const input={ownerId:owner,productId,expected:1,decision:'aprobada',confirmed:true}
 assert.equal((await s.m.revisarEnlaceNativo(input)).status,403)
 const denied=setup({admin:true,row:s.row,withdrawShowcase:true});assert.equal((await denied.m.revisarEnlaceNativo(input)).status,422)
 const flor=setup({admin:true,row:s.row});assert.equal((await flor.m.revisarEnlaceNativo({...input,expected:2})).status,409);assert.equal((await flor.m.revisarEnlaceNativo(input)).status,200)
 assert.deepEqual(await flor.m.leerEnlacesNativosPublicos('maria'),{[productId]:url})
 assert.deepEqual(await setup({row:flor.row,withdrawShowcase:true}).m.leerEnlacesNativosPublicos('maria'),{})
 assert.deepEqual(await setup({row:flor.row,publicDenied:true}).m.leerEnlacesNativosPublicos('maria'),{})
 }finally{if(a===undefined)delete process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY;else process.env.SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY=a;if(b===undefined)delete process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED;else process.env.SOCIAS_WHOP_NATIVE_LINKS_ENABLED=b}
})
test('same DB service-only draft, no public consent bypass or provider writes',()=>{
 const sql=read('supabase/whop-personal-native-links-proposed.sql'),server=read('src/lib/whop-personal-native-links-server.ts')
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all.*public,anon,authenticated,service_role/);assert.match(sql,/grant update\(native_url,state/);assert.doesNotMatch(sql,/security definer|grant .* to authenticated/)
 assert.doesNotMatch(server,/https:\/\/api.whop.com|checkout_configurations|WHOP_API_KEY/)
})

test('bulk native paste only exact distinct current product URL, one literal code; no derivation',()=>{
 const a=mirror.productos[0],b={id:'prod_second',productoUrl:'https://whop.com/mujerblack/second'}
 const products=[{id:a.id,productUrl:a.productoUrl},{id:b.id,productUrl:b.productoUrl}],other=b.productoUrl+'?a=fixture'
 assert.deepEqual(rules.parseNativeLinkBatch('  '+url+'\n'+other+'  ',products),[{productId:productId,url},{productId:b.id,url:other}])
 for(const raw of [url+'\n'+url,url+'\n'+b.productoUrl+'?a=other',url+'\nhttps://whop.com/mujerblack/not-listed?a=fixture',url+'\n'+other+'&other=x','fixture','',Array(121).fill(url).join('\n')]) assert.equal(rules.parseNativeLinkBatch(raw,products),null)
 assert.equal(rules.parseNativeLinkBatch(url,[...products,{id:'prod_duplicate',productUrl:a.productoUrl}]),null)
 assert.equal(rules.matchesNativeMirror(productId,url,{...mirror,productos:[a,{...a,id:'prod_duplicate'}]}),false)
})

test('clipboard rows preserve exact literal URLs, allow 71+ items, and show missing current names',()=>{
 const products=Array.from({length:120},(_,i)=>({id:'prod_p'+i,name:'Producto '+i,productUrl:'https://whop.com/mujerblack/p'+i}))
 const rows=products.slice(0,75).map(p=>p.name+'\t'+p.productUrl+'?a=fixture\t$1.000').join('\n')
 const batch=rules.parseNativeLinkBatch(rows,products)
 assert.equal(batch.length,75);assert.equal(batch[74].url,products[74].productUrl+'?a=fixture')
 assert.equal(rules.parseNativeLinkBatch(rows+'\nhttps://example.invalid/',products),null)
 assert.equal(rules.parseNativeLinkBatch(rows+'\nhttps://whop.com/mujerblack/p75?a=fixture#fragment',products),null)
 const saved={productId:products[75].id,url:products[75].productUrl+'?a=fixture',state:'aprobada',revision:2,showcaseRevision:3}
 const coverage=rules.nativeBatchCoverage(products,[saved],batch,3)
 assert.equal(coverage.total,120);assert.equal(coverage.approved,1);assert.equal(coverage.missing.length,44);assert.equal(coverage.missing[0].name,'Producto 76')
 assert.equal(rules.nativeBatchCoverage(products,[{...saved,url:products[75].productUrl+'?a=other'}],batch,3).mixed,true)
 const full=products.map(p=>p.productUrl+'?a=fixture').join('\n')
 assert.equal(rules.parseNativeLinkBatch(full,products).length,120)
})
test('public native projection fails closed on mixed current approved codes',()=>{
 const b={id:'prod_second',nombre:'Segundo',precioARS:'1000',categoria:'carteras',foto:'pendiente',productoUrl:'https://whop.com/mujerblack/second'}
 const m={...mirror,productos:[...mirror.productos,b]}
 const base={state:'aprobada',revision:2,showcaseRevision:3}
 assert.deepEqual(rules.projectNativeLinks([{...base,productId,url},{...base,productId:b.id,url:b.productoUrl+'?a=other'}],m,3),{})
})
