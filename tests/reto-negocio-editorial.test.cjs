/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
test('refinement preserves layout and functional controls, uses neutral Academy palette and removes cosmetic ornaments',()=>{
 const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx'),css=read('src/app/reto-diciembre/RetoClassroom.module.css'),start=css.indexOf('/* Mi negocio — the original layout'),end=css.indexOf('/* Módulos reales del Reto:',start),panel=css.slice(start,end)
 assert.ok(start>=0&&end>start);assert.match(panel,/\.businessGreeting\{[^}]*background:#fbf0f3/);assert.match(panel,/\.businessGreeting h2\{[^}]*font-family:var\(--font-playfair\)[^}]*font-weight:500/);assert.match(panel,/\.businessGreeting \.eyebrow\{[^}]*text-transform:none;letter-spacing:0;font-weight:500/);assert.match(panel,/\.business \.toolCard\{[^}]*text-decoration:none/);assert.match(panel,/\.business \.toolCard:focus-visible\{[^}]*outline:/)
 assert.doesNotMatch(panel,/gradient|text-shadow|emblemStar|glow|✳|✦|✧/);assert.doesNotMatch(classroom.slice(classroom.indexOf('const negocioPanel=')),/businessEmblem|emblemStar|El próximo nivel|✳|✦|✧/)
 assert.match(classroom,/mensajeDiario\?\.mensaje&&<p>\{mensajeDiario.mensaje\}<\/p>/);assert.match(classroom,/RetoMensajeDiarioRefresh fecha=\{mensajeDiario.fecha\} saludo=\{mensajeDiario.saludo\}/);assert.match(classroom,/Premios del Reto/)
 assert.match(classroom,/RetoCopiarCatalogo ruta=\{catalogo\}/);assert.match(classroom,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio"/);assert.match(classroom,/<RetoRedes\/>/)
 assert.match(css,/\.dashboard\{[^}]*--reto-wine:#701f32/,'Other tabs unchanged')
})
test('quiet chart displays the actual blush bars and only commission line; no duplicated facturación trace, unreadable ticks or forced motion',()=>{
 const tsx=read('src/components/reto/RetoNegocioDashboard.tsx'),css=read('src/components/reto/RetoNegocioDashboard.module.css')
 assert.match(tsx,/<h3>Resumen<\/h3>/);assert.match(tsx,/<h3>Evolución de ventas<\/h3>/);assert.match(tsx,/<h3>Objetivo mensual<\/h3>/)
 assert.doesNotMatch(tsx,/Tu avance, en movimiento|Tu rendimiento|Tu meta personal|✳|stroke="#C1849D"/)
 assert.match(tsx,/className=\{s.chartBar\}[^>]*fill="#F4CAD8" fillOpacity=".85"/);assert.match(tsx,/comisiones.map[\s\S]*?stroke="#527461" strokeWidth="1.8"/);assert.match(tsx,/p.cy===null/);assert.match(tsx,/p.d.comisionUSD>0/)
 assert.match(css,/\.grossTile\{background:#fbf0f3/);assert.match(css,/\.commissionTile\{background:#f1f5ef/);assert.match(css,/\.pointsTile\{background:#fffdfa/);assert.match(css,/\.metricTop\{[^}]*font-size:12px;[^}]*font-weight:500/);assert.match(css,/font-family:var\(--font-poppins\),Arial,sans-serif;font-weight:600/)
 assert.match(css,/\.metricGrid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(css,/\.analyticsGrid\{grid-template-columns:minmax\(0,1fr\)/);assert.match(css,/@media\(max-width:360px\)\{\.chartGraph text\{font-size:17px\}/);assert.doesNotMatch(css,/gradient|pointsTile::after|goalGlow|chartRise|overflow-x\s*:\s*hidden/)
})
