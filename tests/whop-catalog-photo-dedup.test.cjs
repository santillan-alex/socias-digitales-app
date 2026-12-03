const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), ts = require('typescript')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function load(file, deps = {}) {
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText)(name => Object.hasOwn(deps, name) ? deps[name] : require(name), mod, mod.exports)
  return mod.exports
}
const photo = load('src/lib/whop-photo.ts'), account = load('src/lib/whop-connection.ts')
const domain = load('src/lib/whop-public-catalog.ts', { './whop-photo': photo, './whop-connection': account })
const states = []; let cursor = 0
const react = { useState(initial) {
  const i = cursor++; if (!(i in states)) states[i] = initial
  return [states[i], value => { states[i] = value }]
} }
const component = load('src/components/reto-catalogo/WhopMirrorCards.tsx', { react, '@/lib/whop-public-catalog': domain })
const url = row => '/catalogo/mujerblack/reto-2026-row-' + row + '-editorial.webp'
const gitHash = bytes => crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
const groups = [
  { sha: '1c1251973275bc03370b5b655f6b157ebb58d010', rows: [[418,'prod_z0ecaQb8STHws'],[419,'prod_3IBM9iEDeejwi']] },
  { sha: 'a74a5e586223c9f280be60b7cfff24c25b07bb88', rows: [[425,'prod_zd2L17SrN3Z8F'],[426,'prod_zi6eWXrDlTcU7'],[427,'prod_zGsxh9dgytH4w']] },
  { sha: 'ae9f41cce58975fb7311ddeb79cf8f73cad887fb', rows: [[435,'prod_eff1x8h7SQ5AF'],[436,'prod_46d2o7Cf2Qhpc']] },
  { sha: '19731631adac7d64f224407a1e2227e437d8eac7', rows: [[453,'prod_rhTVj6lsEJ2xr'],[454,'prod_XHjxI42xCivEb'],[455,'prod_g33Q6pmTyDh9j']] },
  { sha: 'cf3ab58453403cf837690b1b6d86ef351b5b86c0', rows: [[458,'prod_pgLdtS43h2a1v'],[459,'prod_cWUnqouK4dkka'],[460,'prod_XA1pZKP4At70K']] },
]
function cardFoto(product, reset = false) {
  if (reset) states.length = 0
  cursor = 0
  const tree = component.default({ productos: [product] }), child = tree.props.children[0].props.children[0]
  return child.type(child.props).props.children
}
const item = (row, id) => ({ id, nombre: 'Modelo aprobado talla ' + row, categoria: 'ropa-interior', foto: 'disponible', fotoUrl: url(row), precioARS: '34680.00' })

test('exact reviewed sizes share optimizer URLs only when both source binaries and original approvals match', () => {
  let original = new Set(), optimized = new Set()
  for (const { rows, sha } of groups) {
    const [canonRow, canonId] = rows[0]
    const canonical = fs.readFileSync(path.join(__dirname, '../public', url(canonRow)))
    assert.equal(gitHash(canonical), sha)
    for (const [row, id] of rows) {
      const bytes = fs.readFileSync(path.join(__dirname, '../public', url(row)))
      assert.ok(bytes.equals(canonical))
      assert.equal(gitHash(bytes), sha)
      assert.equal(domain.fotoCatalogoPublica(url(row), id), url(row))
      assert.equal(domain.fotoCatalogoPublica(url(canonRow), canonId), url(canonRow))
      if (row !== canonRow) assert.equal(domain.fotoCatalogoPublica(url(canonRow), id), null)
      assert.equal(component.fuenteOptimizadaCatalogo(url(row), id), url(canonRow))
      assert.equal(component.fuenteOptimizadaCatalogo(url(row), 'prod_wrong'), null)
      const img = cardFoto(item(row, id), true)
      assert.equal(img.props.src, url(row)); assert.equal(img.props.alt, item(row, id).nombre)
      assert.equal(img.props.loading, 'lazy'); assert.equal(img.props.decoding, 'async')
      assert.ok(img.props.srcSet.includes(encodeURIComponent(url(canonRow)) + '&w=384&q=75 384w'))
      assert.match(img.props.sizes, /max-width: 699px/)
      original.add(img.props.src); optimized.add(img.props.srcSet)
    }
  }
  assert.equal(original.size, 13)
  assert.equal(optimized.size, 5)
})

test('an optimizer failure falls back to that size’s own approved original URL', () => {
  const p = item(419, 'prod_3IBM9iEDeejwi')
  const img = cardFoto(p, true)
  assert.equal(img.props.src, url(419))
  assert.ok(img.props.srcSet.includes(encodeURIComponent(url(418))))
  img.props.onError()
  const fallback = cardFoto(p)
  assert.equal(fallback.props.srcSet, undefined)
  assert.equal(fallback.props.src, url(419))
  fallback.props.onError()
  assert.equal(cardFoto(p), 'Foto pendiente')
})

test('new, legacy, mismatched and merely similar photos cannot inherit another optimized source', () => {
  const id = 'prod_3IBM9iEDeejwi', studio = url(419).replace('editorial','studio')
  assert.equal(component.fuenteOptimizadaCatalogo(studio, id), studio)
  assert.equal(component.fuenteOptimizadaCatalogo(url(418), id), null)
  assert.equal(component.fuenteOptimizadaCatalogo(url(425), id), null)
  assert.equal(component.fuenteOptimizadaCatalogo(url(396), 'prod_bGVXvMdXS1CDu'), url(396))
  assert.equal(component.fuenteOptimizadaCatalogo(url(397), 'prod_QsCghz7akJ2b5'), url(397))
  const b396 = fs.readFileSync(path.join(__dirname, '../public', url(396)))
  const b397 = fs.readFileSync(path.join(__dirname, '../public', url(397)))
  assert.notEqual(gitHash(b396), gitHash(b397))
})
