/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
function load(file, deps = {}) { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(name => name in deps ? deps[name] : require(name), mod, mod.exports); return mod.exports }
const Recovery = load('src/app/admin/AdminRecovery.tsx').default
const solicitudRules = load('src/lib/admin-solicitudes.ts'), accounts=load('src/lib/test-accounts.ts')
function Dashboard() { return null }
function fixture({ user = { id: 'actor' }, authError = null, role = 'admin', profileId = 'actor', profileState = 'activa', roleError = null, roleThrows = false, failure = null, throws = false, nullData = false, empty = false, farmasiPendiente = false, farmasiError = false, retoPendientes = 0, retoError = false, includeQA = false } = {}) {
  const calls = [], requestCalls = [], filters=[], facturacionCalls=[]
  const supabase = { auth: { getUser: async () => ({ data: { user }, error: authError }) }, from: table => {
    let monthly = false
    const q = { select: () => q, eq: () => q, not: (...args) => {filters.push([table,'not',...args]);return q}, order: () => q, or: (...args) => {filters.push([table,'or',...args]);return q}, gte: () => { monthly = true; return q },
      single: async () => { if (roleThrows) throw new TypeError('network'); return { data: { id: profileId, rol: role, estado: profileState }, error: roleError } },
      then: (resolve, reject) => {
        const key = table === 'pagos' ? monthly ? 'pagosMes' : 'pagosHistoricos' : table
        calls.push(key)
        if (throws && failure === key) return Promise.reject(new TypeError('network')).then(resolve, reject)
        let data = empty ? [] : table === 'perfiles' ? [{ id: 'alumna', rol: 'alumna', nombre: 'Alumna ficticia local', estado: 'activa', tipo_usuario: 'gratuito', socias_farmaci_habilitada: false, created_at: '2026-10-01' }] : table === 'pagos' ? [{ monto: 20 }] : [{ comision: 5 }]
        if(includeQA&&!empty){
          const qa=accounts.CUENTAS_PRUEBA_IDS.map(id=>table==='perfiles'?{...data[0],id,nombre:'Registro QA',estado:'activa'}:table==='pagos'?{alumna_id:id,monto:10000}:{afiliada_id:id,comision:10000})
          data=[...data,...qa]
        }
        return Promise.resolve({ data: failure === key && nullData ? null : data, error: failure === key && !nullData ? { code: 'fixture_error' } : null }).then(resolve, reject)
      },
    }; return q
  } }
  const Page = load('src/app/admin/page.tsx', {
    '@/lib/admin-solicitudes': solicitudRules,
    '@/lib/admin-facturacion-server': { leerFacturacionSociasVerificada: async admin => { facturacionCalls.push(admin); return admin ? { estado:'lista', ars:'1.000', usd:'25,50' } : { estado:'sin_comprobar' } } },
    '@/lib/admin-solicitudes-server': { leerSolicitudesUnificadas: async (auth, filtro, pagina, soloContadores) => {
      requestCalls.push({ auth, filtro, pagina, soloContadores })
      assert.equal(auth.supabase, supabase); assert.equal(auth.user, user)
      assert.deepEqual([filtro, pagina, soloContadores], ['todas', 1, true])
      const group = (count, error=false) => ({ estado:error?'error':'lista', total:error?null:count, filas:[] })
      return { farmasi: group(farmasiPendiente?1:0, farmasiError), 'reto-diciembre':group(retoPendientes,retoError), desafio:group(0) }
    } }, '@/lib/supabase/server': { createClient: async () => supabase }, '@/lib/supabase/admin': { createAdminClient: () => ({}), isAdminSupabaseConfigured: () => true }, '@/lib/admin-team': { identidadesDeCuentas: async () => new Map() }, '@/lib/admin-student-directory-server': { leerSolicitudesFarmasi: async (_auth, ids) => farmasiError ? null : new Set(farmasiPendiente ? ids : []) }, 'next/navigation': { redirect: location => { throw new Error('redirect:' + location) } }, '@/components/RankingGeneral': { RankingGeneralFlor: () => null }, './AdminDashboard': { default: Dashboard }, './AdminRecovery': { default: Recovery }, '@/lib/test-accounts': accounts }).default
  return { Page, calls, requestCalls, filters, facturacionCalls }
}
test('un error de alumnas o cifras nunca aparece como vacío o cero; usa recuperación explícita', async () => {
  for (const failure of ['perfiles', 'pagosMes', 'pagosHistoricos', 'ventas_afiliadas']) {
    for (const options of [{ failure }, { failure, nullData: true }, { failure, throws: true }]) {
      const f = fixture(options), node = await f.Page()
      assert.equal(node.type, Recovery); assert.equal(f.calls.length, 4); assert.equal(f.requestCalls.length, 0)
      assert.equal(node.props.alumnas, undefined); assert.equal(node.props.stats, undefined)
    }
  }
})
test('fallo de verificación admin no manda al perfil ni expone datos; sin sesión o rol se redirige', async () => {
  for (const options of [{ roleError: {} }, { roleThrows: true }]) { const f = fixture(options); assert.equal((await f.Page()).type, Recovery); assert.equal(f.calls.length, 0); assert.equal(f.requestCalls.length, 0) }
  for (const [options, destino] of [[{ user:null }, /redirect:\/login/], [{ role:'alumna' }, /redirect:\/perfil/]]) { const f=fixture(options); await assert.rejects(() => f.Page(), destino); assert.equal(f.requestCalls.length,0) }
})
test('lecturas correctas preservan indicadores y un vacío real puede mostrar ceros', async () => {
  const lleno = await fixture().Page(); assert.equal(lleno.type, Dashboard); assert.equal(lleno.props.alumnas.length, 1); assert.equal(lleno.props.stats.mrr, 20); assert.equal(lleno.props.stats.ventasMes, 1)
  const vacio = await fixture({ empty: true }).Page(); assert.equal(vacio.type, Dashboard); assert.deepEqual(vacio.props.alumnas, []); assert.equal(vacio.props.stats.totalAlumnas, 0); assert.equal(vacio.props.stats.ventasMes, 0)
})
test('recuperación móvil mantiene identidad y recarga real sin simular métricas', () => {
  const html = require('react-dom/server').renderToStaticMarkup(Recovery())
  assert.match(html, /role="alert"/); assert.match(html, /href="\/admin"/); assert.match(html, /Reintentar/); assert.match(html, /min-h-11/)
  assert.match(html, /no mostramos un listado vacío/); assert.ok(!html.includes('No hay alumnas'))
})

test('panel raíz vincula solicitudes Farmasi al listado autorizado y no confunde fallo con ausencia', async () => {
  const pendiente = await fixture({ farmasiPendiente: true }).Page()
  assert.equal(pendiente.props.alumnas[0].socias_farmaci_habilitada, false)
  assert.equal(pendiente.props.alumnas[0].socias_farmasi_pendiente, true)
  assert.equal(pendiente.props.stats.solicitudesFarmasiPendientes, 1)
  const desconocido = await fixture({ farmasiError: true }).Page()
  assert.equal(desconocido.props.alumnas[0].socias_farmasi_pendiente, null)
  assert.equal(desconocido.props.stats.solicitudesFarmasiPendientes, null)
  assert.equal(desconocido.props.stats.solicitudesTotal, null)
  const fueraDirectorio = await fixture({ empty: true, retoPendientes: 3 }).Page()
  assert.equal(fueraDirectorio.props.alumnas.length, 0)
  assert.equal(fueraDirectorio.props.stats.solicitudesRetoPendientes, 3)
  assert.equal(fueraDirectorio.props.stats.solicitudesTotal, 3)
  const falloReto = await fixture({ retoError:true }).Page()
  assert.equal(falloReto.props.stats.solicitudesRetoPendientes, null)
  assert.equal(falloReto.props.stats.solicitudesTotal, null)
  assert.equal(falloReto.props.stats.solicitudesFarmasiPendientes, 0)
})

test('dashboard real profile, payment and affiliate counts exclude all three exact known QA IDs without name guesses',async()=>{
 const f=fixture({includeQA:true,retoPendientes:2,farmasiPendiente:true}),out=await f.Page()
 assert.equal(out.type,Dashboard);assert.deepEqual(out.props.alumnas.map(x=>x.id),['alumna'])
 assert.equal(out.props.stats.totalAlumnas,1);assert.equal(out.props.stats.activas,1);assert.equal(out.props.stats.mrr,20);assert.equal(out.props.stats.facturacionHistorica,20)
 assert.equal(out.props.stats.ventasMes,1);assert.equal(out.props.stats.comisionesMes,5)
 assert.equal(out.props.stats.solicitudesRetoPendientes,2);assert.equal(out.props.stats.solicitudesFarmasiPendientes,1);assert.equal(out.props.stats.solicitudesTotal,3)
 assert.ok(f.filters.some(x=>x[0]==='perfiles'&&x[1]==='not'&&x[4]===accounts.FILTRO_CUENTAS_PRUEBA))
 assert.ok(f.filters.some(x=>x[0]==='pagos'&&x[1]==='or'&&x[2].includes(accounts.CUENTAS_PRUEBA_IDS[2])))
})

test('the internal catalogue shortcut is only offered to the matching confirmed active administrator', async () => {
  const verified = { id: 'actor', email_confirmed_at: '2026-12-03T00:00:00Z' }
  assert.equal((await fixture({ user: verified }).Page()).props.catalogoInternoHabilitado, true)
  for (const options of [{ user: { id:'actor' } }, { user: { ...verified, is_anonymous:true } }, { user: verified, profileId:'otra' }, { user: verified, profileState:'pausada' }]) {
    assert.equal((await fixture(options).Page()).props.catalogoInternoHabilitado, false)
  }
})

test('facturación verificada solo se solicita con identidad admin activa confirmada y no suma los pagos ni comisiones',async()=>{
 const user={id:'actor',email_confirmed_at:'2026-12-03T00:00:00Z'}
 const autorizado=fixture({user,includeQA:true}), ok=await autorizado.Page()
 assert.deepEqual(autorizado.facturacionCalls,[true]);assert.deepEqual(ok.props.stats.facturacionSocias,{estado:'lista',ars:'1.000',usd:'25,50'})
 for(const options of [{user:{id:'actor'}},{user:{...user,is_anonymous:true}},{user,profileState:'pausada'},{user,profileId:'otra'},{user,authError:{code:'auth_error'}}]){
  const f=fixture(options),out=await f.Page();assert.deepEqual(f.facturacionCalls,[false]);assert.deepEqual(out.props.stats.facturacionSocias,{estado:'sin_comprobar'})
 }
 const fallo=fixture({user,failure:'pagosMes'});await fallo.Page();assert.deepEqual(fallo.facturacionCalls,[])
})
