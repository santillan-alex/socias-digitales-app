const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const style=read('src/app/reto-diciembre/RetoClassroom.module.css')
const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx')
const page=read('src/app/reto-diciembre/page.tsx')
const sales=read('src/components/reto/RetoVentasCliente.tsx')
const salesCSS=read('src/components/reto/RetoVentas.module.css')

test('embedded sales section follows goals inside the business tab; its own header still contains the actual refresh button',()=>{
 const goals=classroom.indexOf('<div className={styles.goals}>')
 const activity=classroom.indexOf('{ventas}',goals)
 assert.ok(goals>=0&&activity>goals)
 assert.match(classroom.slice(goals,activity),/<\/article>\}\)\}<\/div>\s*\{pedidos\}\s*$/)
 assert.match(page,/premios=\{activa&&negocio\.estado==='listo'\?<RetoPremios\/>:undefined\} ventas=\{activa\?<RetoVentasCliente mostrarResumen=\{false\} ayudaHabilitada=\{soporteRetoHabilitado\(\)\} demoEnvios=\{esCuentaDemoEnviosFlor\(usuariaId\)\|\|esCuentaDemoEnviosAlex\(usuariaId\)\} formularioClienteHabilitado=\{envioClienteLinkHabilitado\(\)\} seguimientoHabilitado=\{[^}]+\} comisionesInternas=\{[^}]+\}\/>:undefined\} ranking=\{activa\?<RetoRanking\b/)
 assert.match(sales,/<section className=\{s\.root\} aria-label="Mis ventas del Reto"><div className=\{s\.heading\}><div><h2>Mis ventas<\/h2><\/div><button type="button"[^\n]+onClick=\{\(\)=>\{setLoading\(true\);void load\(\);void envios\.actualizar\(\);setRefreshComisiones\(n=>n\+1\)\}\} disabled=\{loading\|\|envios\.ocupado\}>Actualizar<\/button>/)
 assert.match(salesCSS,/\.heading\{[^}]*gap:16px;[^}]*align-items:center;flex-wrap:wrap/)
 assert.match(salesCSS,/\.button,\.root summary,\.proof\{min-height:44px;/)
})

test('embedded sales keeps responsive spacing inside its independently mounted panel',()=>{
 const rule=style.match(/\.goals~section\[aria-label="Mis ventas del Reto"\]\{margin-top:clamp\((\d+)px,(\d+)vw,(\d+)px\)\}/)
 assert.ok(rule)
 const [minimum,relative,maximum]=rule.slice(1).map(Number)
 assert.equal(minimum,24);assert.equal(maximum,32)
 for(const viewport of [320,360,390,430,768,1024,1440]){
  const gap=Math.min(maximum,Math.max(minimum,relative*viewport/100))
  assert.ok(gap>=24&&gap<=32,`gap ${gap}px at ${viewport}px`)
 }
 // No additional margin on every sales, ranking, admin panel, or goal card.
 assert.equal((style.match(/section\[aria-label="Mis ventas del Reto"\]/g)||[]).length,1)
})
