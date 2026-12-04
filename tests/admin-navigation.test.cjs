/* eslint-disable @typescript-eslint/no-require-imports */
// SSR y eventos aislados. La aceptación de foco real/viewport corresponde al navegador.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), React = require('react'), { renderToStaticMarkup } = require('react-dom/server')
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
function load(file, deps = {}, env = {}) { const m = { exports: {} }; new Function('require', 'module', 'exports', 'window', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText)(n => n in deps ? deps[n] : require(n), m, m.exports, env.window); return m.exports }
const sections = load('src/lib/admin-sections.ts'), navigation = load('src/lib/admin-navigation.ts', { './admin-sections': sections }), datos = { nombre: 'Flor', solicitudesPendientes: 4, solicitudesFarmasiPendientes: 2 }
const Link = ({ prefetch, children, ...p }) => { void prefetch; return React.createElement('a', p, children) }
const avisos={useAdminConsultasAvisos:()=>({resumen:null,desactualizada:false}),CantidadConsultasAdmin:()=>null,AdminConsultasAvisosProvider:({children})=>children,AlertaConsultasAdmin:()=>null,CampanaConsultasAdmin:()=>null}
const icon = { default: () => React.createElement('span', { 'data-icon': true, 'aria-hidden': true }) }
function sidebar(ruta = '/admin', react = React, contexto = avisos) { return load('src/components/AdminSidebar.tsx', { react, 'next/link': { default: Link }, 'next/navigation': { usePathname: () => ruta }, './NavigationIcon': icon, './soporte/AdminConsultasAvisos':contexto, '@/lib/admin-sections': sections, '@/lib/admin-navigation': navigation }).default }
function nodes(node) { if (!node || typeof node !== 'object') return []; return [node, ...React.Children.toArray(node.props?.children).flatMap(nodes)] }
function by(tree, pred) { const node = nodes(tree).find(pred); assert.ok(node, 'Control esperado ausente'); return node }
const label = n => React.Children.toArray(n.props.children).filter(c => typeof c === 'string').join('')
function frame(options = {}) {
  const states = [], refs = [], effects = [], events = [], pushes = []; const media = { matches: false, addEventListener: (e, fn) => events.push({ e, fn }), removeEventListener: (e, fn) => events.push({ removed: e, fn }) }; let si = 0, ri = 0, pathname = '/admin'
  const hooks = { ...React, useState(v) { const i = si++; if (!(i in states)) states[i] = typeof v === 'function' ? v() : v; return [states[i], n => { states[i] = typeof n === 'function' ? n(states[i]) : n }] }, useRef(v) { const i = ri++; return refs[i] ??= { current: v } }, useEffect(fn) { effects.push(fn) } }
  const Sidebar = sidebar('/admin/afiliadas/accesos')
  const api = load('src/components/AdminShellFrame.tsx', { react: hooks, 'next/link': { default: Link }, 'next/image': { default: props => React.createElement('img', props) }, 'next/navigation': { usePathname: () => pathname, useRouter: () => ({ push: p => pushes.push(p), refresh: () => pushes.push('refresh') }) }, '@/lib/supabase/client': { createClient: () => ({ auth: { signOut: options.signOut ?? (async () => ({ error: null })) } }) }, './AdminSidebar': { default: Sidebar }, './soporte/AdminConsultasAvisos':avisos }, { window: { matchMedia: () => media } })
  const render = () => { si = 0; ri = 0; effects.length = 0; return api.default({ datos, children: React.createElement('main', null, 'Contenido operativo') }) }
  const tree = render(), dialog = by(tree, n => n.type === 'dialog'); let opened = 0, closed = 0
  dialog.props.ref.current = { open: false, showModal() { this.open = true; opened++ }, close() { this.open = false; closed++; dialog.props.onClose() } }
  return { api, render, refs, effects, events, pushes, media, open: () => opened, close: () => closed, route: p => { pathname = p } }
}
const sidebarPaths = [...navigation.ADMIN_NAVIGATION_MAIN, ...navigation.ADMIN_NAVIGATION_GROUPS.flatMap(g => g.rutas)]
test('todas las rutas se conservan exactamente una vez y las tareas comerciales y solicitudes se concentran en grupos distintos', () => {
  const all = [...sidebarPaths, ...navigation.ADMIN_PROGRAM_SECTIONS]
  assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), sections.ADMIN_SECTIONS.map(s => s.href).sort())
  assert.deepEqual(navigation.ADMIN_NAVIGATION_MAIN,['/admin','/admin/agenda','/admin/notificaciones']); assert.equal(navigation.ADMIN_NAVIGATION_GROUPS.length,5)
  assert.deepEqual(navigation.ADMIN_NAVIGATION_GROUPS.map(g=>g.id),['alumnas','programas','comercial','formacion','herramientas'])
  assert.deepEqual(navigation.ADMIN_NAVIGATION_GROUPS[0],{id:'alumnas',nombre:'Alumnas y solicitudes',rutas:['/admin/alumnas','/admin/solicitudes','/admin/whop-single-code','/admin/modulos-accesos']})
  assert.deepEqual(navigation.ADMIN_NAVIGATION_GROUPS[1],{id:'programas',nombre:'Programas',rutas:['/admin/programas','/admin/socias','/admin/desafio','/admin/invitar','/admin/reto-diciembre']})
  assert.deepEqual(navigation.ADMIN_NAVIGATION_GROUPS[2],{id:'comercial',nombre:'Ventas y catálogo',rutas:['/admin/pedidos','/admin/reto-diciembre/ventas','/admin/reto-catalogo','/admin/afiliadas/productos/whop','/admin/catalogos-personales','/admin/afiliadas','/admin/productos','/admin/afiliadas/productos']})
  for (const [ruta, esperado] of [['/admin', '/admin'], ['/admin/?x=1', '/admin'], ['/admin/programas','/admin/programas'], ['/admin/afiliadas/accesos?x=1', '/admin/afiliadas'], ['/admin/afiliadas/productos', '/admin/afiliadas/productos'], ['/admin/afiliadas/productos/whop', '/admin/afiliadas/productos/whop'], ['/admin/catalogos-personales', '/admin/catalogos-personales'], ['/admin/pedidos','/admin/pedidos'], ['/admin/alumnas?tipo=socia', '/admin/alumnas'], ['/admin/alumnas/', '/admin/alumnas'], ['/admin/alumnas-ajenas', null], ['/admin/classroom/editar/', '/admin/classroom'], ['/admin/checklist', '/admin/checklist'], ['/admin/reto-catalogo', '/admin/reto-catalogo'], ['/admin/modulos-accesos','/admin/modulos-accesos'], ['/admin/afiliadas-ajeno', null], ['/inicio', null], ['/administracion', null]]) assert.equal(navigation.seccionAdminActiva(ruta), esperado)
  for (const ruta of navigation.ADMIN_PROGRAM_SECTIONS) assert.equal(navigation.seccionAdminVisible(ruta), '/admin/reto-diciembre')
  assert.equal(navigation.seccionAdminVisible('/admin/reto-diciembre/ventas'), '/admin/reto-diciembre/ventas')
})
test('Alumnas y solicitudes: primer desplegable, cuenta visible plegada y destinos exactos con estado activo', () => {
  assert.deepEqual(sections.ADMIN_SECTIONS[0], { href: '/admin', label: 'Vista general', icon: 'inicio' })
  const Sidebar=sidebar('/admin/alumnas'),tree=Sidebar({datos}),groups=nodes(tree).filter(n=>n.type==='details'),html=renderToStaticMarkup(React.createElement(Sidebar,{datos}));assert.equal(groups.length,5);assert.equal(groups[0].props.open,true);assert.equal(groups.slice(1).some(g=>g.props.open),false)
  assert.ok(html.includes('href="/admin/alumnas" aria-current="page"'));assert.ok(html.indexOf('href="/admin/alumnas"')<html.indexOf('href="/admin/programas"'))
  assert.ok(html.indexOf('Vista general')<html.indexOf('Alumnas y solicitudes'));assert.ok(html.indexOf('Alumnas y solicitudes')<html.indexOf('>Programas<'));assert.ok(html.indexOf('>Programas<')<html.indexOf('Ventas y catálogo'));assert.ok(html.indexOf('Ventas y catálogo')<html.indexOf('>Calendario<'))
  for(const route of ['/admin/alumnas','/admin/solicitudes','/admin/whop-single-code','/admin/modulos-accesos']){
   const groups=nodes(sidebar(route)({datos})).filter(n=>n.type==='details');assert.equal(groups[0].props.open,true);assert.equal(groups.slice(1).some(g=>g.props.open),false)
   assert.match(groups[0].props.children[0].props.className,/bg-\[#F4CAD8\]/)
  }
  const closed=renderToStaticMarkup(React.createElement(sidebar('/admin/pedidos'),{datos}));assert.match(closed,/aria-label="6 solicitudes pendientes de Desafío y Farmasi"[^>]+group-open:hidden/)
  assert.equal(navigation.seccionAdminActiva('/admin/afiliadas/accesos'),'/admin/afiliadas');assert.equal(navigation.seccionAdminActiva('/admin'),'/admin')
})
test('Programas has exactly one native foldable group and five real destinations; it opens on program routes',()=>{
 const paths=['/admin/programas','/admin/socias','/admin/desafio','/admin/invitar','/admin/reto-diciembre'],labels=['Vista de programas','Socias Digitales','Desafío Socias','Farmasi','Reto Diciembre']
 for(const route of [...paths,'/admin/reto-diciembre/encuesta','/admin/reto-diciembre/premios','/admin/alumnas']){
  const Sidebar=sidebar(route),tree=Sidebar({datos}),groups=nodes(tree).filter(n=>n.type==='details')
  assert.equal(groups.length,5)
  const program=groups[1],summary=program.props.children[0],children=nodes(program).filter(n=>n.props?.item).map(n=>n.props.item)
  assert.equal(summary.type,'summary');assert.ok(!summary.props.onClick);assert.match(summary.props.className,/cursor-pointer/)
  assert.deepEqual(children.map(n=>n.href),paths);assert.deepEqual(children.map(n=>n.label),labels)
  const active=route!=='/admin/alumnas';assert.equal(program.props.open,active)
  assert.equal(groups.filter((g,i)=>i!==1).some(g=>g.props.open),route==='/admin/alumnas')
  const h=renderToStaticMarkup(React.createElement(Sidebar,{datos}))
  assert.ok(h.indexOf('Vista general')<h.indexOf('Todas las alumnas'));assert.ok(h.indexOf('Todas las alumnas')<h.indexOf('>Programas<'))
  const selected=navigation.seccionAdminVisible(route),href=navigation.destinoSeccionAdmin(selected)
  assert.ok(h.includes('href="'+href+'" aria-current="'+(route===selected?'page':'location')+'"'))
 }
 assert.ok(read('src/app/admin/invitar/FarmasiSolicitudes.tsx').includes('id="solicitudes-farmasi"'));assert.equal(navigation.destinoSeccionAdmin('/admin/invitar'),'/admin/invitar#solicitudes-farmasi')
 const details=route=>nodes(sidebar(route)({datos})).filter(n=>n.type==='details')
 assert.equal(details('/admin/socias')[1].key,details('/admin/socias')[1].key)
 assert.notEqual(details('/admin/socias')[1].key,details('/admin/desafio')[1].key)
 assert.deepEqual(details('/admin/socias').filter((n,i)=>i!==1).map(n=>n.key),details('/admin/desafio').filter((n,i)=>i!==1).map(n=>n.key))
 const comercio=details('/admin/pedidos');assert.equal(comercio[2].props.open,true);assert.equal(comercio[1].props.open,false);assert.notEqual(comercio[2].key,details('/admin/reto-diciembre/ventas')[2].key)
})
test('sidebar conserva los destinos operativos, icono de grupo, estado único y aviso de solicitudes sin imputar Reto', () => {
  for (const s of sections.ADMIN_SECTIONS) {
    const Sidebar = sidebar(s.href), html = renderToStaticMarkup(React.createElement(Sidebar, { datos })), activo = navigation.seccionAdminVisible(s.href)
    assert.equal((html.match(/href=/g) ?? []).length, sidebarPaths.length); assert.equal((html.match(/data-icon=/g) ?? []).length, sidebarPaths.length + navigation.ADMIN_NAVIGATION_GROUPS.length); assert.equal((html.match(/aria-current="(?:page|location)"/g) ?? []).length, 1)
    assert.ok(html.includes(`href="${navigation.destinoSeccionAdmin(activo)}" aria-current="${activo === s.href ? 'page' : 'location'}"`)); assert.ok(html.includes('6 solicitudes pendientes de Desafío y Farmasi')); assert.ok(html.includes('Solicitudes de acceso')); assert.equal((html.match(/group-open:hidden/g)??[]).length,1); assert.ok(!html.includes('<select')); assert.ok(!html.includes('overflow-x'))
    const grupo = navigation.ADMIN_NAVIGATION_GROUPS.find(g => g.rutas.includes(activo)); assert.equal((html.match(/<details open=""/g) ?? []).length, grupo ? 1 : 0)
    for (const href of sidebarPaths) assert.ok(html.includes(`href="${navigation.destinoSeccionAdmin(href)}"`))
    for (const href of navigation.ADMIN_PROGRAM_SECTIONS) assert.ok(!html.includes(`href="${href}"`))
  }
  const Sidebar = sidebar(); const zero = renderToStaticMarkup(React.createElement(Sidebar, { datos: { ...datos, solicitudesPendientes: 0, solicitudesFarmasiPendientes: 0 } })); assert.ok(!zero.includes('solicitudes pendientes'))
  const unknown = renderToStaticMarkup(React.createElement(Sidebar, { datos: { ...datos, solicitudesPendientes: null } })); assert.ok(unknown.includes('Solicitudes pendientes de Desafío y Farmasi sin comprobar'))
})
test('marco único: encabezado, sidebar sticky y diálogo cerrado sin repetir navegación ni tocar el main', () => {
  const h = frame(), html = renderToStaticMarkup(h.render())
  assert.equal((html.match(/<header/g) ?? []).length, 1); assert.equal((html.match(/<main/g) ?? []).length, 1); assert.equal((html.match(/<aside/g) ?? []).length, 1); assert.equal((html.match(/href="\/admin\/programas"/g) ?? []).length, 1)
  assert.ok(html.includes('Contenido operativo')); assert.ok(html.includes('data-platform-role="admin"')); assert.ok(html.includes('aria-expanded="false"')); assert.ok(!html.includes('<dialog open'))
  assert.match(html,/lg:grid-cols-\[264px_minmax\(0,1fr\)\]/);assert.doesNotMatch(html,/Plegar menú|Desplegar menú|lg:grid-cols-\[96px/);assert.ok(html.includes('lg:sticky lg:top-[100px]')); assert.ok(html.includes('lg:max-h-[calc(100dvh-124px)]')); assert.ok(html.includes('lg:overflow-y-auto')); assert.ok(html.includes('safe-area-inset-bottom')); assert.ok(html.includes('safe-area-inset-top'))
  assert.ok(html.includes('Ir al contenido')); assert.ok(html.includes('Menú de administración')); assert.ok(html.includes('data-admin-desktop="true"'))
})
test('menú móvil abre una vez, incluye las rutas operativas y cierra por enlace, ruta y escritorio', () => {
  const h = frame(); let tree = h.render(), open = by(tree, n => n.type === 'button' && n.props['aria-controls'] === 'sd-admin-menu-dialog').props.onClick
  open(); open(); assert.equal(h.open(), 1); tree = h.render(); assert.equal(by(tree, n => n.type === 'button' && n.props['aria-controls']).props['aria-expanded'], true)
  const mobile = by(tree, n => typeof n.type === 'function' && typeof n.props.onNavigate === 'function'); const html = renderToStaticMarkup(React.createElement(mobile.type, mobile.props)); for (const href of sidebarPaths) assert.ok(html.includes(`href="${navigation.destinoSeccionAdmin(href)}"`))
  mobile.props.onNavigate(); assert.equal(h.close(), 1); assert.equal(by(h.render(), n => n.type === 'button' && n.props['aria-controls']).props['aria-expanded'], false)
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

test('Vista general, Calendario y Notificaciones tienen límites y tratamiento raíz idénticos, sin flechas falsas',()=>{
 const html=renderToStaticMarkup(React.createElement(sidebar('/admin/reto-diciembre/ventas'),{datos}))
 for(const ruta of ['/admin','/admin/agenda','/admin/notificaciones']){
  const inicio=html.indexOf(`data-admin-nav-root="${ruta}"`),fin=html.indexOf('</div>',inicio),bloque=html.slice(inicio,fin)
  assert.ok(inicio>=0); assert.match(bloque,/border-t border-\[#E7DDD5\] pt-2/); assert.match(bloque,/data-admin-nav-level="root"/)
  assert.match(bloque,/min-h-11.*px-3.*py-3 text-\[13px\] font-semibold leading-5/); assert.doesNotMatch(bloque,/group-open:rotate-180|<summary/)
 }
 assert.equal((html.match(/data-admin-nav-level="root"/g)||[]).length,8)
 assert.equal((html.match(/group-open:rotate-180/g)||[]).length,5)
 assert.match(html,/data-admin-nav-root="comercial"[^>]*>.*?<\/details><div data-admin-nav-root="\/admin\/agenda"/s)
 assert.doesNotMatch(html,/href="\/admin\/notificaciones\/consultas"/)
})
test('Notificaciones sólo despliega dos rutas reales bajo el gate de consultas, con selección y badge preservados',()=>{
 const contexto={...avisos,useAdminConsultasAvisos:()=>({habilitada:true,resumen:{mensajesSinLeer:3},desactualizada:true}),CantidadConsultasAdmin:({cantidad,desactualizada})=>React.createElement('span',{'data-badge':cantidad,'data-stale':desactualizada},cantidad)}
 for(const ruta of ['/admin','/admin/agenda','/admin/notificaciones','/admin/notificaciones/consultas','/admin/notificaciones/consultas/']){
  const Sidebar=sidebar(ruta,React,contexto),tree=Sidebar({datos}),group=nodes(tree).find(n=>n.type==='details'&&n.props['data-admin-nav-root']==='notificaciones'),html=renderToStaticMarkup(React.createElement(Sidebar,{datos}));assert.ok(group)
  assert.equal(group.props.open,ruta.startsWith('/admin/notificaciones')); assert.equal(nodes(tree).filter(n=>n.type==='details').length,6)
  assert.equal((html.match(/href="\/admin\/notificaciones"/g)||[]).length,1);assert.equal((html.match(/href="\/admin\/notificaciones\/consultas"/g)||[]).length,1)
  assert.match(html,/href="\/admin\/notificaciones"[^>]*data-admin-nav-level="child"[^>]*>.*?Avisos<\/span>/s)
  assert.match(html,/href="\/admin\/notificaciones\/consultas"[^>]*data-admin-nav-level="child"[^>]*>.*?Consultas privadas<\/span>/s)
  assert.equal((html.match(/data-badge="3" data-stale="true"/g)||[]).length,2); assert.match(html,/group-open:hidden"><span data-badge="3"/)
  assert.equal((html.match(/aria-current="(?:page|location)"/g)||[]).length,1)
  if(ruta.startsWith('/admin/notificaciones'))assert.ok(html.includes('href="'+ruta.replace(/\/$/,'')+'" aria-current="page"'))
  assert.equal(group.props.children[0].props['data-admin-nav-level'],'root')
 }
})
