/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function load(file, deps) {
  const m = { exports: {} }
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', code)(name => Object.hasOwn(deps, name) ? deps[name] : require(name), m, m.exports)
  return m.exports
}
const catalog = load('src/lib/catalogo-personal.ts', { './reto-catalogo': {}, './test-accounts': load('src/lib/test-accounts.ts', {}) })
function harness(session) {
  let reads = 0
  const { GET } = load('src/app/api/catalogo/volver-panel/route.ts', {
    '@/lib/catalogo-personal': catalog,
    '@/lib/supabase/server': { async createClient() {
      return { auth: { async getUser() { reads++; if (session instanceof Error) throw session; return session } } }
    } },
  })
  return { GET, reads: () => reads }
}
const visitor = { data: { user: null }, error: null }
const request = (from) => new Request('https://app.sociasdigitales.com/api/catalogo/volver-panel' + (from === undefined ? '' : '?desde=' + encodeURIComponent(from)))
async function destination(fixture, req, expected) {
  const r = await fixture.GET(req)
  assert.equal(r.status, 303)
  assert.equal(r.headers.get('location'), expected)
  assert.match(r.headers.get('cache-control'), /private.*no-store/)
  assert.equal(r.headers.get('vary'), 'Cookie')
  assert.equal(await r.text(), '')
}

test('verified signed-in user goes to existing dashboard router regardless of catalogue owner', async () => {
  const f = harness({ data: { user: { id: 'fixture-current-user', is_anonymous: false } }, error: null })
  await destination(f, request(), '/inicio')
  await destination(f, request('/catalogo/otra-socia'), '/inicio')
  assert.equal(f.reads(), 2)
  const inicio = read('src/app/inicio/page.tsx')
  assert.match(inicio, /perfil\?\.rol === 'admin'\) redirect\('\/admin'\)/)
  assert.match(inicio, /esMembresiaReto\(reto\?\.data\?\.estado\)\) redirect\(RUTA_RETO_DICIEMBRE\)/)
})

test('guests, anonymous accounts and failed auth checks remain in the public catalogue without requiring login', async () => {
  for (const session of [visitor, { data: { user: { id: 'anonymous', is_anonymous: true } }, error: null }, { data: { user: { id: 'unverified' } }, error: new Error('auth unavailable') }, new Error('network unavailable')]) {
    const f = harness(session)
    await destination(f, request(), '/catalogo')
    await destination(f, request('/catalogo/maria-ventas'), '/catalogo/maria-ventas')
    assert.equal(f.reads(), 2)
  }
})

test('guest fallback accepts only exact valid public catalogue paths and never redirects to arbitrary destinations', async () => {
  const f = harness(visitor)
  for (const raw of ['/catalogo', '/catalogo-flor', '/inicio', '/admin', '/catalogo/admin', '/catalogo/INVALID', '/catalogo/ab', '/catalogo/maria-ventas/', '/catalogo/maria-ventas?x=1', '/catalogo/maria-ventas#x', 'https://example.invalid/catalogo/maria', '//example.invalid', '/catalogo/../inicio', '/catalogo/maria%2Dventas']) {
    await destination(f, request(raw), '/catalogo')
  }
  await destination(f, new Request('https://app.sociasdigitales.com/api/catalogo/volver-panel?desde=%2Fcatalogo%2Fmaria-ventas&desde=%2Fcatalogo%2Fotras-ventas'), '/catalogo')
})
