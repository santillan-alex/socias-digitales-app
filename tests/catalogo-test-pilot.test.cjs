/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function load(file, deps = {}, globals = {}) {
  const m = { exports: {} }
  const output = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', ...Object.keys(globals), output)(name => deps[name] ?? require(name), m, m.exports, ...Object.values(globals))
  return m.exports
}
const accounts = load('src/lib/test-accounts.ts')
const qa = accounts.CUENTAS_PRUEBA_IDS[0]
const qaNew = accounts.CUENTAS_PRUEBA_IDS[1]
const member = '00000000-0000-4000-8000-000000000002'
const reto = load('src/lib/reto-catalogo.ts')
const rules = load('src/lib/catalogo-personal.ts', { './reto-catalogo': reto, './test-accounts': accounts })
const experience = load('src/lib/reto-experience.ts', { 'server-only': {} })
const allowed = { SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'true', SOCIAS_WHOP_TEST_ACCOUNT_ID: qa }
const pilotFor = env => load('src/lib/catalogo-test-pilot.ts', { 'server-only': {}, './test-accounts': accounts, './reto-experience': experience }, { process: { env } })

test('commercial QA requires the explicit enabled flag and the exact known test account', () => {
  const pilot = pilotFor({})
  for (const env of [{}, { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'false' }, { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'TRUE' },
    { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_ID: member }, { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_ID: ' ' + qa }, { SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'true' }])
    assert.equal(pilot.permitePilotoComercialPrueba(qa, env), false)
  assert.equal(pilot.permitePilotoComercialPrueba(qa, allowed), true)
  for (const value of [member, null, undefined, 'alex', 'synthetic@example.invalid']) assert.equal(pilot.permitePilotoComercialPrueba(value, allowed), false)
  assert.equal(pilotFor(allowed).permitePilotoComercialPrueba(qa), true)
})

test('the second explicit QA can join alongside the original without admitting ordinary members or malformed lists', () => {
  const pilot = pilotFor({}), both = { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_IDS: `${qa},${qaNew}` }
  assert.equal(pilot.permitePilotoComercialPrueba(qaNew, allowed), false)
  for (const id of [qa, qaNew]) assert.equal(pilot.permitePilotoComercialPrueba(id, both), true)
  assert.equal(pilot.permitePilotoComercialPrueba(member, both), false)
  for (const list of ['', qaNew, `${qa},${qa}`, `${qa},${member}`, `${qa}, ${qaNew}`]) {
    for (const id of [qa, qaNew]) assert.equal(pilot.permitePilotoComercialPrueba(id, { ...allowed, SOCIAS_WHOP_TEST_ACCOUNT_IDS: list }), false)
  }
  for (const id of [qa, qaNew]) {
    assert.equal(pilot.permitePilotoComercialPrueba(id, { ...both, SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'false' }), false)
    assert.equal(pilot.permitePilotoComercialPrueba(id, { SOCIAS_WHOP_TEST_ACCOUNT_ENABLED: 'true' }), false)
    assert.equal(accounts.esCuentaPrueba(id), true)
    assert.ok(accounts.FILTRO_CUENTAS_PRUEBA.includes(id))
    const profile = { id, rol: 'alumna', estado: 'activa', tipo_usuario: 'gratuito' }
    assert.equal(rules.elegibleCatalogoPersonal(profile, false, true), false)
    assert.equal(rules.elegibleCatalogoPersonal(profile, false, true, { permitirCuentaPrueba: true }), true)
    const ranking = load('src/lib/ranking-general.ts', { './results': load('src/lib/results.ts'), './test-accounts': accounts })
    assert.equal(ranking.participaRankingGeneral(profile, new Set(), new Set([id])), false)
  }
})

test('registration-only QA stays in analytics exclusion and cannot obtain commercial privileges even if configured', () => {
  const registrationQA=accounts.CUENTAS_PRUEBA_IDS[2]
  assert.equal(accounts.CUENTAS_PRUEBA_IDS.length,3)
  assert.deepEqual(accounts.CUENTAS_PRUEBA_COMERCIALES_IDS,[qa,qaNew])
  assert.equal(accounts.esCuentaPrueba(registrationQA),true);assert.equal(accounts.esCuentaPruebaComercial(registrationQA),false)
  const pilot=pilotFor({})
  assert.equal(pilot.permitePilotoComercialPrueba(registrationQA,{SOCIAS_WHOP_TEST_ACCOUNT_ENABLED:'true',SOCIAS_WHOP_TEST_ACCOUNT_ID:registrationQA}),false)
  for(const id of [qa,qaNew,registrationQA])assert.equal(pilot.permitePilotoComercialPrueba(id,{...allowed,SOCIAS_WHOP_TEST_ACCOUNT_IDS:[qa,qaNew,registrationQA].join(',')}),false)
  const profile={id:registrationQA,rol:'alumna',estado:'activa',tipo_usuario:'socia'}
  assert.equal(rules.elegibleCatalogoPersonal(profile,true,true,{permitirCuentaPrueba:true}),false)
  const ranking=load('src/lib/ranking-general.ts',{'./results':load('src/lib/results.ts'),'./test-accounts':accounts})
  assert.deepEqual(ranking.filasRankingGeneral([profile],[{usuaria_id:registrationQA,habilitada:true}],[{usuaria_id:registrationQA,estado:'aprobada'}],[{owner_id:registrationQA,points:'999999'}]),[])
})
test('QA eligibility remains separate from access grants, test classification and ranking', () => {
  const profile = { id: qa, rol: 'alumna', estado: 'activa', tipo_usuario: 'socia' }
  assert.equal(rules.elegibleCatalogoPersonal(profile, false, false), false)
  assert.equal(rules.elegibleCatalogoPersonal(profile, false, false, { permitirCuentaPrueba: true }), true)
  const free = { ...profile, tipo_usuario: 'gratuito' }
  assert.equal(rules.elegibleCatalogoPersonal(free, false, false, { permitirCuentaPrueba: true }), false)
  assert.equal(rules.elegibleCatalogoPersonal(free, true, false, { permitirCuentaPrueba: true }), true)
  assert.equal(rules.elegibleCatalogoPersonal(free, false, true, { permitirCuentaPrueba: true }), true)
  for (const patch of [{ estado: 'pausada' }, { rol: 'admin' }])
    assert.equal(rules.elegibleCatalogoPersonal({ ...profile, ...patch }, true, true, { permitirCuentaPrueba: true }), false)
  assert.equal(accounts.esCuentaPrueba(qa), true)
  assert.ok(accounts.FILTRO_CUENTAS_PRUEBA.includes(qa))
  const ranking = load('src/lib/ranking-general.ts', { './results': load('src/lib/results.ts'), './test-accounts': accounts })
  assert.equal(ranking.participaRankingGeneral(profile, new Set([qa]), new Set([qa])), false)
  assert.deepEqual(ranking.filasRankingGeneral([profile], [{ usuaria_id: qa, habilitada: true }], [{ usuaria_id: qa, estado: 'aprobada' }], [{ owner_id: qa, points: '999999' }]), [])
})

function catalog(options = {}) {
  const owner = options.owner ?? qa
  const env = { SOCIAS_CATALOGO_PERSONAL_HABILITADO: 'true', SOCIAS_CATALOGO_PERSONAL_MUESTRA_HABILITADO: 'true',
    SOCIAS_CATALOGO_PERSONAL_MUESTRA_SCHEMA_READY: 'true', ...(options.pilot === false ? {} : allowed), ...options.env }
  const pilot = pilotFor(env), calls = []
  const date = '2026-12-01T12:00:00Z'
  const user = options.user === undefined ? { id: owner, email: 'synthetic@example.invalid', email_confirmed_at: date } : options.user
  let alias = options.alias === undefined ? { owner_id: owner, slug: 'piloto-alex', consentimiento_publico: false, revision: 1,
    muestra_publica: true, revision_muestra: 2, version_consentimiento_muestra: 3 } : options.alias
  const profile = { id: owner, rol: 'alumna', estado: 'activa', tipo_usuario: 'socia', ...options.profile }
  function query(table) {
    const filters = []
    const q = { select() { return q }, eq(key, value) { filters.push([key, value]); calls.push(['filter', table, key, value]); return q }, order() { return q }, limit() { return q },
      async maybeSingle() {
        if (table === 'catalogo_personal_aliases') return { error: null, data: options.foreignAlias ? { ...alias, owner_id: member } : alias }
        if (table === 'perfiles') return { error: null, data: profile }
        if (table === 'bienvenida_perfiles') return { error: null, data: options.noSurvey ? null : { usuaria_id: owner, completado_at: date } }
        if (table === 'accesos_afiliadas') return { error: null, data: options.affiliate ? { usuaria_id: owner, habilitada: true } : null }
        if (table === 'reto_diciembre_membresias') return { error: null, data: options.reto ? { usuaria_id: owner, estado: options.reto } : null }
        throw Error(table)
      },
      then(resolve) { return resolve({ error: null, data: [], count: 0 }) },
    }
    return q
  }
  const session = { auth: { getUser: async () => ({ data: { user }, error: null }) }, from: query }
  const admin = { auth: { admin: { getUserById: async id => { calls.push(['identity', id]); return { error: null, data: { user } } } } }, from: query,
    async rpc(name, input) {
      calls.push(['rpc', name, input]); assert.equal(input.p_actor, owner)
      if (name === 'guardar_muestra_catalogo_personal') alias = { ...alias, muestra_publica: input.p_publica, revision_muestra: alias.revision_muestra + 1, version_consentimiento_muestra: 3 }
      else alias = { owner_id: owner, slug: input.p_alias, consentimiento_publico: input.p_consentimiento, revision: (alias?.revision ?? 0) + 1 }
      return { error: null, data: 'guardado' }
    },
  }
  const api = load('src/lib/catalogo-personal-server.ts', { 'server-only': {}, 'next/navigation': { unstable_rethrow() {} },
    './supabase/server': { createClient: async () => session }, './supabase/admin': { createAdminClient: () => admin }, './test-accounts': accounts,
    './catalogo-test-pilot': pilot, './catalogo-personal': rules, './reto-catalogo': reto,
    './reto-catalogo-server': { CAMPOS_RETO_PRODUCTOS: 'fixtures', pilotoRetoHabilitado: () => true },
    './catalogo-personal-provider-server': { proveedorCatalogoPersonalDisponible: () => false, resolverCatalogoPersonalVerificado: async () => null },
  }, { process: { env } })
  return { ...api, calls }
}

test('pilot off allows only own reads and withdrawals, not reservation, publication or public exposure', async () => {
  const off = catalog({ pilot: false })
  const own = await off.leerMiCatalogoPersonal()
  assert.equal(own.estado, 'lista'); assert.equal(own.elegible, false); assert.equal(own.alias.alias, 'piloto-alex')
  assert.equal((await off.leerMiMuestra()).elegible, false)
  assert.equal(await off.leerMuestraPersonalPublica('piloto-alex'), null)
  assert.equal((await catalog({ pilot: false, alias: null }).guardarMiAliasPersonal({ alias: 'piloto-alex', consentimiento: false, esperado: null })).status, 403)
  assert.equal((await catalog({ pilot: false, alias: { owner_id: qa, slug: 'piloto-alex', consentimiento_publico: false, revision: 1, muestra_publica: false, revision_muestra: 2 } }).guardarMiMuestra({ publica: true, revision: 2, consentVersion: 3 })).status, 403)
  const withdrawn = await off.guardarMiMuestra({ publica: false, revision: 2, consentVersion: 3 })
  assert.equal(withdrawn.status, 200); assert.equal(withdrawn.muestra.publica, false)
})

test('explicit QA pilot can reserve and publish its own alias while retaining email, profile, survey and revision checks', async () => {
  const create = catalog({ alias: null })
  assert.equal((await create.guardarMiAliasPersonal({ alias: 'piloto-alex', consentimiento: false, esperado: null })).status, 200)
  assert.equal(create.calls.find(c => c[0] === 'rpc')[2].p_actor, qa)
  const privateAlias = { owner_id: qa, slug: 'piloto-alex', consentimiento_publico: false, revision: 1, muestra_publica: false, revision_muestra: 2 }
  const publish = catalog({ alias: privateAlias })
  assert.equal((await publish.guardarMiMuestra({ publica: true, revision: 2, consentVersion: 3 })).status, 200)
  const pub = await publish.leerMuestraPersonalPublica('piloto-alex')
  assert.deepEqual(pub, { alias: 'piloto-alex', productos: [] })
  assert.equal(JSON.stringify(pub).includes(qa), false)
  const cases = [{ noSurvey: true }, { profile: { estado: 'pausada' } }, { profile: { rol: 'admin' } },
    { profile: { tipo_usuario: 'gratuito' } }, { user: { id: qa, email: 'synthetic@example.invalid' } }, { env: { SOCIAS_WHOP_TEST_ACCOUNT_ID: member } }]
  for (const patch of cases) {
    const deny = catalog({ alias: privateAlias, ...patch })
    assert.equal((await deny.guardarMiMuestra({ publica: true, revision: 2, consentVersion: 3 })).status, 403)
    assert.equal(deny.calls.some(c => c[0] === 'rpc'), false)
  }
  assert.equal((await catalog({ alias: privateAlias }).guardarMiMuestra({ publica: true, revision: 1, consentVersion: 3 })).status, 409)
})

test('ordinary accounts remain independent, foreign ownership and client-supplied QA flags never redirect writes', async () => {
  const normal = catalog({ owner: member, pilot: false })
  assert.equal((await normal.leerMiCatalogoPersonal()).elegible, true)
  assert.equal((await catalog({ foreignAlias: true }).leerMiCatalogoPersonal()).estado, 'error')
  const badInputs = [
    { alias: 'piloto-alex', consentimiento: false, esperado: null, owner_id: member },
    { alias: 'piloto-alex', consentimiento: false, esperado: null, permitirCuentaPrueba: true },
  ]
  for (const input of badInputs) {
    const denied = catalog({ alias: null })
    assert.equal((await denied.guardarMiAliasPersonal(input)).status, 400)
    assert.equal(denied.calls.length, 0)
  }
  const retained = catalog()
  assert.equal((await retained.guardarMiAliasPersonal({ alias: 'otro-alias', consentimiento: false, esperado: 1 })).status, 409)
  assert.equal(retained.calls.some(c => c[0] === 'rpc'), false)
})

test('native-link test-account access also requires its exact pilot, but withdrawal remains available after closure', async () => {
  function native(pilot = false) {
    const env = { SOCIAS_WHOP_NATIVE_LINKS_SCHEMA_READY: 'true', SOCIAS_WHOP_NATIVE_LINKS_ENABLED: 'true', ...(pilot ? allowed : {}) }
    let row = { owner_id: qa, product_id: 'prod_fixture', native_url: 'https://whop.com/mujerblack/producto?a=qa', state: 'aprobada', consent_version: 1, showcase_revision: 2, revision: 1 }
    const query = { select() { return this }, eq() { return this }, order() { return this }, limit() { return this },
      update(n) { row = { ...row, ...n }; return this }, async maybeSingle() { return { data: row, error: null } },
      then(resolve) { return resolve({ data: [row], error: null }) },
    }
    const api = load('src/lib/whop-personal-native-links-server.ts', { 'server-only': {},
      './supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: qa, email: 'synthetic@example.invalid', email_confirmed_at: 'fixture' } }, error: null }) } }) },
      './supabase/admin': { createAdminClient: () => ({ from: () => query }) }, './admin-auth': {},
      './catalogo-personal-server': { leerMiMuestra: async () => ({ elegible: true, muestra: { publica: true, revision: 2 } }), leerMuestraPersonalPublica: async () => null, muestraPersonalHabilitada: () => true },
      './whop-public-catalog-server': { leerEspejoWhopPublico: async () => ({ estado: 'lista', productos: [] }) },
      './catalogo-personal': rules, './reto-catalogo': reto, './test-accounts': accounts, './catalogo-test-pilot': pilotFor(env),
      './whop-personal-native-links': { NATIVE_LINK_MAX: 120, nativeLinkDto: value => ({ ownerId: value.owner_id, productId: value.product_id, url: value.native_url, state: value.state, consentVersion: 1, showcaseRevision: value.showcase_revision, revision: value.revision }),
        nativeLinkInput: x => x, matchesNativeMirror: () => true },
    }, { process: { env } })
    return api
  }
  assert.equal((await native(false).leerMisEnlacesNativos()).eligible, false)
  assert.equal((await native(true).leerMisEnlacesNativos()).eligible, true)
  assert.equal((await native(false).guardarMiEnlaceNativo({ action: 'submit', expected: 1, productId: 'prod_fixture', url: 'https://whop.com/mujerblack/producto?a=qa' })).status, 403)
  assert.equal((await native(false).guardarMiEnlaceNativo({ action: 'withdraw', expected: 1, productId: 'prod_fixture' })).status, 200)
})
