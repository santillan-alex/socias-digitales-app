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

const florPhotos=[{"product":"prod_sMOtaMLixgcJ9","variant":"plan_GJIGDQGIqEt8R","path":"/catalogo/mujerblack/reto-2026-row-391-flor-v2.webp","sha":"2efdd6625e3bcb0896928ac66c702362f7447b6b","bytes":34106,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-391-studio.webp","/catalogo/mujerblack/reto-2026-row-391-editorial.webp"],"sourceKey":391},{"product":"prod_nsVS5OVKA0OxR","variant":"plan_jsd6TbkP5b22v","path":"/catalogo/mujerblack/reto-2026-row-393-flor-v2.webp","sha":"c214d147305c24e3acb279fecc28479db2c8b1a2","bytes":25694,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-393-studio.webp","/catalogo/mujerblack/reto-2026-row-393-editorial.webp"],"sourceKey":393},{"product":"prod_bGVXvMdXS1CDu","variant":"plan_4Epp37kbVnti6","path":"/catalogo/mujerblack/reto-2026-row-396-flor-v2.webp","sha":"657428fefed3d2b62852a3baaf0fc98bad9b1cdf","bytes":49572,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-396-studio.webp","/catalogo/mujerblack/reto-2026-row-396-editorial.webp"],"sourceKey":396},{"product":"prod_QsCghz7akJ2b5","variant":"plan_medVpUAYYgl0T","path":"/catalogo/mujerblack/reto-2026-row-397-flor-v2.webp","sha":"8005e9ebe154ed56863e4c7de325771b3c4c5340","bytes":49152,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-397-studio.webp","/catalogo/mujerblack/reto-2026-row-397-editorial.webp"],"sourceKey":397},{"product":"prod_guf3sAd1iQPUy","variant":"plan_EW9K2vZHi2Sgl","path":"/catalogo/mujerblack/reto-2026-row-400-flor-v2.webp","sha":"cf13de09cf5210e354ee549a473f5475391ff729","bytes":59112,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-400-studio.webp","/catalogo/mujerblack/reto-2026-row-400-editorial.webp"],"sourceKey":400},{"product":"prod_5xdpmdb0LGK0k","variant":"plan_zYxKk8x2RWLZo","path":"/catalogo/mujerblack/reto-2026-row-402-flor-v2.webp","sha":"a4f3904731d7600fc5ef6a95c114b8f726a87011","bytes":50560,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-402-studio.webp","/catalogo/mujerblack/reto-2026-row-402-editorial.webp"],"sourceKey":402},{"product":"prod_IbxPx4aib5Eov","variant":"plan_VxDMRaCsNXXXn","path":"/catalogo/mujerblack/reto-2026-row-403-flor-v2.webp","sha":"4318d4480d2600b123d8d6588388b7648a637092","bytes":38234,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-403-studio.webp","/catalogo/mujerblack/reto-2026-row-403-editorial.webp"],"sourceKey":403},{"product":"prod_oDdf8QZR6qGtq","variant":"plan_joonLoP8Jgs1O","path":"/catalogo/mujerblack/reto-2026-row-404-flor-v2.webp","sha":"fd1e77c3360c57a95056489877522a8745065e79","bytes":25174,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-404-studio.webp","/catalogo/mujerblack/reto-2026-row-404-editorial.webp"],"sourceKey":404},{"product":"prod_iodKVWI5I7k4t","variant":"plan_NVV7FqVxoHce2","path":"/catalogo/mujerblack/reto-2026-row-405-flor-v2.webp","sha":"cc78af4fbf45c32e76ea6735bca203deea8fc607","bytes":26552,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-405-studio.webp","/catalogo/mujerblack/reto-2026-row-405-editorial.webp"],"sourceKey":405},{"product":"prod_M2OH7LqigzH8Q","variant":"plan_jDS2F6ubV9z2T","path":"/catalogo/mujerblack/reto-2026-row-406-flor-v2.webp","sha":"e8fea50c1f82df70cdf1c3f489d0e3994654ae36","bytes":42510,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-406-studio.webp","/catalogo/mujerblack/reto-2026-row-406-editorial.webp"],"sourceKey":406},{"product":"prod_Q5JzuGWtV5tzE","variant":"plan_ye1BiauhvKEON","path":"/catalogo/mujerblack/reto-2026-row-412-flor-v2.webp","sha":"311beb86c9d511440ad0f4ac2c1ec1b659f626fe","bytes":44194,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-412-studio.webp","/catalogo/mujerblack/reto-2026-row-412-editorial.webp"],"sourceKey":412},{"product":"prod_z0ecaQb8STHws","variant":"plan_aNcPXfI1IWZWP","path":"/catalogo/mujerblack/reto-2026-row-418-flor-v3.webp","sha":"72be6247a46f0634f592d2e5c25643033db5ffa0","bytes":55258,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-418-studio.webp","/catalogo/mujerblack/reto-2026-row-418-editorial.webp","/catalogo/mujerblack/reto-2026-row-418-flor-v2.webp"],"sourceKey":418},{"product":"prod_3IBM9iEDeejwi","variant":"plan_SMV2m0J1mbsjK","path":"/catalogo/mujerblack/reto-2026-row-419-flor-v3.webp","sha":"72be6247a46f0634f592d2e5c25643033db5ffa0","bytes":55258,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-419-studio.webp","/catalogo/mujerblack/reto-2026-row-419-editorial.webp","/catalogo/mujerblack/reto-2026-row-419-flor-v2.webp"],"sourceKey":418},{"product":"prod_wbtcOw5J5pj0Y","variant":"plan_1NBeWunawVY8m","path":"/catalogo/mujerblack/reto-2026-row-422-flor-v2.webp","sha":"b75fda089f7d3594306c856ff825c6e694925f0a","bytes":34104,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-422-studio.webp","/catalogo/mujerblack/reto-2026-row-422-editorial.webp"],"sourceKey":422},{"product":"prod_zd2L17SrN3Z8F","variant":"plan_BhpF7U53AB1hI","path":"/catalogo/mujerblack/reto-2026-row-425-flor-v3.webp","sha":"7ae21a16353e0176c342d1266089099077b88d8d","bytes":33472,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-425-studio.webp","/catalogo/mujerblack/reto-2026-row-425-editorial.webp","/catalogo/mujerblack/reto-2026-row-425-flor-v2.webp"],"sourceKey":425},{"product":"prod_zi6eWXrDlTcU7","variant":"plan_DwkzzEVrvneoX","path":"/catalogo/mujerblack/reto-2026-row-426-flor-v3.webp","sha":"7ae21a16353e0176c342d1266089099077b88d8d","bytes":33472,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-426-studio.webp","/catalogo/mujerblack/reto-2026-row-426-editorial.webp","/catalogo/mujerblack/reto-2026-row-426-flor-v2.webp"],"sourceKey":425},{"product":"prod_zGsxh9dgytH4w","variant":"plan_f8WZT3miANXcr","path":"/catalogo/mujerblack/reto-2026-row-427-flor-v3.webp","sha":"7ae21a16353e0176c342d1266089099077b88d8d","bytes":33472,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-427-studio.webp","/catalogo/mujerblack/reto-2026-row-427-editorial.webp","/catalogo/mujerblack/reto-2026-row-427-flor-v2.webp"],"sourceKey":425},{"product":"prod_eff1x8h7SQ5AF","variant":"plan_KEgFTcfrKyACh","path":"/catalogo/mujerblack/reto-2026-row-435-flor-v3.webp","sha":"ed760ac5746e4145a8da5dd57af0761661898827","bytes":42790,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-435-studio.webp","/catalogo/mujerblack/reto-2026-row-435-editorial.webp","/catalogo/mujerblack/reto-2026-row-435-flor-v2.webp"],"sourceKey":435},{"product":"prod_46d2o7Cf2Qhpc","variant":"plan_eHzxIhuIQcz23","path":"/catalogo/mujerblack/reto-2026-row-436-flor-v3.webp","sha":"ed760ac5746e4145a8da5dd57af0761661898827","bytes":42790,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-436-studio.webp","/catalogo/mujerblack/reto-2026-row-436-editorial.webp","/catalogo/mujerblack/reto-2026-row-436-flor-v2.webp"],"sourceKey":435},{"product":"prod_1p7X3si3IszGe","variant":"plan_7H6YExBjjf06B","path":"/catalogo/mujerblack/reto-2026-row-440-flor-v3.webp","sha":"8105e9bebca86c908b0668e485de655c3c906356","bytes":32340,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-440-studio.webp","/catalogo/mujerblack/reto-2026-row-440-editorial.webp","/catalogo/mujerblack/reto-2026-row-440-flor-v2.webp"],"sourceKey":440},{"product":"prod_VWPIlinupL0JE","variant":"plan_SPdWIY0fLo3Hf","path":"/catalogo/mujerblack/reto-2026-row-442-flor-v2.webp","sha":"eae70178e11d8bbbccf680f9dc2029aaa43b3230","bytes":52068,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-442-studio.webp","/catalogo/mujerblack/reto-2026-row-442-editorial.webp"],"sourceKey":442},{"product":"prod_WKMNrOlukG8I5","variant":"plan_dtdtirLBl30do","path":"/catalogo/mujerblack/reto-2026-row-447-flor-v2.webp","sha":"a8a78c5c36c46ad1ec492a644314368b40578030","bytes":35728,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-447-studio.webp","/catalogo/mujerblack/reto-2026-row-447-editorial.webp"],"sourceKey":447},{"product":"prod_AZWGxFBPSoZXk","variant":"plan_D00AFesxmXtiu","path":"/catalogo/mujerblack/reto-2026-row-448-flor-v3.webp","sha":"b785981e46dc59b89895181eb5a68fe0a778a623","bytes":45406,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-448-studio.webp","/catalogo/mujerblack/reto-2026-row-448-editorial.webp","/catalogo/mujerblack/reto-2026-row-448-flor-v2.webp"],"sourceKey":448},{"product":"prod_JFQPZqWj27ENC","variant":"plan_mlZf91JFlI8PV","path":"/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-flor-v2.webp","sha":"52a857bba3f5500498bcdc3bab7397c19785d7e0","bytes":31230,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-fuente.webp","/catalogo/mujerblack/667559208426-vs-cotton-lace-black-l-studio.webp"],"sourceKey":"667559208426-vs-cotton-lace-black-l"},{"product":"prod_qM1TuTJKtgrai","variant":"plan_vNjOyMNLtvSIv","path":"/catalogo/mujerblack/667559211358-vs-floral-white-l-flor-v2.webp","sha":"4c26f7342bfd131502b7b0c209d54f304cf709eb","bytes":36622,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/667559211358-vs-floral-white-l-fuente.webp","/catalogo/mujerblack/667559211358-vs-floral-white-l-studio.webp"],"sourceKey":"667559211358-vs-floral-white-l"},{"product":"prod_FgZitY5ZxNjv0","variant":"plan_beXPZh5nY2F1D","path":"/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-flor-v2.webp","sha":"277a9d4367850c208e5c4a0ec87032080eb00d15","bytes":26678,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-fuente.webp","/catalogo/mujerblack/667559401469-vs-thongless-deep-green-l-studio.webp"],"sourceKey":"667559401469-vs-thongless-deep-green-l"},{"product":"prod_qO7vMGcgH1KKG","variant":"plan_ggzTnVyfJscAZ","path":"/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-flor-v2.webp","sha":"faf13cfae98cceec55b3e85bc4cae2a86ea5a6ba","bytes":32422,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-fuente.webp","/catalogo/mujerblack/667560232069-vs-lace-lines-white-l-studio.webp"],"sourceKey":"667560232069-vs-lace-lines-white-l"},{"product":"prod_rhTVj6lsEJ2xr","variant":"plan_k5tfcklX43uFL","path":"/catalogo/mujerblack/reto-2026-row-453-flor-v3.webp","sha":"5fa88f345e5fb45853ce72ae09d9912cccce2767","bytes":57016,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-453-studio.webp","/catalogo/mujerblack/reto-2026-row-453-editorial.webp","/catalogo/mujerblack/reto-2026-row-453-flor-v2.webp"],"sourceKey":453},{"product":"prod_XHjxI42xCivEb","variant":"plan_rarUdXFDh9kPd","path":"/catalogo/mujerblack/reto-2026-row-454-flor-v3.webp","sha":"5fa88f345e5fb45853ce72ae09d9912cccce2767","bytes":57016,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-454-studio.webp","/catalogo/mujerblack/reto-2026-row-454-editorial.webp","/catalogo/mujerblack/reto-2026-row-454-flor-v2.webp"],"sourceKey":453},{"product":"prod_g33Q6pmTyDh9j","variant":"plan_ieMUMcsYKzBbC","path":"/catalogo/mujerblack/reto-2026-row-455-flor-v3.webp","sha":"5fa88f345e5fb45853ce72ae09d9912cccce2767","bytes":57016,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-455-studio.webp","/catalogo/mujerblack/reto-2026-row-455-editorial.webp","/catalogo/mujerblack/reto-2026-row-455-flor-v2.webp"],"sourceKey":453},{"product":"prod_uoisTJxvZfWhZ","variant":"plan_WCrSQZ9h8Y4x4","path":"/catalogo/mujerblack/reto-2026-row-456-flor-v2.webp","sha":"1a6cd2ef27359d3f0a936da36d3941837c16bca7","bytes":38052,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-456-studio.webp","/catalogo/mujerblack/reto-2026-row-456-editorial.webp"],"sourceKey":456},{"product":"prod_pgLdtS43h2a1v","variant":"plan_NIoqfP5gQ1nL8","path":"/catalogo/mujerblack/reto-2026-row-458-flor-v2.webp","sha":"a008aa2e41cfb6ce1292979e5b83091b6174f259","bytes":66732,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-458-studio.webp","/catalogo/mujerblack/reto-2026-row-458-editorial.webp"],"sourceKey":458},{"product":"prod_cWUnqouK4dkka","variant":"plan_NQ8Twtem8CWFw","path":"/catalogo/mujerblack/reto-2026-row-459-flor-v2.webp","sha":"a008aa2e41cfb6ce1292979e5b83091b6174f259","bytes":66732,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-459-studio.webp","/catalogo/mujerblack/reto-2026-row-459-editorial.webp"],"sourceKey":458},{"product":"prod_XA1pZKP4At70K","variant":"plan_ZydCa68XVeKxV","path":"/catalogo/mujerblack/reto-2026-row-460-flor-v2.webp","sha":"a008aa2e41cfb6ce1292979e5b83091b6174f259","bytes":66732,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/reto-2026-row-460-studio.webp","/catalogo/mujerblack/reto-2026-row-460-editorial.webp"],"sourceKey":458},{"product":"prod_GN9Uy6SkF8VCl","variant":"plan_cZINAGp7cgVL6","path":"/catalogo/mujerblack/vs-cotton-lace-purple-m-flor-v2.webp","sha":"9b07830407f0c0b49c64eadb16ecb07785643004","bytes":53110,"w":900,"h":900,"previousPaths":["/catalogo/mujerblack/vs-cotton-lace-purple-m-fuente.webp","/catalogo/mujerblack/vs-cotton-lace-purple-m-studio.webp"],"sourceKey":"vs-cotton-lace-purple-m"}]
test('Flor edited photos retain exact pair and legacy paths; identical new size photos reuse a canonical optimizer URL',()=>{
  const photos=florPhotos, native='https://assets-2-prod.whop.com/fixture.jpg', now=new Date().toISOString();
  for (const p of photos){
    const raw={productId:p.product,variantId:p.variant,title:'Victoria’s Secret',priceARS:'34680.00',fotoUrl:native};
    const project=x=>domain.mirrorSnapshot({key:'mujerblack',revision:1,observed_at:now,items:[x]}).publico.productos[0];
    assert.equal(project(raw).fotoUrl,p.path); assert.equal(project({...raw,variantId:'plan_wrong'}).fotoUrl,native);
    assert.equal(domain.fotoCatalogoPublica(p.path,'prod_wrong'),null);
    for(const old of p.previousPaths){assert.equal(domain.fotoCatalogoPublica(old,p.product),old);assert.equal(domain.fotoCatalogoPublica(old,'prod_wrong'),null)}
    const bytes=fs.readFileSync(path.join(__dirname,'../public',p.path));assert.equal(bytes.length,p.bytes);assert.ok(bytes.length<=120000);assert.equal(gitHash(bytes),p.sha);
    const canonical=photos.find(x=>x.sourceKey===p.sourceKey);const canonicalBytes=fs.readFileSync(path.join(__dirname,'../public',canonical.path));assert.ok(canonicalBytes.equals(bytes));
    assert.equal(component.fuenteOptimizadaCatalogo(p.path,p.product),canonical.path);
    if(p.product!==canonical.product)assert.equal(domain.fotoCatalogoPublica(canonical.path,p.product),null);
  }
})
