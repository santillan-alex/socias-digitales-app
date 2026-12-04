/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=()=>fs.readFileSync(path.join(__dirname,'../src/app/reto-diciembre/RetoClassroomTabs.tsx'),'utf8')
const compiled=ts.transpileModule(read(),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
function load(react=React,globals={}){const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),compiled)(n=>n==='react'?react:n==='./RetoClassroom.module.css'?{default:new Proxy({},{get:(_,k)=>String(k)})}:require(n),m,m.exports,...Object.values(globals));return m.exports}
const mod=load(),origin='https://app.sociasdigitales.com',url=(p='')=>new URL(origin+'/reto-diciembre'+p),names=['bienvenida','afiliacion','whatsapp','clases','negocio']
const ruta=names.map((titulo,i)=>({numero:'0'+(i+1),titulo,detalle:'Detalle',completado:false})),paneles=names.map((n,i)=>React.createElement('p',null,'unique-panel-'+i))
test('each canonical step is retained on SSR reload; malformed or duplicate step remains welcome; only selected panel mounts',()=>{
 for(let i=0;i<names.length;i++){
  assert.equal(mod.pasoDesdeParametro(names[i]),i);assert.equal(mod.leerNavegacionReto(url('?paso='+names[i])).paso,i)
  const html=renderToStaticMarkup(React.createElement(mod.default,{ruta,paneles,pasoInicial:names[i]}));assert.match(html,new RegExp(`id="reto-tab-0${i+1}"[^>]*aria-selected="true"`));assert.equal((html.match(/unique-panel-/g)||[]).length,1);assert.match(html,new RegExp('unique-panel-'+i))
 }
 for(const invalid of ['',null,{},['negocio'],'5','NEGOCIO','/admin'])assert.equal(mod.pasoDesdeParametro(invalid),null)
 assert.equal(mod.leerNavegacionReto(url('?paso=negocio&paso=clases')).paso,0);assert.equal(mod.leerNavegacionReto(url('')).paso,0)
})
test('only recognized legacy anchors can override query; navigation preserves unrelated parameters and same-panel anchor',()=>{
 assert.deepEqual(mod.leerNavegacionReto(url('#reto-tareas-personales')),{paso:4,ancla:'reto-tareas-personales',consulta:null})
 assert.equal(mod.leerNavegacionReto(url('?paso=clases#reto-agenda-personal')).paso,4)
 assert.equal(mod.leerNavegacionReto(url('?paso=clases#constructor')).paso,3)
 assert.equal(mod.leerNavegacionReto(url('?paso=clases#%ZZ')).paso,3)
 assert.equal(mod.urlNavegacionReto(url('?source=ig&paso=negocio#reto-tareas-personales'),4),'/reto-diciembre?source=ig&paso=negocio#reto-tareas-personales')
 assert.equal(mod.urlNavegacionReto(url('?source=ig&paso=negocio#reto-tareas-personales'),3),'/reto-diciembre?source=ig&paso=clases')
 assert.equal(mod.urlNavegacionReto(url('?source=ig&paso=clases#other'),4),'/reto-diciembre?source=ig&paso=negocio#other')
})
function browser(initial,wide=false){
 const entries=[new URL(initial,origin).href],listeners=new Map(),anchorScroll=[],focus=[],explicitScroll=[];let pos=0,replaced=0,pushed=0
 const go=(p,event='popstate')=>{pos=p;for(const fn of listeners.get(event)??[])fn()}
 const window={location:{get href(){return entries[pos]}},history:{pushState(_state,_title,href){entries.splice(pos+1);entries.push(new URL(href,entries[pos]).href);pos++;pushed++},replaceState(_state,_title,href){entries[pos]=new URL(href,entries[pos]).href;replaced++}},addEventListener(k,f){const s=listeners.get(k)??new Set();s.add(f);listeners.set(k,s)},removeEventListener(k,f){listeners.get(k)?.delete(f)}}
 const document={getElementById:id=>({scrollIntoView:o=>anchorScroll.push([id,o])})}
 let cursor=0,effects=[];const slots=[];const hooks={...React,useState:v=>{const i=cursor++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value}]},useRef:v=>{const i=cursor++;if(!(i in slots))slots[i]={current:v};return slots[i]},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||JSON.stringify(old.deps)!==JSON.stringify(deps)){effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()}})}}}
 const component=load(hooks,{window,document}).default,track={scrollLeft:0,scrollWidth:wide?1000:1000,clientWidth:wide?1000:300,getBoundingClientRect(){return {left:0,right:this.clientWidth}}}
 const refs=names.map((_,i)=>({getBoundingClientRect:()=>({left:i*200-track.scrollLeft,right:i*200+180-track.scrollLeft}),focus:o=>focus.push([i,o]),scrollIntoView:o=>{explicitScroll.push([i,o]);if(!wide)track.scrollLeft=i*200}}))
 const initialParam=new URL(initial,origin).searchParams.get('paso')??undefined
 function render(){cursor=0;effects=[];const t=component({ruta,paneles,pasoInicial:initialParam}),[nav,panels]=t.props.children,ol=nav.props.children[1],buttons=ol.props.children.map(li=>li.props.children);ol.props.ref.current=track;buttons.forEach((b,i)=>b.props.ref(refs[i]));for(const f of effects)f();return {provider:t,buttons,panels,selected:buttons.findIndex(b=>b.props['aria-selected'])}}
 function settled(){render();return render()}
 return {render:settled,entries,track,focus,anchorScroll,explicitScroll,window,back:()=>go(pos-1),forward:()=>go(pos+1),hash:h=>{const u=new URL(entries[pos]);u.hash=h;entries.splice(pos+1);entries.push(u.href);go(pos+1,'hashchange')},offRoute:()=>{entries[pos]=origin+'/inicio';go(pos)},get pushed(){return pushed},get replaced(){return replaced},get href(){return entries[pos]}}
}
test('desktop and mobile clicks, keyboard, CTA, reload and browser back/forward retain exact task tab without extra history entries',()=>{
 for(const wide of [false,true]){
  const b=browser('/reto-diciembre?source=ig&paso=clases',wide);let t=b.render();assert.equal(t.selected,3);assert.equal(t.panels[3].props.children,paneles[3]);assert.equal(t.panels[0].props.children,null)
  if(wide)assert.equal(b.track.scrollLeft,0);else assert.equal(b.track.scrollLeft,600)
  t.buttons[4].props.onClick();t=b.render();assert.equal(t.selected,4);assert.match(b.href,/source=ig&paso=negocio$/);assert.equal(b.pushed,1)
  t.buttons[4].props.onClick();assert.equal(b.pushed,1)
  let prevented=false;t.buttons[4].props.onKeyDown({key:'ArrowRight',preventDefault(){prevented=true}});assert.equal(prevented,true);t=b.render();assert.equal(t.selected,0);assert.equal(b.focus.at(-1)[0],0);assert.equal(b.pushed,2)
  t.provider.props.value(3);t=b.render();assert.equal(t.selected,3);assert.equal(b.focus.at(-1)[0],3);assert.equal(b.pushed,3)
  b.back();assert.equal(b.render().selected,0);b.back();assert.equal(b.render().selected,4);b.forward();assert.equal(b.render().selected,0);assert.equal(b.pushed,3)
  const reload=browser(new URL(b.href).pathname+new URL(b.href).search,wide);assert.equal(reload.render().selected,0)
 }
})
test('old hash-only entry opens correct panel and repairs only its own history; switching sections clears stale anchor, back restores it',()=>{
 const b=browser('/reto-diciembre#reto-tareas-personales');let t=b.render();assert.equal(t.selected,4);assert.equal(b.replaced,1);assert.equal(b.pushed,0);assert.match(b.href,/paso=negocio#reto-tareas-personales$/);assert.deepEqual(b.anchorScroll[0],['reto-tareas-personales',{block:'start'}])
 t.buttons[3].props.onClick();assert.equal(b.render().selected,3);assert.match(b.href,/paso=clases$/);b.back();assert.equal(b.render().selected,4);assert.match(b.href,/paso=negocio#reto-tareas-personales$/);assert.equal(b.pushed,1)
 b.hash('reto-agenda-personal');assert.equal(b.render().selected,4);assert.match(b.href,/paso=negocio#reto-agenda-personal$/)
 const replaces=b.replaced;b.offRoute();assert.equal(b.href,origin+'/inicio');assert.equal(b.replaced,replaces)
})
