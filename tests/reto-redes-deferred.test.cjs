const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const source=read('src/components/reto/RetoRedesDeferred.tsx')
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
function fixture(hash='',available=true){
 let active,container,focuses=0,observe=0,disconnect=0,onIntersect,options,dynamicOptions,effects=[]
 const listeners=new Map(),window={location:{hash},addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name,fn)=>{assert.equal(listeners.get(name),fn);listeners.delete(name)}}
 const react={useState(initial){if(active===undefined)active=initial;return [active,x=>{active=x}]},useRef(){container??={current:{focus(){focuses++}}};return container},useEffect(fn){effects.push(fn)}}
 const Lazy=function LazyRedes(){}
 class Observer{
  constructor(callback,config){onIntersect=callback;options=config}
  observe(element){assert.equal(element,container.current);observe++}
  disconnect(){disconnect++}
 }
 const mod={exports:{}},styles=new Proxy({},{get:(_,key)=>String(key)})
 const deps={react,'next/dynamic':{default:(_loader,opts)=>{dynamicOptions=opts;return Lazy}},'./RetoRedes.module.css':{default:styles}}
 new Function('require','module','exports','window','IntersectionObserver',compiled)(n=>deps[n]??require(n),mod,mod.exports,window,available?Observer:undefined)
 function render(){effects=[];return mod.exports.default()}
 const setup=()=>effects[0]?.()
 function treeElements(element){if(!element||typeof element!=='object')return[];const children=element.props?.children;return [element,...(Array.isArray(children)?children:[children]).flatMap(treeElements)]}
 return {render,setup,window,listeners,get options(){return options},get dynamicOptions(){return dynamicOptions},get focuses(){return focuses},get observe(){return observe},get disconnect(){return disconnect},placeholder(tree){return treeElements(tree).find(n=>n.type==='button')},loaded(tree){return treeElements(tree).find(n=>n.type===Lazy)},intersect:inView=>onIntersect([{isIntersecting:inView}])}
}
test('stories do not mount their sales GET/canvas workflow initially; approach viewport mounts once and preserves the stable anchor',()=>{
 const f=fixture(),initial=f.render()
 assert.equal(initial.props.id,'para-redes-reto');assert.equal(initial.props.tabIndex,-1)
 assert.equal(f.loaded(initial),undefined);assert.equal(f.placeholder(initial).props.children,'Preparar mi historia')
 assert.equal(f.dynamicOptions.ssr,false);assert.equal(typeof f.dynamicOptions.loading,'function')
 const cleanup=f.setup();assert.equal(f.observe,1);assert.equal(f.options.rootMargin,'400px 0px')
 f.intersect(false);assert.equal(f.loaded(f.render()),undefined)
 f.intersect(true);const mounted=f.render()
 assert.equal(mounted.props.id,'para-redes-reto');assert.equal(f.loaded(mounted).props.ancla,false);assert.equal(f.placeholder(mounted),undefined)
 cleanup();assert.equal(f.disconnect,1);assert.equal(f.listeners.size,0)
 assert.equal(f.setup(),undefined)
})
test('direct anchor, hash navigation, explicit keyboard action and browsers without observer can open the same real module',()=>{
 const direct=fixture('#para-redes-reto');direct.render();const cleanup=direct.setup();assert.ok(direct.loaded(direct.render()));cleanup()
 const hash=fixture();hash.render();const stop=hash.setup();hash.window.location.hash='#para-redes-reto';hash.listeners.get('hashchange')();assert.ok(hash.loaded(hash.render()));stop()
 const explicit=fixture(),initial=explicit.render();const release=explicit.setup();explicit.placeholder(initial).props.onClick();assert.equal(explicit.focuses,1);assert.ok(explicit.loaded(explicit.render()));release()
 const fallback=fixture('',false);fallback.render();const done=fallback.setup();assert.ok(fallback.loaded(fallback.render()));assert.equal(fallback.observe,0);done();assert.equal(fallback.listeners.size,0)
})
test('the existing stories component may omit only duplicated ID; verified reads and exports stay fresh',()=>{
 const body=read('src/components/reto/RetoRedes.tsx'),classroom=read('src/app/reto-diciembre/RetoClassroom.tsx')
 assert.match(body,/function RetoRedes\(\{ancla=true\}:\{ancla\?:boolean\}=\{\}\)/)
 assert.match(body,/id=\{ancla\?'para-redes-reto':undefined\}/)
 assert.match(body,/fetch\('\/api\/reto-diciembre\/ventas',\{method:'GET',cache:'no-store',credentials:'same-origin',signal\}\)/)
 assert.match(classroom,/import RetoRedes from '@\/components\/reto\/RetoRedesDeferred'/)
 assert.match(classroom,/const negocioPanel=!conectada\?bloqueado\('negocio'\):<>[\s\S]*?id="ranking-reto"[\s\S]*?<RetoRedes\/>[\s\S]*?<RetoClassroomTabs ruta=\{ruta\} paneles=\{\[bienvenidaPanel,afiliacionPanel,grupoPanel,clasesPanel,negocioPanel\]\}\//)
 assert.match(classroom,/href="#para-redes-reto"/)
})
