/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const file = path.join(__dirname, '../src/lib/ranking-pilot.ts')
const m = { exports: {} }
new Function('module', 'exports', ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports)
const {netMinorFromDecimal,pointsForNetAmount,addApproval,addReversal,rankingPoints,rankingPilotAllowed} = m.exports
const policy = {version:'propuesta-1',pointsPerUsdHundredths:100,arsPolicy:'not_scored'}
const proof = {id:'prueba',ownerId:'socia',netMinor:12345,currency:'USD',status:'approved'}
test('pilot is off by default and explicitly limited',()=>{assert.equal(rankingPilotAllowed(undefined,'socia','socia',false),false);assert.equal(rankingPilotAllowed('true','','socia',false),false);assert.equal(rankingPilotAllowed('true',' otra, socia ','socia',false),true);assert.equal(rankingPilotAllowed('true','','flor',true),true)})
test('1 USD net equals one point with exact cents and no automatic ARS conversion',()=>{assert.equal(netMinorFromDecimal('123,45'),12345);assert.equal(pointsForNetAmount(policy,12345,'USD'),12345);assert.equal(pointsForNetAmount(policy,12345,'ARS'),null);assert.equal(pointsForNetAmount({...policy,pointsPerUsdHundredths:250},101,'USD'),252);for(const v of ['0','12,345','-10','1e3',''])assert.equal(netMinorFromDecimal(v),null)})
test('only independently approved evidence adds one ledger entry; pending/rejected remain zero',()=>{assert.equal(addApproval([], {...proof,status:'pending'},policy,'r1'),null);assert.equal(addApproval([], {...proof,status:'rejected'},policy,'r1'),null);const ledger=addApproval([],proof,policy,'r1');assert.equal(ledger.length,1);assert.equal(rankingPoints(ledger,'socia'),12345);assert.deepEqual(addApproval(ledger,proof,policy,'r1'),ledger);assert.equal(addApproval(ledger,proof,policy,'r2'),null);assert.equal(rankingPoints(ledger,'otra'),0)})
test('reversal uses the original approved amount independent of policy change',()=>{const ledger=addApproval([],proof,policy,'r1');const reversed=addReversal(ledger,{...proof,status:'reversed'},'r2');assert.deepEqual(reversed.map(r=>r.deltaHundredths),[12345,-12345]);assert.equal(rankingPoints(reversed,'socia'),0);assert.deepEqual(addReversal(reversed,{...proof,status:'reversed'},'r2'),reversed);assert.equal(addReversal(reversed,{...proof,status:'reversed'},'r3'),null)})
function loadModule(rel, deps={}){
 const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',rel),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','module','exports',code)(name=>name in deps?deps[name]:require(name),module,module.exports);return module.exports
}
test('preview proof source is own approved linked result and serializes only id/label',()=>{
 const rules=loadModule('src/lib/ranking-pilot-server.ts',{'server-only':{},'./ranking-pilot':m.exports,'./results':loadModule('src/lib/results.ts')});
 const user='06bb7999-997b-49c8-ba80-b8d05bca4a84', id='978b67ea-a440-4c98-a782-dbd44a50b6b2';
 const row={id,alumna_id:user,archivo_url:`${user}/${id}/${'a'.repeat(64)}.jpg`,estado:'aprobado',mes:'Diciembre 2026'};
 const out=rules.rankingPreviewProofs([row,{...row,estado:'pendiente'}],user,'https://example.invalid');
 assert.deepEqual(out,[{id,label:'Dic. 2026 · N.º 1'}]);assert.equal(rules.rankingPreviewProofs([row],user,undefined).length,0)
 const id2='d281d4b9-2d3b-4865-8f9e-4c95d0526966';const second={...row,id:id2,archivo_url:`${user}/${id2}/${'b'.repeat(64)}.jpg`};
 assert.deepEqual(rules.rankingPreviewProofs([row,second],user,'https://example.invalid').map(r=>r.label),['Dic. 2026 · N.º 1','Dic. 2026 · N.º 2'])
 for(const mes of [null,'No identificado','Diciembre 2026 con texto extra'])assert.equal(rules.rankingPreviewProofs([{...row,mes}],user,'https://example.invalid')[0].label,'Sin mes · N.º 1')
 assert.equal(rules.rankingPreviewProofs([{...row,mes:'Septiembre 2026'}],user,'https://example.invalid')[0].label,'Sep. 2026 · N.º 1')
})
test('preview component makes no promises, no network or balance, and has meaningful empty/error states',()=>{
 const React=require('react'); const render=require('react-dom/server').renderToStaticMarkup;
 const Preview=loadModule('src/components/RankingPilotPreview.tsx',{'@/lib/ranking-pilot':m.exports}).default;
 const empty=render(React.createElement(Preview));assert.match(empty,/Vista previa privada/);assert.match(empty,/no guarda resultados, concede puntos ni publica posiciones/);assert.match(empty,/No hay comprobantes aprobados/)
 const error=render(React.createElement(Preview,{incomplete:true}));assert.match(error,/role="alert"/);assert.match(error,/No pudimos comprobar el historial completo/);assert.doesNotMatch(error,/No hay comprobantes/)
 const admin=render(React.createElement(Preview,{admin:true}));assert.match(admin,/Puntos por USD neto/);assert.match(admin,/No modifica reglas ni saldos/);assert.match(admin,/min-h-11/)
 const source=fs.readFileSync(path.join(__dirname,'../src/components/RankingPilotPreview.tsx'),'utf8');assert.doesNotMatch(source,/fetch\(|localStorage|sessionStorage/)
});
test('legacy result pages opt in only after normal server authorization; persisted results API unchanged by preview',()=>{
 const student=fs.readFileSync(path.join(__dirname,'../src/app/resultados/page.tsx'),'utf8');const admin=fs.readFileSync(path.join(__dirname,'../src/app/admin/resultados/page.tsx'),'utf8');
 assert.ok(student.indexOf('if (!acceso.permitido)')<student.indexOf('const rankingPreview ='));assert.match(student,/rankingPreviewProofs\(misResultados \?\? \[\], user.id/);assert.ok(admin.indexOf("if (perfil?.rol !== 'admin')")<admin.indexOf('rankingPreviewEnabled(user.id, true)'))
});
