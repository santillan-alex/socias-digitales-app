/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:html}=require('react-dom/server')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},globals={}){const mod={exports:{}};new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),mod,mod.exports,...Object.values(globals));return mod.exports}
const profile=load('src/lib/perfil-preguntas.ts'),pure=load('src/lib/reto-encuesta.ts',{'./perfil-preguntas':profile}),metrics=load('src/lib/reto-encuesta-medicion.ts',{'./reto-encuesta':pure}),Medicion=load('src/app/admin/reto-diciembre/encuesta/MedicionEncuestaReto.tsx').default
const base=structuredClone(pure.PLANTILLA_ENCUESTA_RETO),stamp='2026-12-03T11:00:00Z',uid=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`,salesIds=['ventas_actualmente','experiencia_venta_directa','equipo_armado']
const v1={id:uid(100),version:1,revision:1,estado:'publicada',activa:true,definicion:base},draft={id:uid(101),version:2,revision:1,estado:'borrador',activa:false,definicion:structuredClone(base)}
const augmented=metrics.agregarPreguntasVentasReto(base).definicion,v2={...draft,estado:'publicada',activa:true,definicion:augmented},old={...v1,activa:false}
const answer=(id,v,respuestas={},opts={})=>({usuariaId:uid(id),versionId:v.id,version:v.version,revision:1,respuestas,respondidas:Object.keys(respuestas),omitidas:[],completadoAt:null,actualizadoAt:stamp,nombre:'Alumna fixture '+id,...opts})
const pick=(version,id)=>version.preguntas.find(x=>x.id===id)
const option=(m,label)=>m.opciones.find(x=>x.label===label)

test('draft preset adds exactly three required stable questions before final photo and preserves every original field',()=>{
 const original=structuredClone(base),r=metrics.agregarPreguntasVentasReto(base);assert.equal(r.estado,'lista');assert.equal(r.agregadas,3);assert.deepEqual(base,original);assert.equal(r.definicion.preguntas.at(-1).tipo,'foto');assert.deepEqual(r.definicion.preguntas.slice(-4,-1).map(p=>p.id),salesIds)
 assert.deepEqual(r.definicion.preguntas.filter(p=>!salesIds.includes(p.id)),base.preguntas)
 assert.deepEqual(r.definicion.preguntas.slice(-4,-1).map(p=>[p.pregunta,p.tipo,p.opcional,p.opciones??null]),[
  ['¿Te dedicás actualmente a las ventas?','booleano',false,null],['¿Formás o formaste parte de alguna empresa de venta directa?','opciones',false,['Actualmente','En el pasado','Nunca']],['¿Armaste un equipo?','booleano',false,null]])
 assert.ok(pure.definicionEncuestaReto(r.definicion));const again=metrics.agregarPreguntasVentasReto(r.definicion);assert.equal(again.agregadas,0);assert.deepEqual(again.definicion,r.definicion)
 const partial={...base,preguntas:[...base.preguntas.slice(0,-1),{...metrics.PREGUNTAS_VENTAS_RETO[0],id:'pregunta_manual'},base.preguntas.at(-1)]},rest=metrics.agregarPreguntasVentasReto(partial)
 assert.equal(rest.agregadas,2);assert.equal(rest.definicion.preguntas.filter(p=>metrics.esPreguntaVentasReto(p)).length,3);assert.equal(rest.definicion.preguntas.some(p=>p.id==='ventas_actualmente'),false)
 const renamed={...base,preguntas:[...base.preguntas,{id:'ventas_actualmente',pregunta:'Otra consulta distinta',tipo:'texto',opcional:false}]};assert.deepEqual(metrics.agregarPreguntasVentasReto(renamed),{estado:'conflicto'})
 const many={...base,preguntas:Array.from({length:29},(_,i)=>({id:'pregunta_'+i,pregunta:'Consulta '+i,tipo:'texto',opcional:false}))};assert.deepEqual(metrics.agregarPreguntasVentasReto(many),{estado:'limite'});assert.deepEqual(metrics.agregarPreguntasVentasReto(null),{estado:'invalida'})
})

test('each metric uses exact own published version and actual closed valid answer; false counts, older and partial never become No',()=>{
 const v1row=answer(1,old,{es_mama:true},{completadoAt:stamp}),rows=[v1row,answer(2,v2,{ventas_actualmente:true,experiencia_venta_directa:'Actualmente',equipo_armado:false}),answer(3,v2,{ventas_actualmente:false,experiencia_venta_directa:'En el pasado',equipo_armado:true}),answer(4,v2,{ventas_actualmente:false,experiencia_venta_directa:'Nunca',equipo_armado:'false'}),answer(5,v2,{}),answer(6,v2,{ventas_actualmente:true,experiencia_venta_directa:null,equipo_armado:false},{respondidas:[],omitidas:[]}),answer(7,v2,{ventas_actualmente:null,experiencia_venta_directa:'Opción inexistente',equipo_armado:null},{omitidas:['ventas_actualmente','equipo_armado']})]
 const versions=[{...draft,id:uid(102),version:3},v2,old];assert.equal(metrics.filtroVersionInicialReto(versions),'2')
 const all=metrics.medirEncuestaReto(versions,rows,'todas');assert.deepEqual(all.map(v=>v.version),[2,1]);assert.equal(all[1].preguntas.some(p=>p.ventas),false)
 const venta=pick(all[0],'ventas_actualmente'),directa=pick(all[0],'experiencia_venta_directa'),equipo=pick(all[0],'equipo_armado')
 assert.deepEqual([venta.aplicables,venta.validas,venta.omitidas,venta.sinRespuesta],[6,3,0,3]);assert.equal(option(venta,'Sí').cantidad,1);assert.equal(option(venta,'No').cantidad,2);assert.equal(option(venta,'No').porcentaje,200/3)
 assert.equal(directa.validas,3);for(const label of ['Actualmente','En el pasado','Nunca'])assert.equal(option(directa,label).cantidad,1)
 assert.deepEqual([equipo.validas,option(equipo,'Sí').cantidad,option(equipo,'No').cantidad],[2,1,1]);assert.equal(option(equipo,'No').porcentaje,50)
 const previous=metrics.medirEncuestaReto(versions,[v1row],'1');assert.equal(previous.length,1);assert.equal(previous[0].preguntas.some(p=>p.ventas),false)
 assert.equal(metrics.medirEncuestaReto(versions,[v1row],'2'),null)
 assert.equal(metrics.medirEncuestaReto(versions,[answer(8,v2,{}, {version:1})],'todas'),null)
 assert.equal(metrics.medirEncuestaReto(versions,[rows[1],rows[1]],'todas'),null)
 assert.equal(metrics.medirEncuestaReto(versions,[answer(9,{...draft,id:uid(102),version:3},{})],'todas'),null)
})

test('optional omissions and stale hidden conditional answers stay outside percentage denominator with separate counts',()=>{
 const custom={...v2,definicion:{titulo:'Otro formulario',introduccion:'',preguntas:[{id:'padre',pregunta:'Pregunta principal',tipo:'booleano',opcional:false},{id:'hijo',pregunta:'Pregunta condicional',tipo:'opciones',opcional:true,opciones:['Una','Dos'],mostrarSi:{preguntaId:'padre',igual:true}}]}}
 const rows=[answer(10,custom,{padre:true,hijo:'Una'}),answer(11,custom,{padre:true,hijo:null},{omitidas:['hijo']}),answer(12,custom,{padre:false,hijo:'Dos'}),answer(13,custom,{padre:true}),answer(14,custom,{padre:true,hijo:' inválida '}),answer(15,custom,{padre:true,hijo:'Dos'},{respondidas:['padre']})]
 const m=pick(metrics.medirEncuestaReto([custom],rows,'2')[0],'hijo');assert.deepEqual([m.aplicables,m.validas,m.omitidas,m.sinRespuesta,m.noAplicaban],[5,1,1,3,1]);assert.equal(option(m,'Una').porcentaje,100);assert.equal(option(m,'Dos').cantidad,0);assert.equal(option(m,'Dos').porcentaje,0)
})

test('zero answers renders actual counts and unknown percentage, old versions explicitly lack the new questions',()=>{
 const zero=metrics.medirEncuestaReto([v2,old],[],'2');assert.equal(zero[0].preguntas.filter(p=>p.ventas).length,3);assert.ok(zero[0].preguntas.every(p=>p.validas===0&&p.opciones.every(o=>o.cantidad===0&&o.porcentaje===null)))
 const view=html(React.createElement(Medicion,{versiones:zero}));assert.match(view,/Experiencia en ventas/);assert.match(view,/Aún no hay respuestas válidas/);assert.match(view,/0 · —/);assert.doesNotMatch(view,/0 · 0%/);assert.match(view,/Otras respuestas/)
 const oldView=html(React.createElement(Medicion,{versiones:metrics.medirEncuestaReto([old],[],'1')}));assert.match(oldView,/Esta versión no incluye las preguntas de experiencia en ventas/);assert.doesNotMatch(oldView,/Te dedicás actualmente/)
 assert.match(html(React.createElement(Medicion,{versiones:null})),/role="alert"/)
})

function descendants(node){if(!node||typeof node!=='object')return[];return [node,...React.Children.toArray(node.props?.children).flatMap(descendants)]}
function text(node){if(typeof node==='string'||typeof node==='number')return String(node);return node&&typeof node==='object'?React.Children.toArray(node.props?.children).map(text).join(''):''}
function button(tree,label){return descendants(tree).find(n=>n.type==='button'&&text(n)===label)}
function ui(versions){const cells=[],refs=[],calls=[];let i=0,j=0,allowed=false
 const hooks={useState(initial){const n=i++;if(!(n in cells))cells[n]=typeof initial==='function'?initial():initial;return[cells[n],v=>{cells[n]=typeof v==='function'?v(cells[n]):v}]},useRef(initial){const n=j++;return refs[n]??={current:initial}}}
 const Component=load('src/app/admin/reto-diciembre/encuesta/EncuestaRetoAdmin.tsx',{react:hooks,'@/lib/reto-encuesta':pure,'@/lib/reto-encuesta-medicion':metrics,'./CondicionPreguntaReto':{default:()=>null},'./MedicionEncuestaReto':{default:Medicion}}, {fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});const version={...draft,revision:body.expected+1,definicion:body.definicion??augmented,...(body.action==='publicar'?{estado:'publicada',activa:true}:{})};return{ok:true,json:async()=>({version})}},window:{confirm:()=>allowed}}).default
 return {calls,render(){i=j=0;return Component({inicialVersiones:versions,inicialFilas:[answer(99,v1,{es_mama:true})]})},allowPublish(){allowed=true}}
}
const settle=()=>new Promise(r=>setImmediate(r))
test('admin UI preset mutates only local draft; save then explicit publish selects new version, prior published read-only',async()=>{
 const f=ui([draft,v1]);let tree=f.render();assert.equal(descendants(tree).filter(n=>n.type==='select')[0].props.value,'1');assert.equal(button(tree,'Agregar preguntas de ventas').props.disabled,false)
 button(tree,'Agregar preguntas de ventas').props.onClick();tree=f.render();assert.equal(f.calls.length,0);assert.equal(button(tree,'Agregar preguntas de ventas').props.disabled,true);assert.equal(button(tree,'Guardar borrador').props.disabled,false);assert.equal(button(tree,'Publicar versión').props.disabled,true)
 const questionInput=descendants(tree).filter(n=>n.type==='input').map(n=>n.props.value);assert.ok(questionInput.indexOf('¿Armaste un equipo?')<questionInput.lastIndexOf(base.preguntas.at(-1).pregunta))
 button(tree,'Guardar borrador').props.onClick();await settle();tree=f.render();assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].body,{action:'guardar',id:draft.id,expected:1,definicion:augmented});assert.equal(button(tree,'Publicar versión').props.disabled,false)
 button(tree,'Publicar versión').props.onClick();await settle();assert.equal(f.calls.length,1,'confirmation required');f.allowPublish();button(f.render(),'Publicar versión').props.onClick();await settle();tree=f.render();assert.equal(f.calls.length,2);assert.deepEqual(f.calls[1].body,{action:'publicar',id:draft.id,expected:2});assert.equal(descendants(tree).filter(n=>n.type==='select')[0].props.value,'2');assert.equal(button(tree,'Agregar preguntas de ventas'),undefined);assert.match(html(tree),/Versión 2 · Actual/)
 const published=ui([v1]).render();assert.equal(button(published,'Agregar preguntas de ventas'),undefined);assert.equal(button(published,'Publicar versión'),undefined)
})
