const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
function load(file, deps = {}) {
 const m={exports:{}}
 const src=fs.readFileSync(path.join(__dirname,'..',file),'utf8')
 new Function('require','module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports)
 return m.exports
}
const photo=load('src/lib/whop-photo.ts')
const account=load('src/lib/whop-connection.ts')
const domain=load('src/lib/whop-public-catalog.ts',{'./whop-connection':account,'./whop-photo':photo})
const now=new Date().toISOString()
const product=n=>({productoId:'prod_fixture'+n,titulo:'Cartera de prueba',varianteId:'plan_fixture'+n,precioARS:'504000.00',foto:'faltante'})
const inventory={estado:'lista',cuenta:account.WHOP_EXPECTED_BUSINESS,consultadoEn:now,productos:[]}
// December 2026: explicitly approved capacity increase; never auto-select products.
test('exactly 160 individually selected products fit the mirror; 161 and duplicates fail closed',()=>{
 assert.equal(domain.WHOP_MIRROR_MAX,160)
 const candidates=Array.from({length:161},(_,i)=>product(i+10))
 const complete={...inventory,productos:candidates}
 const ids=candidates.map(p=>p.productoId)
 const confirmed={revision:11,ids:ids.slice(0,160),confirmado:true}
 assert.equal(domain.parseMirrorSelection(confirmed).ids.length,160)
 assert.equal(domain.parseMirrorSelection({...confirmed,ids}),null)
 assert.equal(domain.mirrorSelection(complete,ids),null)
 const selected=domain.mirrorSelection(complete,confirmed.ids)
 assert.equal(selected.length,160)
 const snapshot=domain.mirrorSnapshot({key:'mujerblack',revision:12,observed_at:now,items:selected})
 assert.equal(snapshot.publico.productos.length,160)
 assert.ok(domain.esMirrorPublico(snapshot.publico))
 assert.equal(domain.mirrorSnapshot({key:'mujerblack',revision:12,observed_at:now,items:[...selected,{...selected[0],productId:'prod_over_cap',variantId:'plan_over_cap'}]}),null)
 assert.equal(domain.mirrorSelection(complete,[...confirmed.ids.slice(0,159),confirmed.ids[0]]),null)
})

test('complete provider inventories fitting 160 selected plus excluded records are read without truncation', async()=>{
 const inv=load('src/lib/whop-inventory.ts',{'./whop-connection':account,'./whop-photo':photo})
 assert.equal(inv.INVENTORY_PAGE_SIZE,5)
 assert.equal(inv.INVENTORY_MAX_ROWS,200)
 const provider=load('src/lib/whop-inventory-server.ts',{'server-only':{},'./whop-connection':account,
 './whop-connection-server':{comprobarConexionWhop:async()=>({estado:'verificado',cuenta:{id:account.WHOP_EXPECTED_BUSINESS}}),leerAcotado:async r=>r.json()},
 './whop-catalog-probe':{WHOP_PRODUCT_VERSION:'fixture'},'./whop-inventory':inv})
 const rows=Array.from({length:145},(_,i)=>({id:'prod_read'+i,title:'Producto '+i,visibility:'visible',account:{id:account.WHOP_EXPECTED_BUSINESS},
 default_variant:{id:'plan_read'+i,visibility:'visible',billing_type:'one_time',initial_price:{amount:'1000.00',currency:'ars'}},gallery_images:[]}))
 let pages=0
 const env={WHOP_API_KEY:'fixture-key',SOCIAS_WHOP_INVENTARIO_PREVIEW_ENABLED:'true'}
 const result=await provider.leerInventarioWhop(env,async()=>{let i=pages++*5;return new Response(JSON.stringify({data:rows.slice(i,i+5),page_info:{has_next_page:i+5<rows.length,end_cursor:'page'+pages,total_count:145,total_count_capped:false}}),{headers:{'content-type':'application/json'}})})
 assert.equal(result.estado,'lista')
 assert.equal(result.productos.length,145)
 assert.equal(pages,29)
 assert.ok(inv.esResultadoInventario(result))
 const invalid=await provider.leerInventarioWhop(env,async()=>new Response(JSON.stringify({data:rows.slice(0,5),page_info:{has_next_page:true,end_cursor:'more',total_count:201,total_count_capped:false}}),{headers:{'content-type':'application/json'}}))
 assert.equal(invalid.estado,'incompleto')
 assert.deepEqual(invalid.productos,[])
})
