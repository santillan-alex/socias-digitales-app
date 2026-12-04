/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const React = require('react'), { renderToStaticMarkup } = require('react-dom/server')
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
const cardsFile = 'src/components/reto-catalogo/WhopMirrorCards.tsx'
function load(file, deps = {}, env = {}) {
 const m = { exports: {} }
 new Function('require', 'module', 'exports', 'fetch', 'window', ts.transpileModule(read(file), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
 }).outputText)(name => Object.hasOwn(deps, name) ? deps[name] : require(name), m, m.exports, env.fetch, env.window)
 return m.exports
}
const photo = load('src/lib/whop-photo.ts'), account = load('src/lib/whop-connection.ts')
const domain = load('src/lib/whop-public-catalog.ts', { './whop-photo': photo, './whop-connection': account })
const deps = { '@/lib/whop-public-catalog': domain }
const Cards = load(cardsFile, deps).default
// Exact reviewed photo from the current public mapping, including its normal size-specific optimizer alias.
const product = { id: 'prod_46d2o7Cf2Qhpc', nombre: 'Victoria Secret Cotton Thong Negra – Talle XL', precioARS: '28000.00', categoria: 'ropa-interior', foto: 'disponible', fotoUrl: '/catalogo/mujerblack/reto-2026-row-436-flor-v5.webp' }
const other = { id: 'prod_zi6eWXrDlTcU7', nombre: 'Victoria Secret Cotton Thong Blanca – Talle L', precioARS: '28000.00', categoria: 'ropa-interior', foto: 'disponible', fotoUrl: '/catalogo/mujerblack/reto-2026-row-426-flor-v4.webp' }
const html = (productos, props = {}) => renderToStaticMarkup(React.createElement(Cards, { productos, ...props }))
const article = markup => markup.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? []
const image = markup => markup.match(/<img\b[^>]*>/)?.[0]
const badge = /<span[^>]*class="sd-catalog-stock-badge"[^>]*role="status"[^>]*>AGOTADO<\/span>/
const disabledAction = /<button(?=[^>]*\bdisabled="")(?=[^>]*class="sd-catalog-stock-action")[^>]*>Sin stock por el momento<\/button>/

test('AGOTADO requires explicit true, never affects adjacent products, and overrides every supplied checkout permission', () => {
 for (const props of [{ comprasGenerales: true }, { checkoutAlias: 'maria' }, {}]) {
  const markup = html([{ ...product, agotado: true }, { ...other, agotado: false }], { ...props, checkoutProductIds: [product.id, other.id] })
  const cards = article(markup)
  assert.equal(cards.length, 2)
  assert.match(cards[0], /data-stock-status="agotado"/)
  assert.match(cards[0], badge)
  assert.match(cards[0], disabledAction)
  assert.doesNotMatch(cards[0], /aria-busy=|href=|>Comprar(?: en Whop)?<\/button>|Compra no disponible/)
  assert.doesNotMatch(cards[1], /AGOTADO|data-stock-status|Sin stock por el momento/)
  if (props.comprasGenerales) assert.match(cards[1], />Comprar en Whop<\/button>/)
  else if (props.checkoutAlias) assert.match(cards[1], />Comprar<\/button>/)
  else assert.doesNotMatch(cards[1], /<button\b/)
  assert.equal((markup.match(/>AGOTADO<\/span>/g) || []).length, 1)
 }
 for (const agotado of [false, undefined, null, 0, 'true']) {
  const m = html([{...product,agotado}], {comprasGenerales:true,checkoutProductIds:[product.id]})
  assert.doesNotMatch(m, /AGOTADO|Sin stock por el momento|data-stock-status/)
  assert.match(m, />Comprar en Whop<\/button>/)
 }
})

test('sold-out photo is exactly the same source, responsive optimizer, alt, dimensions and containment as the available card', () => {
 const available = article(html([product]))[0], sold = article(html([{...product,agotado:true}]))[0]
 assert.ok(image(available)); assert.equal(image(sold), image(available))
 assert.match(image(sold), /src="\/catalogo\/mujerblack\/reto-2026-row-436-flor-v5\.webp"/)
 assert.match(image(sold), /object-contain/); assert.match(image(sold), /loading="lazy"/)
 assert.match(image(sold), /transform:none/)
 assert.ok(sold.includes('Ropa interior')); assert.ok(sold.includes(product.nombre))
 assert.match(sold, /class="relative flex aspect-square[^\"]*overflow-hidden[^\"]*"[^>]*>[\s\S]*?sd-catalog-stock-badge[^>]*>AGOTADO<\/span><\/div>/)
 assert.doesNotMatch(sold, /ENVÍO NO INCLUIDO|sd-catalog-envio-producto/)
 assert.equal((sold.match(/28\.000/g)||[]).length,1)
 const missing=html([{...product,foto:'pendiente',fotoUrl:undefined,agotado:true}])
 assert.match(missing,/Foto pendiente/); assert.match(missing,badge); assert.match(missing,disabledAction)
})

test('a product with no proven checkout permission is neither falsely labelled AGOTADO nor offered a purchase', () => {
 const available=html([product],{comprasGenerales:true,checkoutProductIds:[]})
 assert.match(available,/Compra no disponible/); assert.doesNotMatch(available,/AGOTADO|Sin stock por el momento|<button\b/)
})

// A scoped fake hook runtime renders function components recursively. State is independent for each card
// and nested purchase/photo; this exercises the actual callback from PersonalBuy to MirrorCard.
function harness(initial, env) {
 const cells = new Map(); let frame = null
 const hooks = { useState(initial) {
  const state = frame.states, i = frame.si++
  if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial
  return [state[i], value => {state[i] = typeof value === 'function' ? value(state[i]) : value}]
 }, useRef(initial) { const refs=frame.refs, i=frame.ri++; return refs[i] ??= {current:initial} } }
 const component = load(cardsFile, { ...deps, react: hooks }, env).default
 function expand(el, key = 'root') {
  if (Array.isArray(el)) return el.map((child,i) => expand(child,key+'/'+(child?.key??i)))
  if (!el || typeof el!=='object' || !el.props) return el
  if (typeof el.type==='function') {
   const id=key+':'+el.type.name+':'+(el.key??''),ctx=cells.get(id)??{states:[],refs:[]}; cells.set(id,ctx)
   const prev=frame; frame={...ctx,si:0,ri:0};let result
   try { result=el.type(el.props) } finally { frame=prev }
   return expand(result,key+'/'+el.type.name)
  }
  return {...el,props:{...el.props,children:expand(el.props.children,key+'/children')}}
 }
 let props=initial
 return { render:()=>expand(React.createElement(component,props)), refresh:next=>{props=next} }
}
const all = node => !node || typeof node!=='object' ? [] : Array.isArray(node) ? node.flatMap(all) : [node,...all(node.props?.children)]
function text(node) { if(typeof node==='string'||typeof node==='number')return String(node);if(Array.isArray(node))return node.map(text).join('');return node?.props?text(node.props.children):'' }
function control(node,label) { const c=all(node).find(x=>x.type==='button'&&text(x)===label);assert.ok(c,'Expected button '+label);return c }
const settle=()=>new Promise(resolve=>setImmediate(resolve))

test('authoritative checkout-time 422 product_sold_out immediately badges just that card and removes its live purchase control', async () => {
 for (const mode of [{comprasGenerales:true},{checkoutAlias:'maria'}]) {
  const calls=[],assigned=[];let finish
  const props={productos:[product,other],checkoutProductIds:[product.id,other.id],...mode}
  const ui=harness(props,{fetch:(url,options)=>{calls.push({url,method:options.method,body:JSON.parse(options.body)});return new Promise(resolve=>{finish=()=>resolve({ok:false,status:422,json:async()=>({diagnostic:'product_sold_out'})})})},window:{location:{assign:u=>assigned.push(u)}}})
  const label=mode.comprasGenerales?'Comprar en Whop':'Comprar'
  const first=all(ui.render()).filter(n=>n.type==='article')[0]
  const buy=control(first,label);buy.props.onClick();buy.props.onClick()
  assert.deepEqual(calls,[{url:mode.comprasGenerales?'/api/catalogo/publico/checkout-general':'/api/catalogo/maria/checkout',method:'POST',body:{productId:product.id}}])
  assert.ok(control(all(ui.render()).filter(n=>n.type==='article')[0],'Comprobando…').props.disabled)
  finish();await settle()
  const [sold,stillAvailable]=all(ui.render()).filter(n=>n.type==='article')
  assert.equal(sold.props['data-stock-status'],'agotado')
  assert.equal(all(sold).filter(n=>n.type==='span'&&text(n)==='AGOTADO').length,1)
  const unavailable=control(sold,'Sin stock por el momento');assert.equal(unavailable.props.disabled,true);assert.equal(unavailable.props.onClick,undefined)
  assert.ok(!all(sold).some(n=>n.type==='button'&&text(n)===label));assert.deepEqual(assigned,[])
  assert.equal(stillAvailable.props['data-stock-status'],undefined);assert.equal(control(stillAvailable,label).props.disabled,false)
  // A refreshed authoritative available snapshot for the same product restores the normal CTA.
  ui.refresh({...props,productos:[{...product},other]})
  const fresh=all(ui.render()).filter(n=>n.type==='article')[0]
  assert.equal(fresh.props['data-stock-status'],undefined);assert.equal(control(fresh,label).props.disabled,false)
 }
})

test('unknown stock error is not treated as a definitive sold-out badge',async()=>{
 const props={productos:[product],checkoutAlias:'maria',checkoutProductIds:[product.id]}
 const ui=harness(props,{fetch:async()=>({ok:false,status:422,json:async()=>({diagnostic:'product_stock'})}),window:{location:{assign(){throw Error('Unexpected checkout navigation')}}}})
 control(ui.render(),'Comprar').props.onClick();await settle()
 assert.doesNotMatch(text(ui.render()),/AGOTADO|Sin stock por el momento/)
 assert.match(text(ui.render()),/No pudimos confirmar stock disponible/)
 assert.equal(control(ui.render(),'Comprar').props.disabled,true)
})

test('shared general/personal stylesheet positions the compact noninteractive label over the photo and preserves touch-size disabled state', () => {
 const css=read('src/app/catalogo/catalogo-general.css')
 const b=css.match(/\[data-catalogo-general\] \.sd-catalog-stock-badge\s*\{([^}]+)\}/)?.[1]
 assert.ok(b);assert.match(b,/position:\s*absolute/);assert.match(b,/z-index:\s*[1-9]/);assert.match(b,/inset:\s*clamp\(/);assert.match(b,/max-width:\s*calc\(100%\s*-\s*16px\)/);assert.match(b,/pointer-events:\s*none/)
 const c=css.match(/\[data-catalogo-general\] \.sd-catalog-stock-action\s*\{([^}]+)\}/)?.[1]
 assert.ok(c);assert.match(c,/min-height:\s*(?:4[4-9]|[5-9]\d)px/);assert.match(c,/width:\s*100%/);assert.match(c,/cursor:\s*not-allowed/)
 for (const f of ['src/app/catalogo/RetoCatalogoPublico.tsx','src/app/catalogo/[alias]/page.tsx']) assert.match(read(f),/data-catalogo-general="true"/)
})
