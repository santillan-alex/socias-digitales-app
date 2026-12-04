/* eslint-disable @typescript-eslint/no-require-imports */
// Render sin navegador con contexto simulado; no consume reuniones ni red.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports);return m.exports}
const logic=load('src/lib/agenda.ts',{'./clase-lanzamiento':{CLASE_LANZAMIENTO:{fecha:'2026-10-13T20:05:00-03:00'}}})
const a={id:'a',titulo:'Clase A',fecha:'2026-12-01T19:30:00-03:00',enlace:'https://example.invalid/a',accion:'Entrar a la clase'}
const b={id:'b',titulo:'Clase B',fecha:'2026-12-02T19:30:00-03:00',enlace:null,accion:'Entrar a la clase'}
function render(hitos,ahora='2026-12-01T19:31:00-03:00',error=false,variante='banner'){
 const Component=load('src/app/inicio/ProximaClase.tsx',{react:{useEffect:()=>{},useState:initial=>[initial,()=>{}]},'@/lib/agenda':logic,'@/components/ArrowIcon':{default:()=>null},'./AgendaProvider':{useAgenda:()=>({hitos,error})}}).default
 return renderToStaticMarkup(React.createElement(Component,{ahoraInicial:Date.parse(ahora),variante,hrefCalendario:'/inicio#mi-calendario'}))
}
test('dos horarios: A visible como encuentro de hoy, B próximo, sin afirmar directo o duración',()=>{
 const html=render([b,a])
 assert.match(html,/aria-label="Encuentro de hoy"/);assert.match(html,/Clase A/);assert.match(html,/Horario previsto:/);assert.match(html,/href="https:\/\/example.invalid\/a"/)
 assert.match(html,/Abrir enlace del encuentro/);assert.match(html,/aria-label="Próximo encuentro: Clase B"/);assert.match(html,/Faltan/);assert.match(html,/Ver agenda completa/)
 assert.doesNotMatch(html,/en vivo|en curso|termina a las/i)
})
test('pasada medianoche ART, el encuentro de ayer deja de mostrarse; si solo A hoy, sigue visible sin contador vencido',()=>{
 const htmlTomorrow=render([a,b],'2026-12-02T00:00:00-03:00');assert.doesNotMatch(htmlTomorrow,/Clase A|example.invalid\/a/);assert.match(htmlTomorrow,/Clase B/)
 const htmlToday=render([a]);assert.match(htmlToday,/aria-label="Encuentro de hoy: Clase A"/);assert.match(htmlToday,/Horario previsto:/);assert.doesNotMatch(htmlToday,/role="timer"/)
})
test('una actualización sin A o con error no conserva enlaces viejos, y ofrece agenda para recuperarse',()=>{
 assert.doesNotMatch(render([b]),/Clase A|example.invalid\/a/)
 const html=render([a,b],undefined,true);assert.doesNotMatch(html,/Clase A|Clase B|example.invalid\/a/);assert.match(html,/No pudimos actualizar/);assert.match(html,/Ver agenda completa/)
 assert.equal(render([a,b],undefined,true,'contador'),'')
})
