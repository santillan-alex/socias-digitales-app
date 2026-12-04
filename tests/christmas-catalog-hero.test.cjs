/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const root = path.resolve(__dirname, '..')
const source = fs.readFileSync(path.join(root, 'src/app/catalogo/RetoCatalogoPublico.tsx'), 'utf8')
const css = fs.readFileSync(path.join(root, 'src/app/catalogo/catalogo-general.css'), 'utf8')
const categoryNames = { todas: 'Todos', maquillaje: 'Maquillaje', carteras: 'Carteras', perfumes: 'Perfumes', 'ropa-interior': 'Ropa interior', otras: 'Otros productos' }
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const filter = (products, query, category) => products.filter(product =>
  (category === 'todas' || product.categoria === category) && normalize(product.nombre).includes(normalize(query)))
const emptyMirror = { estado: 'lista', productos: [], consultadoEn: null }
const failedMirror = { estado: 'error', productos: [], consultadoEn: null }
const coverSource = fs.readFileSync(path.join(root, 'src/components/RetoDiciembreCover.tsx'), 'utf8')
const coverModule = { exports: {} }
const coverDependencies = {
  'next/image': { default: props => React.createElement('img', props) },
  './RetoDiciembreCover.module.css': { default: { cover: 'campaign-cover', image: 'campaign-image' } },
}
new Function('require', 'module', 'exports', ts.transpileModule(coverSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText)(name => Object.hasOwn(coverDependencies, name) ? coverDependencies[name] : require(name), coverModule, coverModule.exports)
const Cover = coverModule.exports.default
const heroSource = fs.readFileSync(path.join(root, 'src/components/reto-catalogo/CatalogoNavidadHero.tsx'), 'utf8')
const heroModule = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(heroSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText)(name => name === 'next/image' ? { default: ({ priority: _priority, ...props }) => React.createElement('img', props) } : require(name), heroModule, heroModule.exports)
const Hero = heroModule.exports.default
const filtersModule = { exports: {} }
const filtersSource = fs.readFileSync(path.join(root, 'src/components/reto-catalogo/CatalogoFiltrosPublicos.tsx'), 'utf8')
new Function('require', 'module', 'exports', ts.transpileModule(filtersSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText)(name => name === '@/lib/reto-catalogo' ? { filtrarCatalogoReto: filter } : name === '@/lib/whop-public-catalog' ? {
  filtrarEspejoWhop: filter, WHOP_MIRROR_CATEGORY_LABELS: categoryNames,
} : require(name), filtersModule, filtersModule.exports)

const manual = { id: 'manual', nombre: 'Cartera artesanal', categoria: 'carteras' }
const mirror = { id: 'mirror', nombre: 'Maquillaje de muestra', categoria: 'maquillaje', productoUrl: 'https://whop.com/mujerblack/maquillaje-de-muestra' }

function render(inicial, espejoInicial = emptyMirror, { search, category, sort, loading = false, checkoutIds=espejoInicial.productos.map(p=>p.id) } = {}) {
  // SSR initial-state injection exercises the existing empty/search/loading branches,
  // while the real hook handles keep the component's hook order intact.
  const initialStates = new Map([[2, search], [3, category], [5, loading], [8, sort]])
  let stateIndex = 0
  const ReactWithState = {
    ...React,
    useState(initial) {
      const override = initialStates.get(stateIndex++)
      return React.useState(override === undefined ? initial : override)
    },
  }
  const modules = {
    react: ReactWithState,
    './catalogo-general.css': {},
    '@/components/reto-catalogo/CatalogoNavidadHero': { default: Hero },
    '@/components/reto-catalogo/CatalogoFiltrosPublicos': filtersModule.exports,
    'next/image': { default: ({ priority: _priority, ...props }) => React.createElement('img', props) },
    '@/components/reto-catalogo/WhopMirrorCards': {
      default: ({ productos, comprasGenerales, checkoutProductIds=[] }) => productos.map(product => React.createElement('article', { key: product.id, 'data-public-product': product.id },
        product.nombre,
        comprasGenerales && checkoutProductIds.includes(product.id) && React.createElement('button', { 'data-checkout-id':product.id }, 'Comprar en Whop'))),
    },
    '@/lib/whop-public-catalog': { EMPTY_MIRROR: emptyMirror, esMirrorPublico: () => true, filtrarEspejoWhop: filter },
    '@/components/reto-catalogo/RetoCatalogoCompartido': {
      botonReto: 'fixture-btn',
      TarjetaProductoReto: ({ producto }) => React.createElement('article', { 'data-public-product': producto.id }, producto.nombre),
    },
    '@/lib/reto-catalogo': { filtrarCatalogoReto: filter, esCatalogoPublicoReto: () => true, reconciliarDetalleReto: () => ({}) },
  }
  const module = { exports: {} }
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('require', 'module', 'exports', js)(name => Object.hasOwn(modules, name) ? modules[name] : require(name), module, module.exports)
  return renderToStaticMarkup(React.createElement(module.exports.default, { inicial, espejoInicial, checkoutIdsInicial:checkoutIds, urlCompartir: 'https://example.invalid' }))
}

test('Christmas gift guide uses the new festive welcome and one editorial scene, with a working collection anchor', () => {
  const html = render({ estado: 'lista', productos: [manual] }, { estado: 'lista', productos: [mirror], consultadoEn: null })
  assert.match(html, /Navidad · Edición diciembre/)
  assert.match(html, /Bienvenida a nuestra <em>Navidad\.<\/em>/)
  assert.match(html, /src="\/art\/catalogo-navidad-escena-editorial-v2\.webp"/)
  assert.ok(fs.existsSync(path.join(root, 'public/art/catalogo-navidad-escena-editorial-v2.webp')))
  assert.doesNotMatch(html, /Ambientación editorial|sd-catalog-welcome-caption|<figcaption/)
  const spreadRule = css.match(/\.sd-catalog-welcome\s*\{([^}]+)\}/)[1]
  assert.match(spreadRule, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/)
  assert.doesNotMatch(spreadRule, /border|padding-top/)
  assert.doesNotMatch(css.match(/\.sd-catalog-welcome-signature\s*\{([^}]+)\}/)[1], /border/)
  assert.doesNotMatch(html, /sd-catalog-welcome-photos|sd-catalog-welcome-photo-main/)
  assert.doesNotMatch(html, /reto-diciembre-portada-|Team Socias × The Revolution Argentina/)
  assert.match(html, /href="\/api\/catalogo\/volver-panel"/)
  assert.equal((html.match(/<em>/g) || []).length, 1)
  assert.match(html, /href="#productos-reto"/)
  assert.match(html, /id="productos-reto"/)
  assert.match(html, /Cartera artesanal/)
  assert.match(html, /Maquillaje de muestra/)
  assert.match(html, />Comprar en Whop<\/button>/); assert.doesNotMatch(html, /href="https:\/\/whop/); assert.match(html,/Cada compra es individual, de un producto por vez/)
  assert.match(html, /2 productos para descubrir/)
  assert.doesNotMatch(html, /envío garantizado|stock asegurado|entrega antes/i)
})

test('general cards fail closed without exact server checkout IDs and never show native links',()=>{
 const initial={estado:'lista',productos:[manual]},espejo={estado:'lista',productos:[mirror],consultadoEn:null}
 for(const checkoutIds of [[],['prod_missing'],[mirror.id,mirror.id],null,'all']){
  const html=render(initial,espejo,{checkoutIds});assert.match(html,/Maquillaje de muestra/);assert.doesNotMatch(html,/>Comprar en Whop<\/button>|href="https:\/\/whop/)
 }
 const ok=render(initial,espejo,{checkoutIds:[mirror.id]});assert.match(ok,/>Comprar en Whop<\/button>/);assert.match(ok,new RegExp('data-checkout-id="'+mirror.id+'"'));assert.doesNotMatch(ok,/href="https:\/\/whop/)
 const loading=render(initial,espejo,{checkoutIds:[mirror.id],loading:true});assert.doesNotMatch(loading,/>Comprar en Whop<\/button>/)
})
test('unavailable catalogue shows retry and no dead collection anchor or misleading empty state', () => {
  const html = render({ estado: 'error', mensaje: 'No pudimos cargar los productos.' }, failedMirror)
  assert.match(html, /Catálogo no disponible/)
  assert.match(html, /role="alert">No pudimos cargar los productos\./)
  assert.match(html, />Reintentar<\/button>/)
  assert.doesNotMatch(html, /href="#productos-reto"|Próximamente|0 productos/)
})

test('valid empty catalogue retains search and categories and presents the pending selection', () => {
  const html = render({ estado: 'lista', productos: [] })
  assert.match(html, /aria-label="Buscar productos"/)
  assert.match(html, /aria-label="Categorías"/)
  for (const name of Object.values(categoryNames)) assert.ok(html.includes(name))
  assert.match(html, /0 productos para descubrir/)
  assert.match(html, /Próximamente/)
  assert.doesNotMatch(html, /Catálogo no disponible|Ver todos los productos/)
})

test('partial-source failures retain the available real product stream with the appropriate warning', () => {
  const onlyMirror = render({ estado: 'error', mensaje: 'No pudimos cargar' }, { estado: 'lista', productos: [mirror], consultadoEn: null })
  assert.match(onlyMirror, /Maquillaje de muestra/)
  assert.match(onlyMirror, /1 producto para descubrir/)
  assert.match(onlyMirror, /No pudimos comprobar las fichas cargadas manualmente/)
  assert.doesNotMatch(onlyMirror, /Catálogo no disponible|Próximamente/)

  const onlyManual = render({ estado: 'lista', productos: [manual] }, failedMirror)
  assert.match(onlyManual, /Cartera artesanal/)
  assert.match(onlyManual, /1 producto para descubrir/)
  assert.match(onlyManual, /No pudimos comprobar los productos de MujerBlack/)
  assert.doesNotMatch(onlyManual, /Catálogo no disponible|Próximamente/)
})

test('search and category selection retain selected filter semantics and offer a reset on no matches', () => {
  const html = render({ estado: 'lista', productos: [manual] }, { estado: 'lista', productos: [mirror], consultadoEn: null }, { search: 'inexistente', category: 'carteras' })
  assert.match(html, /value="inexistente"/)
  assert.match(html, /aria-pressed="true"[^>]*>Carteras/)
  assert.match(html, /0 productos en tu selección/)
  assert.match(html, /Sin coincidencias/)
  assert.match(html, />Ver todos los productos<\/button>/)
  assert.doesNotMatch(html, /data-public-product=/)
})

test('the additional public category filters mirror-only products without exposing manual items', () => {
  const set = { id: 'set', nombre: 'Pulsera de muestra', categoria: 'otras', productoUrl: 'https://whop.com/mujerblack/pulsera-de-muestra' }
  const html = render({ estado: 'lista', productos: [manual] }, { estado: 'lista', productos: [mirror, set], consultadoEn: null }, { category: 'otras' })
  assert.match(html, /aria-pressed="true"[^>]*>Otros productos<\/button>/)
  assert.match(html, /Pulsera de muestra/)
  assert.match(html, /1 producto en tu selección/)
  assert.doesNotMatch(html, /Cartera artesanal|Maquillaje de muestra/)
})

test('verified same-model variants become adjacent in size order without changing products or first-group position', () => {
  const model = "VICTORIA'S SECRET VS PANTY COTTON THONG BLACK AND ROSE"
  const variant = (id, nombre) => ({ id, nombre, categoria: 'ropa-interior', precioARS: '34680.00', productoUrl: 'https://whop.com/mujerblack/' + id })
  const l = variant('prod_XHjxI42xCivEb', model + ' – TALLE L')
  const m = variant('prod_rhTVj6lsEJ2xr', model + ' – TALLE M')
  const xl = variant('prod_g33Q6pmTyDh9j', "VICTORIA'S SECRET PANTY COTTON THONG BLACK AND ROSE – TALLE XL")
  const otherModel = variant('prod_other', model + ' LIGHT – TALLE M')
  const input = Object.freeze([l, mirror, otherModel, xl, manual, m])
  const actual = filtersModule.exports.ordenarVariantesCatalogo(input)
  assert.deepEqual(actual, [m, l, xl, mirror, otherModel, manual])
  for(const item of actual) assert.ok(input.includes(item))
  const html = render({ estado: 'lista', productos: [] }, { estado: 'lista', productos: [...input], consultadoEn: null })
  assert.deepEqual([...html.matchAll(/data-public-product="([^"]+)"/g)].map(x=>x[1]), [manual,mirror,m,l,xl,otherModel].map(x=>x.id))
  const searched = filtersModule.exports.filtrarCatalogoPublico([], input, 'TALLE L', 'ropa-interior')
  assert.deepEqual(searched.espejo, [l])
})

test('unreviewed variants group only exact base and recognized different sizes, not name similarity or malformed suffixes', () => {
  const p = (id, nombre, categoria = 'ropa-interior') => ({ id, nombre, categoria, precioARS: '1' })
  const xl = p('xl','Model A – TALLE XL'), s = p('s','Model A – TALLE S'), xs = p('xs','Model A – TALLE XS')
  const l = p('l','Model A – TALLE L'), m = p('m','Model A – TALLE M')
  const close = p('close','Model A Pink – TALLE M'), cross = p('cross','Model A – TALLE M','otras')
  const malformed = p('malformed','Model A - TALLE M'), same1 = p('same1','Model B – TALLE L'), same2 = p('same2','Model B – TALLE L')
  const input = [xl,close,same1,xs,cross,malformed,same2,m,l,s]
  assert.deepEqual(filtersModule.exports.ordenarVariantesCatalogo(input),[xs,s,m,l,xl,close,same1,cross,malformed,same2])
})

test('recommended presentation prioritizes real bag titles, then backpacks, wallets, perfume, jewelry, beauty, lingerie and other across both sources',()=>{
  const m=(id,nombre,categoria,precioARS='100000',foto='disponible')=>Object.freeze({id,nombre,categoria,precioARS,foto,productoUrl:'https://whop.com/mujerblack/'+id})
  const p=[
   m('panty',"VICTORIA'S SECRET VS PANTY COTTON MONOGRAM WHITE – TALLE XL",'ropa-interior','34680'),
   m('cream','CREMA VIRGO','otras','41000'),
   m('wallet','BILLETERA GUESS NIGHTFALL HOMBRE','carteras','111000'),
   m('jewel','SET PULSERA CON CHARM DE CARTERA GUESS + ARITOS','otras','64035.6'),
   m('missing','CARTERA MICHAEL KORS SIN FOTO','carteras','149500','pendiente'),
   m('other','Producto no identificado','otras'),
   m('bag','CROSSBODY TOMMY HILFIGER WENDY MINI','carteras','145207.20'),
   m('backpack','BACKPACK DISNEY MICKEY EARS BLACK','carteras','210000'),
   m('guess','CARTERA GUESS NOELLE','carteras','225000'),
   m('makeup','10 PC DISCOVERY LIP','maquillaje','63000'),
   m('perfume','THE KINGDOM WOMAN LATTAFA','perfumes','98000'),
   m('michael','CARTERA MICHAEL KORS JET SET ITEM MARRÓN','carteras','315000'),
  ]
  const manualInfo=Object.freeze({id:'manual-wallet',nombre:'Monedero artesanal',categoria:'carteras',foto:true})
  const manualNoPrice=Object.freeze({id:'manual-bag',nombre:'Cartera de cuero',categoria:'carteras',foto:true})
  const result=filtersModule.exports.filtrarCatalogoPublico(Object.freeze([manualInfo,manualNoPrice]),Object.freeze(p),'','todas')
  assert.deepEqual(result.ordenados.map(f=>f.producto.id),['michael','guess','bag','manual-bag','missing','backpack','manual-wallet','wallet','perfume','jewel','cream','makeup','panty','other'])
  assert.equal(new Set(result.ordenados.map(f=>f.producto)).size,p.length+2)
  for(const item of result.ordenados)assert.ok([...p,manualInfo,manualNoPrice].includes(item.producto))
  const html=render({estado:'lista',productos:[manualInfo,manualNoPrice]},{estado:'lista',productos:p,consultadoEn:null})
  assert.deepEqual([...html.matchAll(/data-public-product="([^"]+)"/g)].map(x=>x[1]),result.ordenados.map(x=>x.producto.id))
  assert.ok(html.indexOf('>Todos</button>')<html.indexOf('>Carteras</button>'));assert.ok(html.indexOf('>Carteras</button>')<html.indexOf('>Maquillaje</button>'))
  assert.match(html,/<select>[\s\S]*?Recomendados[\s\S]*?Mayor precio[\s\S]*?Menor precio[\s\S]*?A–Z<\/option><\/select>/)
  const filtered=filtersModule.exports.filtrarCatalogoPublico([manualInfo,manualNoPrice],p,'cartera','carteras')
  assert.deepEqual(filtered.ordenados.map(x=>x.producto.id),['michael','guess','manual-bag','missing'])
})
test('explicit price modes are globally monotonic and never invent prices for manual products; alphabetical groups use actual model names',()=>{
  const m=(id,nombre,precioARS)=>Object.freeze({id,nombre,categoria:'ropa-interior',precioARS,foto:'disponible',productoUrl:'https://whop.com/mujerblack/'+id})
  const xl=m('xl','Modelo B – TALLE XL','12.5'),l=m('l','Modelo B – TALLE L','12.50'),xs=m('xs','Modelo B – TALLE XS','20'),a=m('a','Ágata','25'),z=m('z','Zeta','2')
  const info=Object.freeze({id:'info',nombre:'Amapola',categoria:'carteras',foto:true})
  const input=Object.freeze([xl,a,l,z,xs]),sort=orden=>filtersModule.exports.filtrarCatalogoPublico([info],input,'','todas',orden).ordenados.map(f=>f.producto)
  assert.deepEqual(sort('mayor-precio'),[a,xs,l,xl,z,info]);assert.deepEqual(sort('menor-precio'),[z,l,xl,xs,a,info]);assert.deepEqual(sort('az'),[a,info,xs,l,xl,z])
  const html=render({estado:'lista',productos:[info]},{estado:'lista',productos:[...input],consultadoEn:null},{sort:'mayor-precio'})
  assert.deepEqual([...html.matchAll(/data-public-product="([^"]+)"/g)].map(x=>x[1]),sort('mayor-precio').map(x=>x.id))
  assert.match(html,/option value="mayor-precio" selected="">Mayor precio/)
})
test('loading keeps the existing stream visible and prevents another catalogue update', () => {
  const html = render({ estado: 'lista', productos: [manual] }, emptyMirror, { loading: true })
  assert.match(html, /Cartera artesanal/)
  assert.match(html, /disabled=""[^>]*>Actualizando…<\/button>/)
  assert.match(html, /1 producto para descubrir/)
})

test('storefront CSS keeps focus, phone inputs and reduced-motion support scoped to the catalogue', () => {
  assert.match(source, /data-catalogo-general="true"/)
  assert.match(css, /\[data-catalogo-general\].*:focus-visible/)
  assert.match(css, /\[data-catalogo-general\][^{]*input\s*\{[^}]*font-size: 16px/)
  assert.match(css, /min-height: 44px/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /transition: none !important/)
  assert.match(css, /hover: hover\) and \(pointer: fine/)
  assert.doesNotMatch(css, /transition-delay|overflow-x:\s*(?:hidden|clip)/)
})

test('campaign cover keeps the complete supplied artwork visible at both aspect ratios', () => {
  const html = renderToStaticMarkup(React.createElement(Cover, { priority: true }))
  assert.match(html, /loading="eager"/)
  assert.match(html, /fetchPriority="high"/)
  const lazy = renderToStaticMarkup(React.createElement(Cover))
  assert.match(lazy, /loading="lazy"/)
  const coverCss = fs.readFileSync(path.join(root, 'src/components/RetoDiciembreCover.module.css'), 'utf8')
  assert.match(coverCss, /object-fit: contain/)
  assert.match(coverCss, /aspect-ratio: 1/)
  assert.match(coverCss, /max-width: 639px/)
  assert.ok(fs.existsSync(path.join(root, 'public/art/reto-diciembre-portada-desktop.webp')))
  assert.ok(fs.existsSync(path.join(root, 'public/art/reto-diciembre-portada-mobile.webp')))
})

test('campaign artwork is removed from both public catalogues without modifying external Reto entry points', () => {
  for (const file of ['src/app/catalogo/RetoCatalogoPublico.tsx', 'src/app/catalogo/[alias]/page.tsx']) {
    const view = fs.readFileSync(path.join(root, file), 'utf8')
    assert.match(view, /<CatalogoNavidadHero(?:\s|\/)/, file)
    assert.doesNotMatch(view, /RetoDiciembreCover|reto-diciembre-portada-/)
  }
  for (const file of ['src/app/login/LoginForm.tsx', 'src/app/inicio/RetoDashboardCard.tsx']) {
    assert.match(fs.readFileSync(path.join(root, file), 'utf8'), /<RetoDiciembreCover(?:\s|\/)/, file)
  }
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/app/catalogo-flor/page.tsx'), 'utf8'), /reto-diciembre-portada-/)
})


test('student Reto portal restores its pre-campaign approved and pending headers', () => {
  const classroom = fs.readFileSync(path.join(root, 'src/app/reto-diciembre/LegacyRetoClassroom.tsx'), 'utf8')
  const pending = fs.readFileSync(path.join(root, 'src/app/reto-diciembre/RetoPendingDashboard.tsx'), 'utf8')
  assert.match(classroom, /Tu próximo <span[^>]*>gran paso\.<\/span>/)
  assert.match(classroom, /reto-diciembre-editorial\.webp/)
  assert.match(pending, /Socias Reto Diciembre/)
  assert.doesNotMatch(classroom + pending, /RetoDiciembreCover|reto-diciembre-portada-/)
})


test('both catalogue spreads use a consistent holiday masthead, visible burgundy palette and uppercase titles without overlay cards', () => {
  const personal = fs.readFileSync(path.join(root, 'src/app/catalogo/[alias]/page.tsx'), 'utf8')
  for (const view of [source, personal]) {
    assert.match(view, /className="sd-holiday-ribbon"/)
    assert.match(view, /Edición especial de Navidad/)
    assert.match(view, /<CatalogoNavidadHero(?:\s|\/)/)
    assert.match(view, /La colección de diciembre\./)
    assert.match(view, /ENVÍO NO INCLUIDO/); assert.match(view, /Whop puede mostrar “Envío gratis”, pero el costo de envío debe confirmarse antes de comprar\./); assert.doesNotMatch(view, /envío gratuito|envío sin cargo/i)
  }
  assert.match(css, /--catalog-wine:\s*#731e31/)
  assert.match(css, /\.sd-catalog-grid article :is\(h2, h3\)\s*\{[^}]*text-transform:\s*uppercase/)
  assert.match(css, /\.sd-catalog-grid article > div:first-child\s*\{[^}]*border-radius:\s*7px/)
  assert.doesNotMatch(css, /:hover[^{}]*img\s*\{[^}]*transform/)
  assert.match(css, /\.sd-catalog-grid article > div:first-child img\s*\{[^}]*object-fit:\s*contain/)
})


test('girly festive illustrations remain behind the catalogue and Santa uses a separate full-bleed lane with a gentle float', () => {
  for (const [file, viewBox] of [
    ['catalogo-navidad-margen.svg', '0 0 220 650'],
    ['catalogo-navidad-guirnalda.svg', '0 0 1200 100'],
    ['catalogo-navidad-trineo.svg', '-2 -4 192 82'],
  ]) {
    const svg = fs.readFileSync(path.join(root, 'public/art', file), 'utf8')
    assert.ok(svg.includes('viewBox="' + viewBox + '"'))
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|<text[ >]|onload=/i)
    assert.ok(css.includes(file), file)
  }
  assert.match(css, /\[data-catalogo-general\]::before,\s*\[data-catalogo-general\]::after\s*\{[^}]*background-repeat: repeat-y[^}]*pointer-events: none[^}]*z-index: -1[^}]*mask-image:/s)
  const hero = renderToStaticMarkup(React.createElement(Hero, { titleId: 'hero', eyebrow: 'Diciembre', description: 'Regalos', actionLabel: 'Ver productos', collectionHref: '#productos-reto' }))
  assert.match(hero, /<\/figure><div class="sd-catalog-santa-lane" aria-hidden="true"><div class="sd-catalog-welcome-santa"/)
  assert.doesNotMatch(hero.match(/<figure[\s\S]*?<\/figure>/)[0], /santa|trineo/)
  assert.match(css, /\.sd-catalog-santa-lane\s*\{[^}]*grid-column:\s*1 \/ -1[^}]*overflow:\s*hidden[^}]*pointer-events:\s*none/)
  const crossing = css.slice(css.indexOf('@keyframes sd-catalog-santa-pass')).split('@keyframes sd-catalog-santa-float')[0]
  assert.match(crossing, /0%\s*\{\s*left: calc\(0px - var\(--santa-width\)\)/)
  assert.match(crossing, /100%\s*\{\s*left: 100%/)
  assert.doesNotMatch(crossing, /translateY|top:|bottom:/)
  assert.match(css, /animation: sd-catalog-santa-pass 10s linear infinite, sd-catalog-santa-float 2\.2s ease-in-out infinite/)
  assert.match(css, /\.sd-catalog-santa-lane\s*\{[^}]*width: 100cqw[^}]*margin-inline: calc\(\(100% - 100cqw\) \/ 2\)[^}]*margin-top:/)
  assert.match(css, /@keyframes sd-catalog-santa-float\s*\{[\s\S]*?50% \{ transform: translateY\(-8px\); \}/)
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.sd-catalog-welcome-santa\s*\{[^}]*left: calc\(100% - var\(--santa-width\) - 12px\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.doesNotMatch(css, /\.sd-catalog-grid[^{}]*img::(?:before|after)/)
})


test('the above-fold editorial image is one eager 4:3 scene without compositing masks or cropping the product group', () => {
  const heroImages = [...heroSource.matchAll(/<Image[^>]+\/>/g)].map(x => x[0])
  assert.equal(heroImages.length, 1)
  assert.match(heroImages[0], /catalogo-navidad-escena-editorial-v2\.webp/)
  assert.match(heroImages[0], /width=\{1400\} height=\{1050\}/)
  assert.match(heroImages[0], /priority/)
  const photoRule = css.slice(css.indexOf('.sd-catalog-welcome-scene-image img')).split('}')[0]
  assert.match(css, /\.sd-catalog-welcome-scene-image\s*\{[^}]*aspect-ratio:\s*4 \/ 3/)
  assert.match(photoRule, /object-fit: contain/)
  assert.doesNotMatch(photoRule, /mask-image|mask-composite|clip-path/)
  assert.match(css, /@media \(max-width: 1199px\)\s*\{\s*\[data-catalogo-general\] \.sd-catalog-welcome\s*\{[^}]*flex-direction: column/)
})

test('purchase links and checkout buttons are solid, full-width, accessible and shared on both catalogues', () => {
  assert.match(css, /\.sd-catalog-grid :is\(article, \.sd-catalog-item\) > a,\s*\[data-catalogo-general\] \.sd-catalog-grid article > :is\(div\[aria-busy\], div\.mt-auto\) > button:first-child\s*\{[^}]*width:\s*100%[^}]*border-radius:\s*9px[^}]*background:\s*var\(--catalog-wine\)[^}]*color:\s*#fff9f2/s)
  assert.match(css, /button:first-child:disabled\s*\{[^}]*cursor:\s*not-allowed[^}]*transform:\s*none/)
  assert.match(css, /prefers-reduced-motion: no-preference\) and \(hover: hover\) and \(pointer: fine\)[\s\S]*transform:\s*translateY\(-1px\)/)
  assert.match(css, /button\[aria-pressed="true"\]\s*\{[^}]*background:\s*var\(--catalog-wine\) !important[^}]*color:\s*#fff9f2 !important/)
  assert.match(css, /\[aria-label="Buscar productos"\] button\s*\{[^}]*border-radius:\s*999px[^}]*background:\s*#f6e0e4 !important/)
  assert.match(css, /\.sd-catalog-refresh\s*\{[^}]*border-radius:\s*9px[^}]*background:\s*#f3e6d8/)
  assert.match(css, /\.sd-catalog-header-link\s*\{[^}]*border-radius:\s*9px[^}]*background:\s*#f3e0e4/)
  assert.match(css, /\.sd-catalog-footer a\s*\{[^}]*border-radius:\s*9px[^}]*background:\s*#f3e6d8[^}]*text-decoration:\s*none/)
  assert.match(css, /\.sd-catalog-grid :is\(article, \.sd-catalog-item\) > a::after,\s*\[data-catalogo-general\] \.sd-catalog-grid article > div\[aria-busy\] > button:first-child::after\s*\{[^}]*content: ''[^}]*width: 18px; height: 18px[^}]*stroke-width='1\.8'[^}]*stroke-linecap='round'/s)
  assert.match(css, /button:first-child::after \{ width: 16px; height: 16px; \}/)
})

test('both public catalogues use a larger wine chevron while preserving the native select and accessible touch target',()=>{
 const rule=css.match(/\[data-catalogo-general\] \.sd-catalog-search-controls select\s*\{([^}]+)\}/)?.[1]
 assert.ok(rule)
 assert.match(rule,/appearance:\s*none/)
 assert.match(rule,/padding:\s*9px 31px 9px 10px/)
 assert.match(rule,/min-height:\s*46px/)
 assert.match(rule,/stroke='%23731e31'/)
 assert.match(rule,/background-size:\s*16px 16px/)
 assert.match(css,/\.sd-catalog-search-controls select:focus-visible/)
 assert.match(css,/\(forced-colors: active\)[\s\S]*?appearance:\s*auto; background-image:\s*none/)
 assert.match(css,/grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 236px\)/)
 assert.match(css,/@media\(max-width: 639px\)[\s\S]*?minmax\(0, 174px\)/)
 assert.match(css,/@media\(max-width: 359px\)[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\);/)
 const personal=fs.readFileSync(path.join(root,'src/app/catalogo/[alias]/page.tsx'),'utf8')
 assert.match(personal,/catalogo-general\.css/)
 assert.match(personal,/data-catalogo-general="true"/)
 const html=render({estado:'lista',productos:[manual]},emptyMirror)
 assert.match(html,/<select>[\s\S]*?Recomendados[\s\S]*?Mayor precio[\s\S]*?Menor precio[\s\S]*?A–Z<\/option><\/select>/)
})
