/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const deps={'@/components/RetoDiciembreCover':{default:()=>React.createElement('div',{'data-campaign-cover':true})},'next/link':{default:({prefetch,...props})=>React.createElement('a',{'data-prefetch':String(prefetch),...props})},'@/lib/farmasi-registration':{RUTA_REGISTRO_RETO_DICIEMBRE:'/registro/reto-diciembre',RUTA_RETO_DICIEMBRE:'/reto-diciembre'}}
const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read('src/app/inicio/RetoDashboardCard.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),m,m.exports)
const Card=m.exports.default
const render=(estado,cuentaElegible=true,error=null)=>renderToStaticMarkup(React.createElement(Card,{cuentaElegible,resultado:{data:estado===null?null:{estado},error}}))
test('card: nueva solicitud solo con enlace explícito sin prefetch; pendiente y aprobada no solicitan otra',()=>{
 const nueva=render(null);assert.match(nueva,/Solicitar acceso/);assert.match(nueva,/href="\/registro\/reto-diciembre"/);assert.match(nueva,/data-prefetch="false"/)
 const pendiente=render('pendiente');assert.match(pendiente,/Solicitud enviada/);assert.match(pendiente,/href="\/reto-diciembre"/);assert.doesNotMatch(pendiente,/registro\/reto-diciembre/)
 const aprobada=render('aprobada');assert.match(aprobada,/Entrar al Reto/);assert.match(aprobada,/href="\/reto-diciembre"/)
})
test('free Reto entrance distinguishes a confirmed inscription from incomplete data; no manual entry approval',()=>{
 const markup=(estado,inscripcionConfirmada)=>renderToStaticMarkup(React.createElement(Card,{cuentaElegible:true,inscripcionLibre:true,inscripcionConfirmada,resultado:{data:estado?{estado}:null,error:null}}))
 const fresh=markup(null,false);assert.match(fresh,/Inscribirme gratis/);assert.match(fresh,/href="\/registro\/reto-diciembre"/)
 const confirmed=markup('pendiente',true);assert.match(confirmed,/Inscripción confirmada/);assert.match(confirmed,/Entrar al Reto/);assert.doesNotMatch(confirmed,/Flor está revisando|Comprobar mi acceso|Solicitar acceso/)
 const partial=markup('pendiente',false);assert.match(partial,/Continuá tu inscripción/);assert.doesNotMatch(partial,/Inscripción confirmada/)
})
test('card: revocada, dato desconocido y fallo de lectura nunca solicitan nuevo acceso',()=>{
 for(const html of [render('revocada'),render('desconocida'),render(null,true,Error('consulta'))])assert.doesNotMatch(html,/Solicitar acceso|href="\/registro\/reto-diciembre"/)
 assert.match(render('revocada'),/Acceso no habilitado/);assert.match(render(null,true,Error('consulta')), /role="alert"/)
 assert.equal(render(null,false),'');assert.equal(renderToStaticMarkup(React.createElement(Card,{cuentaElegible:true,resultado:null})),'')
})
test('Inicio conserva el recorrido previo de Reto exclusivo y no realiza solicitud desde dashboard',()=>{
 const page=read('src/app/inicio/page.tsx'),card=read('src/app/inicio/RetoDashboardCard.tsx')
 assert.match(page,/esMembresiaReto\(reto\?\.data\?\.estado\)\) redirect\(RUTA_RETO_DICIEMBRE\)/)
 assert.match(page,/\.from\('reto_diciembre_membresias'\)\.select\('estado'\)\.eq\('usuaria_id',user.id\)\.maybeSingle\(\)/)
 assert.match(page,/Boolean\(user.email_confirmed_at\)/)
 for(const src of [page,card])assert.doesNotMatch(src,/solicitarReto\(|\/api\/reto-diciembre\/solicitud|autoSolicitar/)
})
