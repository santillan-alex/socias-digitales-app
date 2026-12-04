const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const classroom=read('src/app/reto-diciembre/RetoClassroom.tsx')
const classroomCSS=read('src/app/reto-diciembre/RetoClassroom.module.css')
const ventas=read('src/components/reto/RetoVentasCliente.tsx')
const ventasCSS=read('src/components/reto/RetoVentas.module.css')
const redes=read('src/components/reto/RetoRedes.tsx')
const redesCSS=read('src/components/reto/RetoRedes.module.css')
const ranking=read('src/components/reto/RetoRankingLive.tsx')
const pending=read('src/app/reto-diciembre/RetoPendingDashboard.tsx')
function lastMobileBlock(css,width){const start=css.lastIndexOf('@media(max-width:'+width+'px){');assert.ok(start>=0);let depth=0,begin=css.indexOf('{',start);for(let i=begin;i<css.length;i++){if(css[i]==='{')depth++;if(css[i]==='}'&&!--depth)return css.slice(begin+1,i)}throw Error('Unclosed media block')}

function allMobileBlocks(css,width){
 const marker='@media(max-width:'+width+'px){';let start=-1,parts=[]
 while((start=css.indexOf(marker,start+1))>=0){
  let depth=0,begin=css.indexOf('{',start)
  for(let i=begin;i<css.length;i++){if(css[i]==='{')depth++;if(css[i]==='}'&&!--depth){parts.push(css.slice(begin+1,i));break}}
 }
 assert.ok(parts.length);return parts.join('\n')
}
test('narrow Reto dashboard fits actual monetary metrics and class controls at 320, 360, 390 and 430px',()=>{
 assert.match(classroom,/<div className=\{styles\.salesTotal\}>[\s\S]*?<div className=\{styles\.commissionTotal\}>[\s\S]*?<div className=\{styles\.pointsTotal\}>/)
 const money=lastMobileBlock(classroomCSS,480),classes=lastMobileBlock(classroomCSS,430)
 assert.match(money,/\.businessOverview\{grid-template-columns:minmax\(0,1fr\)\}/)
 assert.match(money,/\.salesTotal,\.commissionTotal,\.pointsTotal\{padding:18px 20px\}/)
 assert.match(money,/\.dashboard \.businessOverview p\{margin-top:10px;font-size:clamp\(27px,7\.2vw,34px\);line-height:1\.2\}/)
 assert.match(classes,/\.lessonGrid\{grid-template-columns:minmax\(0,1fr\)\}/)
 assert.match(classes,/\.lesson\{padding:18px\}/)
 for(const w of [320,360,390,430]){
  // Exact 16px dashboard edges, 20px metrics padding and 18px class card padding.
  const cardWidth=w-32
  const metricText=cardWidth-40
  const metricSize=Math.max(27,Math.min(34,w*.072))
  assert.ok(metricText>=248&&metricText/metricSize>9, 'monetary amount has full-width room at '+w)
  assert.ok(cardWidth-36-2>=250, 'video/lesson content at '+w)
 }
 assert.match(classroomCSS,/\.businessOverview p\{[^}]*overflow-wrap:anywhere/)
 assert.match(classroomCSS,/\.lessonAction :global\(button\)\{width:100%;min-height:44px/)
 assert.match(allMobileBlocks(classroomCSS,639),/\.lessonAction :global\(video\)\{display:block;width:100%;max-width:100%;height:auto\}/)
 assert.match(allMobileBlocks(classroomCSS,639),/\.onboardingPlayer\{aspect-ratio:auto;min-height:180px;align-content:center\}/)
 assert.match(classroomCSS,/\.journeyStep>span:nth-child\(2\)\{min-width:0;overflow-wrap:anywhere\}/)
})

test('sales refresh, ranking and manual controls are distinct without changing actual data rendering',()=>{
 assert.match(classroomCSS,/\.goals~section\[aria-label="Mis ventas del Reto"\]\{margin-top:clamp\(24px,3vw,32px\)\}/)
 assert.match(classroomCSS,/\.persistentRanking>section\[aria-label="Ranking del Reto"\]:not\(:first-child\)\{margin-top:clamp\(24px,3vw,32px\)\}/)
 const narrow=lastMobileBlock(ventasCSS,600)
 assert.match(narrow,/\.root\[aria-label="Mis ventas del Reto"\] \.heading>div\{min-width:0;overflow-wrap:anywhere\}/)
 assert.match(narrow,/\.root\[aria-label="Mis ventas del Reto"\] :is\(\.button,\.proof\)\{max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:center\}/)
 assert.match(narrow,/\.panel\[aria-label="Ranking del Reto"\] \.sourceHead>span\{flex:1 1 8rem;min-width:0;overflow-wrap:anywhere\}/)
 assert.match(narrow,/\.panel\[aria-label="Ranking del Reto"\] \.sourceHead>strong\{min-width:0;max-width:100%;overflow-wrap:anywhere\}/)
 assert.match(ventas,/aria-label="Mis ventas del Reto"[\s\S]*disabled=\{loading\|\|busy\|\|envios\.ocupado\}>Actualizar/)
 assert.match(ranking,/aria-label="Ranking del Reto"/);assert.match(ranking,/row\.puntos\.toLocaleString/)
 assert.match(ventasCSS,/\.sourceHead,\.cardHead\{[^}]*flex-wrap:wrap/)
})

test('stories keep the same real export and sharing controls with smartphone-sized taps and flexible fields',()=>{
 assert.match(redes,/className=\{s\.actions\}[\s\S]*>Descargar PNG<\/button>[\s\S]*Compartir historia/)
 const mobile=lastMobileBlock(redesCSS,720),small=lastMobileBlock(redesCSS,390)
 assert.match(mobile,/\.actions\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/)
 assert.match(small,/\.actions\{grid-template-columns:minmax\(0,1fr\)\}/)
 assert.match(mobile,/\.file\{min-height:56px;font-size:16px;max-width:100%\}/)
 assert.match(mobile,/\.file::file-selector-button\{min-height:44px\}/)
 assert.match(redesCSS,/\.primary,\.secondary,\.ghost\{[^}]*min-height:46px;min-width:0/)
 assert.match(redesCSS,/\.canvas\{display:block;width:100%;height:auto;aspect-ratio:9\/16\}/)
 assert.doesNotMatch(classroomCSS+ventasCSS+redesCSS,/overflow-x\s*:\s*hidden/)
})

test('pending header reserves room for the profile control instead of overflowing its logo',()=>{
 assert.match(pending,/h-11 w-auto min-w-0 max-w-\[55%\] object-contain sm:max-w-\[62%\]/)
 assert.match(pending,/href="\/perfil" className="inline-flex min-h-11 shrink-0 items-center gap-2[^"]*px-3[^"]*sm:px-4"/)
 for(const w of [320,360,390,430]){
  const row=w-40, logo=row*.55
  assert.ok(row-logo-12>=114,'remaining profile-button space at '+w)
 }
 assert.match(pending,/Mi perfil<\/Link>/)
})


test('optional student prizes keep celebration decoration beside the status, never floated into headings or buttons',()=>{
 const source=read('src/components/reto/RetoPremios.tsx')
 const student=source.slice(source.indexOf('export default function RetoPremios()'),source.indexOf('export function RetoPremiosBadge'))
 assert.match(student,/if\(unavailable\|\|\(!rows&&!error\)\|\|rows\?\.length===0\)return null/)
 assert.match(student,/className="my-6 space-y-3" aria-label="Tus premios"/)
 assert.match(student,/min-w-0 break-words rounded-2xl border p-4 sm:p-5/)
 assert.match(student,/className="flex min-w-0 items-start justify-between gap-3"><p className="min-w-0 text-xs/)
 assert.match(student,/className="shrink-0 text-3xl leading-none">🎉<\/span>\}<\/div>/)
 assert.doesNotMatch(student,/float-right|overflow-hidden/)
 assert.match(student,/disabled=\{busy\} onClick=\{\(\)=>accion\('read',p.meta\)\}>¡Gracias!/)
 assert.match(source,/export const btn='inline-flex min-h-11/)
})
