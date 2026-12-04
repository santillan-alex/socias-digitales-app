/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
test('editorial masthead preserves functional controls, approved real image and Academy palette without ornaments',()=>{
 const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx'),css=read('src/app/reto-diciembre/RetoClassroom.module.css'),start=css.indexOf('/* Mi negocio — editorial Academy'),end=css.indexOf('/* Módulos reales del Reto:',start),panel=css.slice(start,end)
 assert.ok(start>=0&&end>start);assert.match(panel,/\.businessGreeting\{[^}]*background:#fffdfa/);assert.match(panel,/\.businessGreeting h2\{[^}]*font-family:var\(--font-playfair\)[^}]*font-weight:500/);assert.match(panel,/\.businessGreeting \.eyebrow\{[^}]*text-transform:uppercase;letter-spacing:\.12em;font-weight:500/);assert.match(panel,/\.business \.toolCard\{[^}]*text-decoration:none/);assert.match(panel,/\.business \.toolCard:focus-visible\{[^}]*outline:/)
 assert.doesNotMatch(panel,/gradient|text-shadow|emblemStar|glow|✳|✦|✧/);assert.doesNotMatch(classroom.slice(classroom.indexOf('const negocioPanel=')),/businessEmblem|emblemStar|El próximo nivel|✳|✦|✧/)
 assert.match(classroom,/mensajeDiario\?\.mensaje&&<p>\{mensajeDiario.mensaje\}<\/p>/);assert.match(classroom,/RetoMensajeDiarioRefresh fecha=\{mensajeDiario.fecha\} saludo=\{mensajeDiario.saludo\}/);assert.match(classroom,/Premios del Reto/);assert.match(classroom,/fotoPortada\.src[^>]*className=\{styles.businessPortraitImage\}/);assert.match(classroom,/RetoAvatarNegocio avatar=\{avatar\} nombre=\{nombrePropio\}/);assert.match(classroom,/segundaFoto\.src/);assert.match(classroom,/fechaPortada=mensajeDiario\?\.fecha/);assert.match(classroom,/proxima\?'Próximo premio'/);assert.match(panel,/\.business \.goalUpcoming\{[^}]*border-color:#294a38/)
 assert.match(classroom,/RetoCopiarCatalogo ruta=\{catalogo\}/);assert.match(classroom,/href="https:\/\/www.andreani.com\/\?tab=cotizar-envio"/);assert.match(classroom,/<RetoRedes\/>/)
 assert.match(css,/\.dashboard\{[^}]*--reto-wine:#701f32/,'Other tabs unchanged')
})
test('editorial ledger uses asymmetric hero, real chart observations and complete mobile stack',()=>{
 const tsx=read('src/components/reto/RetoNegocioDashboard.tsx'),css=read('src/components/reto/RetoNegocioDashboard.module.css')
 assert.match(tsx,/<h3>Resumen<\/h3>/);assert.match(tsx,/<h3>Evolución de ventas<\/h3>/);assert.match(tsx,/<h3>Objetivo mensual<\/h3>/)
 assert.doesNotMatch(tsx,/Tu avance, en movimiento|Tu rendimiento|Tu meta personal|✳|stroke="#C1849D"/)
 assert.match(tsx,/className=\{`\$\{s.chartBar\}[^>]*fill="#E6A8BC" fillOpacity=".88"/);assert.match(tsx,/comisiones.map[\s\S]*?stroke="#294A38" strokeWidth="2.2"/);assert.match(tsx,/p.cy===null/);assert.match(tsx,/p.d.comisionUSD>0/)
 assert.match(css,/\.grossTile\{[^}]*grid-row:1\/3[^}]*background:#294a38/);assert.match(css,/\.commissionTile\{background:#f4cad8/);assert.match(css,/\.pointsTile\{background:#eaf1e8/);assert.match(css,/\.metricTop\{[^}]*font-size:13px;[^}]*font-weight:500/);assert.match(css,/font-family:var\(--font-poppins\),Arial,sans-serif;font-weight:700/)
 assert.match(css,/\.metricGrid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(css,/\.analyticsGrid\{grid-template-columns:minmax\(0,1fr\)/);assert.match(css,/@media\(max-width:360px\)\{[^\n]*\.chartGraph text\{font-size:20px\}/);assert.doesNotMatch(css,/gradient|pointsTile::after|goalGlow|chartRise|overflow-x\s*:\s*hidden/)
})
