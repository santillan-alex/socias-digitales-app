/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server'),path=require('node:path')
function load(file,deps={}){const m={exports:{}},source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const Link=({children,prefetch:_p,...props})=>React.createElement('a',props,children),Image=({priority:_p,...props})=>React.createElement('img',props)
const Hero=load('src/components/reto-catalogo/CatalogoNavidadHero.tsx',{'next/image':{default:Image}}).default
const manual={id:'manual-one',categoria:'carteras',nombre:'Ficha manual',marca:'Marca',descripcion:'Detalle',opciones:'Color negro'}
const p1={id:'prod_fixtureA',nombre:'Cartera de muestra',precioARS:'10000',categoria:'carteras',foto:'pendiente'}
const p2={id:'prod_fixtureB',nombre:'Producto sin enlace',precioARS:'20000',categoria:'otras',foto:'pendiente'}
const mirror=(productos=[p1,p2])=>({estado:'lista',productos,consultadoEn:'2026-12-02T00:00:00Z'})
const rules={nativeProductLink:x=>typeof x==='string'&&/^https:\/\/whop\.com\/mujerblack\/[a-z-]+\?a=[a-z-]+$/.test(x)}
const mirrorCards=({productos,comprasGenerales,checkoutAlias,checkoutProductIds=[]})=>{assert.notEqual(comprasGenerales,true);return React.createElement(React.Fragment,null,...productos.map(p=>React.createElement('article',{key:p.id},React.createElement('h2',null,p.nombre),checkoutAlias&&checkoutProductIds.includes(p.id)?React.createElement('button',{'data-checkout-id':p.id,'data-checkout-alias':checkoutAlias},'Comprar'):null)))}
const manualCards=load('src/components/reto-catalogo/ManualNativeMirrorCards.tsx',{'./WhopMirrorCards':{default:mirrorCards},'@/lib/whop-personal-native-links':rules}).default
const generalFilter=(productos,busqueda,categoria)=>productos.filter(p=>(categoria==='todas'||p.categoria===categoria)&&((p.nombre+' '+(p.marca??'')+' '+(p.descripcion??'')).toLowerCase().includes(busqueda.toLowerCase())))
const filters=load('src/components/reto-catalogo/CatalogoFiltrosPublicos.tsx',{'@/lib/reto-catalogo':{filtrarCatalogoReto:generalFilter},'@/lib/whop-public-catalog':{filtrarEspejoWhop:generalFilter,WHOP_MIRROR_CATEGORY_LABELS:{carteras:'Carteras',maquillaje:'Maquillaje',perfumes:'Perfumes','ropa-interior':'Ropa interior',otras:'Otros productos'}}})
function publicPage({result={catalogo:{alias:'mi-tienda',productos:[manual]},espejo:mirror()},links={},checkoutIds=[],calls=[],search,category,sort,alias='mi-tienda'}={}){
 let state=0
 const injectedReact={...React,useState(initial){const override=[search,category,sort][state++];return React.useState(override===undefined?initial:override)}}
 const personalProducts=load('src/components/reto-catalogo/CatalogoPersonalProductos.tsx',{'react':injectedReact,'./CatalogoFiltrosPublicos':filters}).default
 const page=load('src/app/catalogo/[alias]/page.tsx',{
  '../catalogo-general.css':{},'@/components/reto-catalogo/CatalogoNavidadHero':{default:Hero},
  '@/components/reto-catalogo/CatalogoPersonalProductos':{default:personalProducts},
  'next/navigation':{notFound:()=>{throw Error('notFound')}},'next/image':{default:Image},
  '@/lib/catalogo-personal-server':{leerMuestraPersonalPublica:()=>{}},'@/lib/whop-public-catalog-server':{leerEspejoWhopPublico:()=>{}},
  '@/lib/catalogo-personal-espejo':{leerMuestraConEspejo:async who=>{assert.equal(who,alias);calls.push('showcase');return result}},
  '@/lib/whop-personal-native-links-server':{leerEnlacesNativosPublicos:async who=>{assert.equal(who,alias);calls.push('links');return links}},
  '@/lib/whop-single-checkout-server':{checkoutPublicProducts:async who=>{assert.equal(who,alias);return checkoutIds}},
  '@/components/reto-catalogo/ManualNativeMirrorCards':{default:manualCards},'@/components/reto-catalogo/WhopMirrorCards':{default:mirrorCards},
  '@/components/reto-catalogo/RetoCatalogoCompartido':{ImagenProductoReto:({producto,admin})=>{assert.equal(admin,false);return React.createElement('div',null,producto.id)}},
  '@/lib/reto-catalogo':{RETO_NOMBRES_CATEGORIA:{carteras:'Carteras'}}
 })
 return {...page,fixtureAlias:alias}
}
async function markup(mod){return render(await mod.default({params:Promise.resolve({alias:mod.fixtureAlias??'mi-tienda'})}))}
test('public denial still terminates before reading affiliate links',async()=>{const calls=[],m=publicPage({result:null,calls});await assert.rejects(()=>markup(m),/notFound/);assert.deepEqual(calls,['showcase'])})
test('single public grid preserves every actual product and never inserts general purchase CTA',async()=>{
 const html=await markup(publicPage());assert.match(html,/Navidad · Edición diciembre/);assert.match(html,/Encontrá tu regalo/);assert.match(html,/Regalos que hacen la diferencia/);assert.doesNotMatch(html,/Selección de mi-tienda|>mi-tienda</);assert.equal((html.match(/mi-tienda/g)||[]).length,1);assert.match(html,/Bienvenida a nuestra/);assert.match(html,/href="\/api\/catalogo\/volver-panel\?desde=%2Fcatalogo%2Fmi-tienda"/);assert.doesNotMatch(html,/reto-diciembre-portada-/);assert.match(html,/href="#productos-personales"/);assert.match(html,/3 productos/);assert.match(html,/Ficha manual/);assert.match(html,/Cartera de muestra/);assert.match(html,/Producto sin enlace/);assert.match(html,/Catálogo informativo, sin compra en línea/);assert.equal((html.match(/class="sd-catalog-grid"/g)||[]).length,1);assert.doesNotMatch(html,/href="https:\/\/whop|compras atribuidas/)
})
test('personal public catalogue exposes all six category filters and a real accessible search',async()=>{
 const html=await markup(publicPage());assert.match(html,/aria-label="Buscar productos"/);assert.match(html,/type="search"/);assert.match(html,/aria-label="Categorías"/)
 assert.match(html,/<label>Ordenar<select>/);assert.match(html,/Recomendados|Mayor precio/)
 for(const label of ['Todos','Maquillaje','Carteras','Perfumes','Ropa interior','Otros productos'])assert.match(html,new RegExp('>'+label+'</button>'))
 assert.match(html,/aria-pressed="true"[^>]*>Todos<\/button>/)
})
test('personal filters preserve native purchase links only on selected cards and expose no general fallback links',async()=>{
 const url='https://whop.com/mujerblack/cartera-muestra?a=fixture'
 const other=await markup(publicPage({links:{[p1.id]:url},category:'otras'}))
 assert.match(other,/aria-pressed="true"[^>]*>Otros productos<\/button>/);assert.match(other,/1 producto en tu selección/);assert.match(other,/Producto sin enlace/)
 assert.doesNotMatch(other,/Cartera de muestra|Ficha manual|href="https:\/\/whop/)
 const bag=await markup(publicPage({links:{[p1.id]:url},search:'Cartera de muestra'}));assert.match(bag,/1 producto en tu selección/);assert.match(bag,/href="https:\/\/whop\.com\/mujerblack\/cartera-muestra\?a=fixture"/)
 assert.doesNotMatch(bag,/Producto sin enlace|Ficha manual/)
})
test('personal filtering retains verified per-product checkout authorization and honest empty selection',async()=>{
 const selected=await markup(publicPage({checkoutIds:[p1.id],search:'Cartera de muestra'}));assert.match(selected,/data-checkout-id="prod_fixtureA"/);assert.doesNotMatch(selected,/prod_fixtureB|Producto sin enlace/)
 const denied=await markup(publicPage({checkoutIds:[p1.id],category:'otras'}));assert.match(denied,/Producto sin enlace/);assert.doesNotMatch(denied,/data-checkout-id|Comprar/)
 const empty=await markup(publicPage({search:'inexistente'}));assert.match(empty,/0 productos en tu selección/);assert.match(empty,/Sin coincidencias/);assert.match(empty,/>Ver todos los productos<\/button>/);assert.doesNotMatch(empty,/Ficha manual|Cartera de muestra/)
})
test('personal slots follow ordered variant IDs and preserve each separate authorization',async()=>{
 const mk=(id,talle)=>({id,nombre:"VICTORIA'S SECRET COTTON THONG PRINT – TALLE "+talle,precioARS:'34680',categoria:'ropa-interior',foto:'pendiente'})
 const xl=mk('prod_XA1pZKP4At70K','XL'),m=mk('prod_pgLdtS43h2a1v','M'),l=mk('prod_cWUnqouK4dkka','L')
 const result={catalogo:{alias:'mi-tienda',productos:[]},espejo:mirror([xl,p1,l,p2,m])}
 const html=await markup(publicPage({result,checkoutIds:[m.id,xl.id],category:'ropa-interior'}))
 const titles=[...html.matchAll(/<h2>VICTORIA&#x27;S SECRET COTTON THONG PRINT – TALLE (XS|S|M|L|XL)<\/h2>/g)].map(x=>x[1])
 assert.deepEqual(titles,['M','L','XL']);assert.match(html,new RegExp('data-checkout-id="'+m.id+'"'));assert.match(html,new RegExp('data-checkout-id="'+xl.id+'"'));assert.doesNotMatch(html,new RegExp('data-checkout-id="'+l.id+'"'))
 assert.doesNotMatch(html,/Cartera de muestra|Producto sin enlace/)
})
test('ordering two different personal catalogues preserves the exact affiliate native href, verified checkout owner and product slots',async()=>{
 const bag={...p1,nombre:'CARTERA MICHAEL KORS',precioARS:'155000',foto:'disponible'},perfume={...p2,nombre:'PERFUME LATTAFA',categoria:'perfumes',precioARS:'98000',foto:'disponible'}
 const idPair=[bag.id,perfume.id],source=mirror([perfume,bag]),nativeUsed=new Set()
 const orderOf=html=>[...html.matchAll(/<h2>(CARTERA MICHAEL KORS|PERFUME LATTAFA)<\/h2>/g)].map(x=>x[1])
 for(const [alias,code]of [['tienda-primera','afiliada-uno'],['tienda-segunda','afiliada-dos']]){
  const result={catalogo:{alias,productos:[]},espejo:source}
  const links={[bag.id]:'https://whop.com/mujerblack/cartera-michael-kors?a='+code,[perfume.id]:'https://whop.com/mujerblack/perfume-lattafa?a='+code}
  const before=await markup(publicPage({result,alias,links})),after=await markup(publicPage({result,alias,links,sort:'menor-precio'}))
  assert.deepEqual(orderOf(before),[bag.nombre,perfume.nombre]);assert.deepEqual(orderOf(after),[perfume.nombre,bag.nombre])
  const hrefs=html=>[...html.matchAll(/href="(https:\/\/whop\.com\/mujerblack\/[^"]+)"/g)].map(x=>x[1]).sort()
  assert.deepEqual(hrefs(before),Object.values(links).sort());assert.deepEqual(hrefs(after),hrefs(before));hrefs(after).forEach(x=>nativeUsed.add(x))
  for(const sort of ['recomendados','mayor-precio','menor-precio','az']){
   const html=await markup(publicPage({result,alias,checkoutIds:idPair,sort}))
   assert.equal((html.match(/data-checkout-id=/g)||[]).length,2)
   for(const id of idPair)assert.match(html,new RegExp('data-checkout-id="'+id+'" data-checkout-alias="'+alias+'"'))
   assert.doesNotMatch(html,/href="https:\/\/whop/)
  }
 }
 assert.equal(nativeUsed.size,4)
})
test('reviewed personal href is preserved exactly; missing and rejected links have no purchase action',async()=>{
 const url='https://whop.com/mujerblack/cartera-muestra?a=fixture',links={[p1.id]:url,[p2.id]:'https://example.invalid/invalid'};const html=await markup(publicPage({links}));assert.match(html,new RegExp('href="'+url.replace('?','\\?')+'"'));assert.match(html,/rel="noopener noreferrer sponsored"/);assert.match(html,/aria-label="Comprar Cartera de muestra"/);assert.doesNotMatch(html,/example\.invalid|Comprar Producto sin enlace/);assert.match(html,/Sin enlace de compra/);assert.match(html,/ENVÍO NO INCLUIDO/);const footer=html.match(/<footer[\s\S]*?<\/footer>/)?.[0];assert.match(footer,/El precio final y la disponibilidad se confirman al finalizar la compra\. Confirmá el costo de envío antes de comprar\./);assert.match(footer,/enlaces de afiliación aportados por la titular; atribución no verificada\./);assert.doesNotMatch(footer,/Whop|comisión/)
})
test('verified personal catalogue footer confirms final price, availability and possible shipping with one neutral affiliation disclosure',async()=>{
 const html=await markup(publicPage({checkoutIds:[p1.id]})),footer=html.match(/<footer[\s\S]*?<\/footer>/)?.[0]
 assert.match(footer,/El precio final y la disponibilidad se confirman al finalizar la compra\. Confirmá el costo de envío antes de comprar\. Este catálogo utiliza enlaces de afiliación\./)
 assert.equal((footer.match(/enlaces de afiliación/g)||[]).length,1)
 assert.doesNotMatch(footer,/Whop|comisión|atribución no verificada/)
})
test('incomplete public reads do not manufacture total counts or stock; empty state remains honest',async()=>{
 const error=await markup(publicPage({result:{catalogo:{alias:'mi-tienda',productos:[manual]},espejo:{estado:'error',productos:[],consultadoEn:null}}}));assert.match(error,/No pudimos consultar el catálogo común/);assert.match(error,/Ficha manual/);assert.doesNotMatch(error,/>1 producto<|Flor todavía no publicó productos/)
 const empty=await markup(publicPage({result:{catalogo:{alias:'mi-tienda',productos:[]},espejo:mirror([])}}));assert.match(empty,/Flor todavía no publicó productos/);assert.doesNotMatch(empty,/href="#productos-personales"|>0 productos</)
})
const aliasRules={aliasCatalogoPersonal:x=>typeof x==='string'&&x.length>=3,esAliasPersonal:x=>Boolean(x)}
const Private=load('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})},'next/link':{default:Link},'@/lib/catalogo-personal':aliasRules}).default
const preview=props=>render(React.createElement(Private,props))
test('private view preserves top navigation, committed alias states, eligibility and affiliate CTA',()=>{
 const granted=preview({inicial:{estado:'lista',alias:null,elegible:true},enlacesHabilitados:true});assert.match(granted,/Volver a mi inicio/);assert.ok(granted.indexOf('<nav')<granted.indexOf('<h1'));assert.match(granted,/Alias por reservar/);assert.match(granted,/Afiliarme a Flor en Whop/);assert.match(granted,/Reservar el alias por sí solo no autoriza su publicación/);assert.doesNotMatch(granted,/href="\/catalogo"|Ver catálogo común/)
 const farmasi=preview({inicial:{estado:'lista',alias:null,elegible:false}});assert.match(farmasi,/Acceso no habilitado/);assert.doesNotMatch(farmasi,/whop\.com\/mujerblack|Ver catálogo común|<input/)
 const previously=preview({inicial:{estado:'lista',alias:{alias:'mi-tienda',consentimiento:true,revision:1},elegible:false}});assert.match(previously,/Retirar autorización anterior/);assert.doesNotMatch(previously,/whop\.com\/mujerblack/)
 const saved=preview({inicial:{estado:'lista',alias:{alias:'mi-tienda',consentimiento:false,revision:1},elegible:true}});assert.match(saved,/Alias reservado/);assert.ok(!saved.includes('>Alias reservado</button>'));assert.match(saved,/disabled=""[^>]*value="mi-tienda"/)
 const fail=preview({inicial:{estado:'error'}});assert.match(fail,/role="alert"/);assert.doesNotMatch(fail,/whop\.com\/mujerblack|<input/)
})
const Muestra=load('src/app/afiliadas/catalogo-personal/MuestraPersonal.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})}}).default
test('public showcase link remains gated by saved opt-in, eligibility and feature state',()=>{
 for(const [publica,elegible,habilitada,allowed] of [[false,true,true,false],[true,true,false,false],[true,false,true,false],[true,true,true,true]]){
 const html=render(React.createElement(Muestra,{inicial:{alias:'mi-tienda',publica,revision:1},elegible,habilitada,enlacesHabilitados:true}));assert.equal(html.includes('href="https://app.sociasdigitales.com/catalogo/mi-tienda"'),allowed);assert.match(html,/Guardar autorización de muestra/);assert.match(html,/sin atribución comercial/);if(allowed)assert.match(html,/rel="noopener noreferrer" target="_blank"/)
 }
})
