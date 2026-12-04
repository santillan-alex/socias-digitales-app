/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,deps={},globals={}){
 const mod={exports:{}}
 new Function('require','module','exports',...Object.keys(globals),ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),mod,mod.exports,...Object.values(globals))
 return mod.exports
}
const reto=load('src/lib/reto-catalogo.ts'),business=load('src/lib/reto-business.ts',{'./reto-catalogo':reto}),story=load('src/lib/reto-share-story.ts',{'./reto-business':business,'./reto-catalogo':reto}),image=load('src/lib/reto-share-image.ts',{'./reto-share-story':story})
const now=new Date('2026-12-10T15:00:00.000Z')
const sale=(n,over={})=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),provider:'whop',origin:'whop',saleDate:'2026-12-08',state:'approved',isTest:false,currency:'ARS',grossMinor:999999999,commissionMinor:888888888,verifiedGrossMinor:170000,verifiedCommissionMinor:51000,verifiedCommissionCurrency:'ARS',nombre:'PRIVATE CUSTOMER',...over})
const summary=(gross,commission,points=gross)=>({facturacionUSD:gross,comisionUSD:commission,puntos:points})
const fixture=()=>({
 estadoNegocio:'listo',vistaPrevia:false,
 ventas:[
  sale(1,{saleDate:'2026-12-01'}),
  sale(2,{currency:'USD',verifiedGrossMinor:10000,verifiedCommissionMinor:3000,verifiedCommissionCurrency:'USD'}),
  sale(3,{provider:'hotmart',origin:'manual',saleDate:'2026-12-10',verifiedGrossMinor:85000,verifiedCommissionMinor:null,verifiedCommissionCurrency:null}),
  sale(4,{provider:'mercadopago',origin:'manual',state:'reversed',verifiedGrossMinor:300000,verifiedCommissionMinor:null,verifiedCommissionCurrency:null}),
  sale(5,{state:'pending',verifiedGrossMinor:null,verifiedCommissionMinor:null,verifiedCommissionCurrency:null}),
  sale(6,{state:'rejected',verifiedGrossMinor:null,verifiedCommissionMinor:null,verifiedCommissionCurrency:null})
 ],
 negocio:summary(101.5,null),desglose:[{plataforma:'Whop',negocio:summary(101,30.3)},{plataforma:'Hotmart',negocio:summary(.5,null)},{plataforma:'Mercado Pago',negocio:summary(0,0)}]
})
function project(raw=fixture(),date=now){return story.proyectarHistoriasReto(raw,date)}
test('periods reconstruct only approved net credit, no claimed amounts, reversed sales, PII or invented figures',()=>{
 const result=project(),all=result.diciembre,week=result.semana
 assert.deepEqual(all.negocio,summary(101.5,null));assert.deepEqual(week.negocio,summary(100.5,null))
 assert.equal(all.ventas,3);assert.equal(week.ventas,2);assert.equal(all.desde,'2026-12-01');assert.equal(all.hasta,'2026-12-10');assert.equal(week.desde,'2026-12-04')
 assert.deepEqual(all.fuentes.map(x=>[x.nombre,x.facturacionUSD,x.ventas]),[['Whop',101,2],['Hotmart',.5,1]])
 assert.equal(all.dias.length,10);assert.equal(week.dias.length,7);assert.equal(all.dias[7].facturacionUSD,100);assert.equal(all.dias[7].peso,1);assert.equal(all.dias[1].peso,0)
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|00000000-0000|999999999|888888888|Mercado Pago/)
})
test('unsupported or inconsistent concurrent data never produces a story or weekly chart',()=>{
 for(const mutate of [
  r=>r.negocio.facturacionUSD+=.01,
  r=>r.negocio.comisionUSD=0,
  r=>r.desglose[0].negocio.puntos=100,
  r=>r.desglose.pop(),
  r=>r.desglose.push({plataforma:'Fake',negocio:summary(0,0)}),
  r=>r.ventas[0].isTest=true,
  r=>r.ventas[0].saleDate='2026-12-11',
  r=>r.ventas[0].verifiedGrossMinor=0,
  r=>r.ventas[0].verifiedCommissionCurrency=null,
  r=>r.ventas[0].provider='unverified provider',
  r=>r.ventas[4].verifiedGrossMinor=100,
  r=>r.ventas[2].id=r.ventas[1].id,
  r=>r.estadoNegocio='vista_previa',
 ]){const raw=fixture();mutate(raw);assert.equal(project(raw),null)}
 assert.equal(project(fixture(),new Date('2026-11-30T02:00:00Z')),null)
})
test('rounding uses exact sums and never awards a point early or makes up a percentage',()=>{
 const raw={estadoNegocio:'listo',vistaPrevia:false,ventas:[sale(1,{verifiedGrossMinor:850,verifiedCommissionMinor:0,verifiedCommissionCurrency:'ARS'})],negocio:summary(.01,0,0),desglose:[{plataforma:'Whop',negocio:summary(.01,0,0)}]}
 const p=project(raw).diciembre;assert.equal(p.negocio.facturacionUSD,.01);assert.equal(p.negocio.puntos,0);assert.equal(p.fuentes[0].peso,1);assert.equal(p.dias[7].peso,1)
 const st=project({estadoNegocio:'listo',vistaPrevia:false,ventas:[],desglose:[],negocio:summary(0,0)}).diciembre;assert.equal(st.ventas,0);assert.equal(st.fuentes.length,0);assert.ok(st.dias.every(d=>d.ventas===0&&d.peso===0))
})
test('QA always stays an explicit preview, mixed QA and real data closed',()=>{
 const r=fixture();r.vistaPrevia=true;r.estadoNegocio='vista_previa';r.ventas.forEach(v=>v.isTest=true)
 const result=project(r);assert.equal(result.diciembre.vistaPrevia,true);assert.equal(result.semana.vistaPrevia,true)
 r.ventas[3].isTest=false;assert.equal(project(r),null)
})
test('privacy applies before drawing; hidden revenue means no points, money bars or source amounts',()=>{
 const data=project().diciembre
 const visible=story.contenidoHistoriaReto(data,{mostrarFacturacion:false,mostrarComision:false})
 assert.equal(visible.principal.valor,'3 ventas');assert.equal(visible.chartLabel,'Ventas por día');assert.deepEqual(visible.fuentes.map(f=>f.valor),['2 ventas','1 venta'])
 assert.doesNotMatch(JSON.stringify(visible),/USD|FACTURACIÓN VERIFICADA|PUNTOS DEL RETO|101\.5|COMISIÓN GANADA/)
 assert.equal(visible.serie[7].valor,1);assert.equal(visible.serie[7].peso,1)
 const withGross=story.contenidoHistoriaReto(data,{mostrarFacturacion:true,mostrarComision:true})
 assert.match(withGross.principal.valor,/USD 101,50/);assert.equal(withGross.secundarios.find(m=>m.label==='COMISIÓN GANADA').valor,'Sin informar')
 assert.match(withGross.fuentes[0].valor,/USD 101,00/);assert.equal(story.RETO_STORY_TAG,'@florschauman')
 const commissionOnly=story.contenidoHistoriaReto(project({...fixture(),ventas:fixture().ventas.filter(r=>r.id!==sale(3).id),negocio:summary(101,30.3),desglose:fixture().desglose.filter(x=>x.plataforma!=='Hotmart')}).diciembre,{mostrarFacturacion:false,mostrarComision:true})
 assert.equal(commissionOnly.secundarios.find(m=>m.label==='COMISIÓN GANADA').valor,'USD 30,30')
 assert.doesNotMatch(commissionOnly.principal.valor,/USD/)
})
function canvas(){
 const calls=[],ctx=new Proxy({measureText:value=>({width:value.length*14})},{get(o,k){if(k in o)return o[k];return (...args)=>calls.push([k,...args])},set(o,k,v){o[k]=v;return true}})
 return {ctx,calls}
}
test('story canvas is exact Instagram dimensions, visually reflects real data only, and watermarks QA',()=>{
 const f=canvas(),h=project().diciembre,v=story.contenidoHistoriaReto(h,{mostrarFacturacion:false,mostrarComision:false})
 const r=image.dibujarHistoriaReto(f.ctx,v,{sans:'Arial',editorial:'Georgia'},{source:{local:true},width:1200,height:900})
 assert.deepEqual(r,{ancho:1080,alto:1920});assert.deepEqual(f.calls.find(c=>c[0]==='fillRect'),['fillRect',0,0,1080,1920])
 const texts=f.calls.filter(c=>c[0]==='fillText').map(c=>c[1]).join('\n');assert.match(texts,/3 ventas|Cada venta cuenta/);assert.doesNotMatch(texts,/USD|101,50|999999999|PRIVATE/)
 assert.equal(f.calls.filter(c=>c[0]==='drawImage').length,1)
 const preview=canvas();image.dibujarHistoriaReto(preview.ctx,{...v,vistaPrevia:true},{sans:'Arial',editorial:'Georgia'});assert.match(preview.calls.filter(c=>c[0]==='fillText').map(c=>c[1]).join(' '),/VISTA DE PRUEBA.*NO PUBLICAR.*CUENTA DE PRUEBA/)
})
test('local-only photo processing creates no remote requests and object URL is revoked on success and cleanup',async()=>{
 const urls=[],revoked=[],draws=[],fakeCanvas={width:0,height:0,getContext:()=>({drawImage(...args){draws.push(args)}})}
 class FakeImage{naturalWidth=1000;naturalHeight=600;set src(v){this._src=v;if(v)queueMicrotask(()=>this.onload?.())}get src(){return this._src}}
 const mod=load('src/lib/reto-share-photo-client.ts',{'./community-photo-client':{prepararFotoComunidad:async()=>({archivo:new Blob(['local'],{type:'image/webp'}),ancho:1000,alto:600})}}, {URL:{createObjectURL(blob){urls.push(blob);return 'blob:local-only'},revokeObjectURL(url){revoked.push(url)}},Image:FakeImage,document:{createElement(tag){assert.equal(tag,'canvas');return fakeCanvas}}})
 const photo=await mod.prepararFotoHistoriaReto(new File(['fixture'],'private-name.jpg',{type:'image/jpeg'}),new AbortController().signal)
 assert.equal(photo.source,fakeCanvas);assert.equal(photo.width,1000);assert.equal(photo.height,600);assert.equal(draws.length,1);assert.equal(urls.length,1);assert.deepEqual(revoked,['blob:local-only'])
 mod.liberarFotoHistoriaReto(photo);assert.equal(fakeCanvas.width,0);assert.equal(fakeCanvas.height,0)
 assert.doesNotMatch(source('src/lib/reto-share-photo-client.ts'),/fetch\(|XMLHttpRequest|localStorage|sessionStorage|upload\(|https:\/\//)
})

// Client hook harness: effects run after each render, all provider data and
// canvas/OS actions remain synthetic; no real browser sessions or sales.
const React=require('react')
const allNodes=node=>!node||typeof node!=='object'?[]:[node,...React.Children.toArray(node.props?.children).flatMap(allNodes)]
const content=node=>typeof node==='string'||typeof node==='number'?String(node):!node||typeof node!=='object'?'':React.Children.toArray(node.props?.children).map(content).join('')
const button=(tree,label)=>{const found=allNodes(tree).find(n=>n.type==='button'&&content(n)===label);assert.ok(found,label);return found}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
function client(raw=fixture()){
 const states=[],refs=[],memos=[],effects=[],calls=[],draws=[],downloads=[],shares=[],copies=[],revoked=[]
 let i=0,j=0,k=0,l=0,ids=0,counter=0,upcoming=[]
 const sameDeps=(a,b)=>a&&a.length===b.length&&a.every((x,n)=>Object.is(x,b[n]))
 const hooks={
  useState(value){const index=i++;if(!(index in states))states[index]=typeof value==='function'?value():value;return [states[index],v=>{states[index]=typeof v==='function'?v(states[index]):v}]},
  useRef(value){const index=j++;return refs[index]??(refs[index]={current:value})},
  useMemo(cb,deps){const index=k++;if(!memos[index]||!sameDeps(memos[index].deps,deps))memos[index]={deps,value:cb()};return memos[index].value},
  useEffect(cb,deps){const index=l++;if(!effects[index]||!sameDeps(effects[index].deps,deps))upcoming.push(()=>{effects[index]?.clean?.();effects[index]={deps,clean:cb()}})},
  useId(){return 'fixture-id-'+ids++}
 }
 const css=new Proxy({},{get:(_,key)=>String(key)}),photoModule={prepararFotoHistoriaReto:async()=>({source:{width:500,height:400},width:500,height:400}),liberarFotoHistoriaReto:()=>{}}
 const deps={react:hooks,'@/lib/reto-share-story':story,'@/lib/reto-share-image':{cargarLogoHistoriaReto:async()=>({source:{brand:'academy'},width:800,height:279}),dibujarHistoriaReto(_ctx,v,_font,p,logo){draws.push({v,p,logo})}},'@/lib/reto-share-photo-client':photoModule,'./RetoRedes.module.css':{default:css}}
 const globals={
  fetch:async(url,opts)=>{calls.push({url,opts});return {ok:true,headers:{get:()=>now.toUTCString()},json:async()=>raw}},
  document:{fonts:{ready:Promise.resolve()},documentElement:{},body:{appendChild(){}},createElement(tag){
   if(tag==='canvas')return {width:0,height:0,getContext:()=>({}),toBlob(cb,mime){queueMicrotask(()=>cb(new Blob(['fixture:png'],{type:mime}))) }}
   assert.equal(tag,'a');return {click(){downloads.push({href:this.href,name:this.download})},remove(){}}
  }},
  getComputedStyle:()=>({getPropertyValue:()=>''}),
  URL:{createObjectURL(){return 'blob:fixture-'+(++counter)},revokeObjectURL(url){revoked.push(url)}},
  navigator:{canShare:()=>true,share:async obj=>{shares.push(obj)},clipboard:{writeText:async value=>{copies.push(value)}}},
  setTimeout:fn=>{fn();return 1}
 }
 const mod={exports:{}},compiled=ts.transpileModule(source('src/components/reto/RetoRedes.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','module','exports',...Object.keys(globals),compiled)(n=>deps[n]??require(n),mod,mod.exports,...Object.values(globals))
 function render(){i=j=k=l=ids=0;upcoming=[];const tree=mod.exports.default();for(const effect of upcoming)effect();return tree}
 return {render,calls,draws,downloads,shares,copies,revoked}
}
async function ready(ui){ui.render();await settle();ui.render();await settle();return ui.render()}
test('member creates the exact own PNG preview, explicit native share/download and current tag only',async()=>{
 const ui=client(),tree=await ready(ui)
 assert.equal(ui.calls.length,1);assert.equal(ui.calls[0].url,'/api/reto-diciembre/ventas');assert.equal(ui.calls[0].opts.method,'GET');assert.equal(ui.calls[0].opts.credentials,'same-origin')
 assert.equal(ui.draws.at(-1).logo.source.brand,'academy')
 const im=allNodes(tree).find(n=>n.type==='img');assert.equal(im.props.width,1080);assert.equal(im.props.height,1920);assert.match(im.props.alt,/USD 101,50/);assert.doesNotMatch(im.props.alt,/PRIVATE|COMISIÓN GANADA/)
 assert.equal(ui.downloads.length,0);assert.equal(ui.shares.length,0)
 button(tree,'Descargar PNG').props.onClick();await settle();assert.equal(ui.downloads.length,1);assert.equal(ui.downloads[0].name,'mi-reto-diciembre-diciembre.png')
 button(tree,'Compartir historia').props.onClick();await settle();assert.equal(ui.shares.length,1);assert.equal(ui.shares[0].files[0].type,'image/png');assert.equal(ui.calls.length,3)
 button(tree,'Copiar etiqueta').props.onClick();await settle();assert.deepEqual(ui.copies,['@florschauman'])
 button(tree,'Copiar texto').props.onClick();await settle();assert.deepEqual(ui.copies,['@florschauman',story.RETO_STORY_CAPTION])
})
test('privacy preference changes invalidate the previous PNG before any newer preview can be shared',async()=>{
 const ui=client(),tree=await ready(ui),oldDownload=button(tree,'Descargar PNG')
 allNodes(tree).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:false}})
 oldDownload.props.onClick();assert.equal(ui.downloads.length,0)
 const changed=ui.render();assert.equal(button(changed,'Descargar PNG').props.disabled,true);assert.equal(allNodes(changed).some(n=>n.type==='img'),false)
 await settle();const refreshed=ui.render();const im=allNodes(refreshed).find(n=>n.type==='img');assert.doesNotMatch(im.props.alt,/USD|PUNTOS DEL RETO/);assert.match(im.props.alt,/3 ventas/)
 assert.equal(ui.draws.at(-1).v.chartLabel,'Ventas por día')
 button(refreshed,'Descargar PNG').props.onClick();await settle();assert.equal(ui.downloads.length,1)
})
test('QA gets visible watermark preview but no export, share or copy actions even if stale handlers invoked',async()=>{
 const raw=fixture();raw.vistaPrevia=true;raw.estadoNegocio='vista_previa';raw.ventas.forEach(v=>v.isTest=true)
 const ui=client(raw),tree=await ready(ui)
 assert.match(content(tree),/Vista de prueba · no suma al ranking · no se puede exportar/)
 assert.equal(ui.draws.at(-1).v.vistaPrevia,true);assert.match(allNodes(tree).find(n=>n.type==='img').props.alt,/Vista de prueba, no publicar/)
 for(const label of ['Descargar PNG','Compartir historia','Copiar etiqueta','Copiar texto']){const b=button(tree,label);assert.equal(b.props.disabled,true);b.props.onClick()}
 await settle();assert.equal(ui.shares.length,0);assert.equal(ui.downloads.length,0);assert.equal(ui.copies.length,0)
})
test('photo customization is transient and re-renders local artwork without modifying the sales API',async()=>{
 const ui=client(),tree=await ready(ui)
 const file=allNodes(tree).find(n=>n.type==='input'&&n.props.type==='file')
 file.props.onChange({target:{files:[new File(['local'],'photo.jpg',{type:'image/jpeg'})]}})
 await settle();ui.render();await settle();let next=ui.render()
 assert.match(content(next),/Tu foto está incluida/);assert.ok(ui.draws.at(-1).p.source);assert.equal(ui.calls.length,1)
 button(next,'Quitar foto').props.onClick();ui.render();await settle();next=ui.render()
 assert.equal(ui.draws.at(-1).p,undefined);assert.doesNotMatch(content(next),/Tu foto está incluida/);assert.equal(ui.calls.length,1)
})

function quarantineFixture(raw=fixture()){
 raw.ventas[1]={...raw.ventas[1],providerReview:true,verifiedGrossMinor:null,verifiedCommissionMinor:null,verifiedCommissionCurrency:null}
 raw.negocio=summary(1.5,null);raw.desglose[0]={plataforma:'Whop',negocio:summary(1,.3)}
 return raw
}
test('held provider credit contributes no financial amounts, sale count, source or week in sharing',()=>{
 const raw=quarantineFixture(),all=project(raw).diciembre
 assert.deepEqual(all.negocio,summary(1.5,null));assert.equal(all.ventas,2);assert.deepEqual(all.fuentes.map(x=>[x.nombre,x.facturacionUSD]),[['Whop',1],['Hotmart',.5]])
 const heldOnly=fixture();for(const i of [0,1])heldOnly.ventas[i]={...heldOnly.ventas[i],providerReview:true,verifiedGrossMinor:null,verifiedCommissionMinor:null,verifiedCommissionCurrency:null}
 heldOnly.negocio=summary(.5,null);heldOnly.desglose=heldOnly.desglose.slice(1)
 assert.ok(project(heldOnly));assert.ok(!project(heldOnly).diciembre.fuentes.some(x=>x.nombre==='Whop'))
 const stale=quarantineFixture();stale.negocio=summary(101.5,null);assert.equal(project(stale),null)
 const fabricated=quarantineFixture();fabricated.ventas[1].verifiedGrossMinor=10000;assert.equal(project(fabricated),null)
 const wrongOrigin=quarantineFixture();wrongOrigin.ventas[1].origin='manual';assert.equal(project(wrongOrigin),null)
})
test('fresh server verification stops stale PNG/native share after a provider hold arrives',async()=>{
 const raw=fixture(),ui=client(raw),tree=await ready(ui)
 const old=button(tree,'Descargar PNG'),oldShare=button(tree,'Compartir historia')
 quarantineFixture(raw);old.props.onClick();await settle()
 assert.equal(ui.downloads.length,0);assert.equal(ui.shares.length,0);assert.equal(ui.calls.length,2)
 oldShare.props.onClick();await settle();assert.equal(ui.shares.length,0)
 ui.render();await settle();const fresh=ui.render()
 assert.match(content(fresh),/resultados cambiaron/)
 assert.match(allNodes(fresh).find(n=>n.type==='img').props.alt,/USD 1,50/)
 button(fresh,'Descargar PNG').props.onClick();await settle();assert.equal(ui.downloads.length,1)
})


test('Academy logo is drawn into the exact 1080x1920 story footer, including QA previews',()=>{
 const v=story.contenidoHistoriaReto(project(fixture()).diciembre,{mostrarFacturacion:true,mostrarComision:false})
 const logo={source:{brand:'academy'},width:800,height:279},f=canvas()
 image.dibujarHistoriaReto(f.ctx,v,{sans:'Arial',editorial:'Georgia'},null,logo)
 const call=f.calls.find(c=>c[0]==='drawImage'&&c[1]===logo.source);assert.ok(call);assert.ok(call[2]>=710&&call[2]+call[4]<=1011&&call[3]>=1615&&call[3]+call[5]<=1710);assert.ok(Math.abs(call[4]/call[5]-800/279)<.001)
 assert.ok(source('src/lib/reto-share-image.ts').includes("img.src='/academy-horizontal-color.png'"))
 const qa=canvas();image.dibujarHistoriaReto(qa.ctx,{...v,vistaPrevia:true},{sans:'Arial',editorial:'Georgia'},null,logo);assert.ok(qa.calls.some(c=>c[0]==='drawImage'&&c[1]===logo.source));assert.match(qa.calls.filter(c=>c[0]==='fillText').map(c=>c[1]).join(' '),/NO PUBLICAR/)
})
