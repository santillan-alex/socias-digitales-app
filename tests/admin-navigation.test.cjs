/* eslint-disable @typescript-eslint/no-require-imports */
// SSR y eventos aislados. La aceptación de foco real/viewport corresponde al navegador.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), React = require('react'), { renderToStaticMarkup } = require('react-dom/server')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function load(file, deps = {}, env = {}) { const m = { exports: {} }; new Function('require', 'module', 'exports', 'window', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText)(n => n in deps ? deps[n] : require(n), m, m.exports, env.window); return m.exports }
const sections = load('src/lib/admin-sections.ts'), navigation = load('src/lib/admin-navigation.ts', { './admin-sections': sections }), datos = { nombre: 'Flor', solicitudesPendientes: 4, solicitudesFarmasiPendientes: 2 }
const Link = ({ prefetch, children, ...p }) => { void prefetch; return React.createElement('a', p, children) }
const icon = { default: () => React.createElement('span', { 'data-icon': true, 'aria-hidden': true }) }
function sidebar(ruta = '/admin', react = React) { return load('src/components/AdminSidebar.tsx', { react, 'next/link': { default: Link }, 'next/navigation': { usePathname: () => ruta }, './NavigationIcon': icon, '@/lib/admin-sections': sections, '@/lib/admin-navigation': navigation }).default }
function nodes(node) { if (!node || typeof node !== 'object') return []; return [node, ...React.Children.toArray(node.props?.children).flatMap(nodes)] }
function by(tree, pred) { const node = nodes(tree).find(pred); assert.ok(node, 'Control esperado ausente'); return node }
const label = n => React.Children.toArray(n.props.children).filter(c => typeof c === 'string').join('')
function frame(options = {}) {
  const states = [], refs = [], effects = [], events = [], pushes = []; const media = { matches: false, addEventListener: (e, fn) => events.push({ e, fn }), removeEventListener: (e, fn) => events.push({ removed: e, fn }) }; let si = 0, ri = 0, pathname = '/admin'
  const hooks = { ...React, useState(v) { const i = si++; if (!(i in states)) states[i] = typeof v === 'function' ? v() : v; return [states[i], n => { states[i] = typeof n === 'function' ? n(states[i]) : n }] }, useRef(v) { const i = ri++; return refs[i] ??= { current: v } }, useEffect(fn) { effects.push(fn) } }
  const Sidebar = sidebar('/admin/afiliadas/accesos')
  const api = load('src/components/AdminShellFrame.tsx', { react: hooks, 'next/link': { default: Link }, 'next/image': { default: props => React.createElement('img', props) }, 'next/navigation': { usePathname: () => pathname, useRouter: () => ({ push: p => pushes.push(p), refresh: () => pushes.push('refresh') }) }, '@/lib/supabase/client': { createClient: () => ({ auth: { signOut: options.signOut ?? (async () => ({ error: null })) } }) }, './AdminSidebar': { default: Sidebar } }, { window: { matchMedia: () => media } })
  const render = () => { si = 0; ri = 0; effects.length = 0; return api.default({ datos, children: React.createElement('main', null, 'Contenido operativo') }) }
  const tree = render(), dialog = by(tree, n => n.type === 'dialog'); let opened = 0, closed = 0
  dialog.props.ref.current = { open: false, showModal() { this.open = true; opened++ }, close() { this.open = false; closed++; dialog.props.onClose() } }
  return { api, render, refs, effects, events, pushes, media, open: () => opened, close: () => closed, route: p => { pathname = p } }
}
const sidebarPaths = [...navigation.ADMIN_NAVIGATION_MAIN, ...navigation.ADMIN_NAVIGATION_GROUPS.flatMap(g => g.rutas)]
test('todas las rutas se conservan sin duplicaciones y las entradas programáticas se concentran en Programas', () => {
  const all = [...sidebarPaths, ...navigation.ADMIN_PROGRAM_SECTIONS]
  assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), sections.ADMIN_SECTIONS.map(s => s.href).sort())
  assert.equal(navigation.ADMIN_NAVIGATION_MAIN.length, 7); assert.equal(navigation.ADMIN_NAVIGATION_GROUPS.length, 3)
  assert.equal(navigation.ADMIN_NAVIGATION_MAIN[1], '/admin/programas'); assert.equal(navigation.ADMIN_NAVIGATION_MAIN[2], '/admin/alumnas')
  for (const [ruta, esperado] of [['/admin', '/admin'], ['/admin/?x=1', '/admin'], ['/admin/programas','/admin/programas'], ['/admin/afiliadas/accesos?x=1', '/admin/afiliadas'], ['/admin/afiliadas/productos', '/admin/afiliadas/productos'], ['/admin/afiliadas/productos/whop', '/admin/afiliadas/productos/whop'], ['/admin/catalogos-personales', '/admin/catalogos-personales'], ['/admin/pedidos','/admin/pedidos'], ['/admin/alumnas?tipo=socia', '/admin/alumnas'], ['/admin/alumnas/', '/admin/alumnas'], ['/admin/alumnas-ajenas', null], ['/admin/classroom/editar/', '/admin/classroom'], ['/admin/checklist', '/admin/checklist'], ['/admin/reto-catalogo', '/admin/reto-catalogo'], ['/admin/modulos-accesos','/admin/modulos-accesos'], ['/admin/afiliadas-ajeno', null], ['/inicio', null], ['/administracion', null]]) assert.equal(navigation.seccionAdminActiva(ruta), esperado)
  for (const ruta of navigation.ADMIN_PROGRAM_SECTIONS) assert.equal(navigation.seccionAdminVisible(ruta), '/admin/programas')
  assert.equal(navigation.seccionAdminVisible('/admin/reto-diciembre/ventas'), '/admin/reto-diciembre/ventas')
})
test('Programas y Todas las alumnas están arriba, no detrás de un grupo de accesos', () => {
  assert.deepEqual(sections.ADMIN_SECTIONS[0], { href: '/admin', label: 'Vista general', icon: 'inicio' })
  const Sidebar = sidebar('/admin/alumnas'), html = renderToStaticMarkup(React.createElement(Sidebar, { datos }))
  assert.ok(html.includes('href="/admin/alumnas" aria-current="page"')); assert.ok(html.indexOf('href="/admin/programas"') < html.indexOf('href="/admin/alumnas"'))
  assert.equal((html.match(/<details open=""/g) ?? []).length, 0)
  assert.equal(navigation.seccionAdminActiva('/admin/afiliadas/accesos'), '/admin/afiliadas'); assert.equal(navigation.seccionAdminActiva('/admin'), '/admin')
})
test('sidebar conserva los destinos operativos, icono de grupo, estado único y aviso de solicitudes sin imputar Reto', () => {
  for (const s of sections.ADMIN_SECTIONS) {
    const Sidebar = sidebar(s.href), html = renderToStaticMarkup(React.createElement(Sidebar, { datos })), activo = navigation.seccionAdminVisible(s.href)
    assert.equal((html.match(/href=/g) ?? []).length, sidebarPaths.length); assert.equal((html.match(/data-icon=/g) ?? []).length, sidebarPaths.length + navigation.ADMIN_NAVIGATION_GROUPS.length); assert.equal((html.match(/aria-current="(?:page|location)"/g) ?? []).length, 1)
    assert.ok(html.includes(`href="${activo}" aria-current="${activo === s.href ? 'page' : 'location'}"`)); assert.ok(html.includes('6 solicitudes pendientes de Desafío y Farmasi')); assert.ok(html.includes('Solicitudes de acceso')); assert.ok(!html.includes('group-open:hidden')); assert.ok(!html.includes('<select')); assert.ok(!html.includes('overflow-x'))
    const grupo = navigation.ADMIN_NAVIGATION_GROUPS.find(g => g.rutas.includes(activo)); assert.equal((html.match(/<details open=""/g) ?? []).length, grupo ? 1 : 0)
    for (const href of sidebarPaths) assert.ok(html.includes(`href="${href}"`))
    for (const href of navigation.ADMIN_PROGRAM_SECTIONS) assert.ok(!html.includes(`href="${href}"`))
  }
  const Sidebar = sidebar(); const zero = renderToStaticMarkup(React.createElement(Sidebar, { datos: { ...datos, solicitudesPendientes: 0, solicitudesFarmasiPendientes: 0 } })); assert.ok(!zero.includes('solicitudes pendientes'))
  const unknown = renderToStaticMarkup(React.createElement(Sidebar, { datos: { ...datos, solicitudesPendientes: null } })); assert.ok(unknown.includes('Solicitudes pendientes de Desafío y Farmasi sin comprobar'))
})
test('marco único: encabezado, sidebar sticky y diálogo cerrado sin repetir navegación ni tocar el main', () => {
  const h = frame(), html = renderToStaticMarkup(h.render())
  assert.equal((html.match(/<header/g) ?? []).length, 1); assert.equal((html.match(/<main/g) ?? []).length, 1); assert.equal((html.match(/<aside/g) ?? []).length, 1); assert.equal((html.match(/href="\/admin\/programas"/g) ?? []).length, 1)
  assert.ok(html.includes('Contenido operativo')); assert.ok(html.includes('data-platform-role="admin"')); assert.ok(html.includes('aria-expanded="false"')); assert.ok(!html.includes('<dialog open'))
  assert.ok(html.includes('lg:sticky lg:top-[100px]')); assert.ok(html.includes('lg:max-h-[calc(100dvh-184px)]')); assert.ok(html.includes('lg:overflow-y-auto')); assert.ok(html.includes('safe-area-inset-bottom')); assert.ok(html.includes('safe-area-inset-top'))
  assert.ok(html.includes('Ir al contenido')); assert.ok(html.includes('Menú de administración')); assert.ok(html.includes('data-admin-desktop="true"'))
})
test('desktop collapse keeps all grouped destinations, accessible titles and active section marker',()=>{
 for(const route of ['/admin/programas','/admin/afiliadas/productos/whop','/admin/reto-diciembre/premios']){
  const Sidebar=sidebar(route),html=renderToStaticMarkup(React.createElement(Sidebar,{datos,compacta:true}))
  for(const href of sidebarPaths)assert.ok(html.includes('href="'+href+'"'),href)
  assert.equal((html.match(/href=/g)??[]).length,sidebarPaths.length)
  for(const item of sections.ADMIN_SECTIONS.filter(item=>sidebarPaths.includes(item.href)))assert.ok(html.includes('title="'+item.label+'"'),item.label)
  const active=navigation.seccionAdminVisible(route),link=html.match(new RegExp('<a[^>]+href="'+active+'"[^>]+>'))?.[0]
  assert.ok(link);assert.match(link,/aria-current="(?:page|location)"/);assert.match(link,/bg-\[#F4CAD8\]/);assert.match(link,/aria-label=/)
  assert.match(html,/sr-only/);assert.match(html,/6 solicitudes pendientes de Desafío y Farmasi/)
  const group=navigation.ADMIN_NAVIGATION_GROUPS.find(g=>g.rutas.includes(active))
  if(group){assert.match(html,/<details open=""/);assert.ok(html.includes('title="'+group.nombre+'"'))}
 }
})
test('desktop toggle retains state through navigation, expands back, and never compacts the mobile dialog',()=>{
 const h=frame(),toggle=tree=>by(tree,n=>n.type==='button'&&n.props['aria-controls']==='sd-admin-desktop-navigation')
 let tree=h.render();assert.equal(toggle(tree).props['aria-expanded'],true);assert.equal(toggle(tree).props.title,'Plegar menú')
 assert.match(renderToStaticMarkup(tree),/lg:grid-cols-\[264px_minmax\(0,1fr\)\]/);assert.match(renderToStaticMarkup(tree),/Plegar menú/)
 toggle(tree).props.onClick();tree=h.render();assert.equal(toggle(tree).props['aria-expanded'],false);assert.equal(toggle(tree).props.title,'Desplegar menú');assert.match(renderToStaticMarkup(tree),/lg:grid-cols-\[96px_minmax\(0,1fr\)\]/)
 assert.equal(by(tree,n=>n.props.id==='sd-admin-desktop-navigation').props.children.props.compacta,true)
 h.route('/admin/programas');tree=h.render();assert.equal(toggle(tree).props['aria-expanded'],false)
 by(tree,n=>n.type==='button'&&n.props['aria-controls']==='sd-admin-menu-dialog').props.onClick()
 tree=h.render();const mobile=by(tree,n=>typeof n.type==='function'&&typeof n.props.onNavigate==='function');assert.notEqual(mobile.props.compacta,true);assert.equal(h.open(),1)
 toggle(tree).props.onClick();tree=h.render();assert.equal(toggle(tree).props['aria-expanded'],true);assert.equal(toggle(tree).props.title,'Plegar menú')
 assert.match(renderToStaticMarkup(tree),/lg:grid-cols-\[264px_minmax\(0,1fr\)\]/)
})
test('menú móvil abre una vez, incluye las rutas operativas y cierra por enlace, ruta y escritorio', () => {
  const h = frame(); let tree = h.render(), open = by(tree, n => n.type === 'button' && n.props['aria-controls'] === 'sd-admin-menu-dialog').props.onClick
  open(); open(); assert.equal(h.open(), 1); tree = h.render(); assert.equal(by(tree, n => n.type === 'button' && n.props['aria-controls'] === 'sd-admin-menu-dialog').props['aria-expanded'], true)
  const mobile = by(tree, n => typeof n.type === 'function' && typeof n.props.onNavigate === 'function'); const html = renderToStaticMarkup(React.createElement(mobile.type, mobile.props)); for (const href of sidebarPaths) assert.ok(html.includes(`href="${href}"`))
  mobile.props.onNavigate(); assert.equal(h.close(), 1); assert.equal(by(h.render(), n => n.type === 'button' && n.props['aria-controls'] === 'sd-admin-menu-dialog').props['aria-expanded'], false)
  open(); h.route('/admin/socias'); h.render(); h.effects[0](); assert.equal(h.close(), 2)
  open(); h.render(); const cleanup = h.effects[1](); assert.equal(typeof cleanup, 'function'); h.events[0].fn(); assert.equal(h.close(), 2); h.media.matches = true; h.events[0].fn(); assert.equal(h.close(), 3); cleanup(); assert.equal(h.events[1].removed, 'change')
  const dialog = by(h.render(), n => n.type === 'dialog'); assert.equal(dialog.props.onCancel, undefined); assert.ok(by(dialog, n => n.type === 'button' && label(n) === 'Cerrar').props.autoFocus)
})
test('cerrar sesión bloquea doble clic y navega solamente tras confirmación; error se anuncia sin éxito falso', async () => {
  let resolve, calls = 0
  const h = frame({ signOut: () => { calls++; return new Promise(r => { resolve = r }) } }), button = by(h.render(), n => n.type === 'button' && label(n) === 'Cerrar sesión')
  button.props.onClick(); button.props.onClick(); assert.equal(calls, 1); assert.deepEqual(h.pushes, [])
  resolve({ error: new Error('falló') }); await new Promise(r => setImmediate(r)); assert.deepEqual(h.pushes, []); assert.ok(renderToStaticMarkup(h.render()).includes('No pudimos cerrar la sesión'))
  const ok = frame(); by(ok.render(), n => n.type === 'button' && label(n) === 'Cerrar sesión').props.onClick(); await new Promise(r => setImmediate(r)); assert.deepEqual(ok.pushes, ['/login', 'refresh'])
})
test('adaptador no duplica navegación dentro del marco; cabeceras de acciones y formularios siguen presentes', () => {
  for (const inside of [false, true]) {
    const Menu = load('src/components/AdminSectionMenu.tsx', { './AdminSidebar': { default: () => React.createElement('nav', null, '20 rutas') }, './AdminShellFrame': { useAdminShell: () => inside } }).default
    assert.equal(renderToStaticMarkup(React.createElement(Menu)).includes('20 rutas'), !inside)
  }
  const dashboard = read('src/app/admin/AdminDashboard.tsx'); assert.ok(!dashboard.includes('<aside')); assert.ok(!dashboard.includes('<header')); assert.ok(!dashboard.includes('<AdminSectionMenu')); assert.ok(dashboard.includes('aria-label="Cerrar ficha"')); assert.ok(dashboard.includes('guardarFicha'))
  for (const file of ['src/app/admin/classroom/ClassroomAdmin.tsx', 'src/app/admin/productos/ProductosAdmin.tsx', 'src/app/admin/notificaciones/NotificacionesAdmin.tsx', 'src/app/admin/configuracion/ConfiguracionAdmin.tsx']) assert.ok(!read(file).includes('data-admin-section-header'))
  for (const file of ['src/components/AdminShellFrame.tsx', 'src/components/AdminSidebar.tsx']) { const source = read(file); assert.ok(source.includes('min-h-11')); assert.ok(!source.includes('backdrop-blur')); assert.ok(!source.includes('overflow-x-auto')); assert.ok(source.includes('#E7DDD5')) }
  const header = read('src/components/AdminShellFrame.tsx'); assert.ok(header.includes('aria-haspopup="dialog"')); assert.ok(header.includes('onClose=')); assert.ok(!header.includes('preventDefault()'))
})
