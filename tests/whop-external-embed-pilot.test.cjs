/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server')
function load(file,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const seller='biz_wCQ2aqZn3wJXuV',photo=load('src/lib/whop-photo.ts'),mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-photo':photo}),checkout=load('src/lib/whop-single-checkout.ts',{'./whop-connection':{WHOP_EXPECTED_BUSINESS:seller},'./whop-public-catalog':mirror})
const p=load('src/lib/whop-external-embed-pilot.ts',{'./whop-single-checkout':checkout,'./whop-public-catalog':mirror}),frame=load('src/lib/whop-external-embed-frame.ts')
const e={SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_ENABLED:'true',SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL:p.EXTERNAL_EMBED_URL+'?a=fixture',SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_TUPLES:'prod_A:plan_A,prod_B:plan_B'}
const snap={key:'mujerblack',revision:1,observed_at:'2026-12-02T10:00:00Z',items:[{productId:'prod_A',variantId:'plan_A',title:'Cartera A',priceARS:'1000',productoUrl:'https://whop.com/mujerblack/a'},{productId:'prod_B',variantId:'plan_B',title:'Cartera B',priceARS:'2000',productoUrl:'https://whop.com/mujerblack/b'}]},now=Date.parse(snap.observed_at)
test('explicit off-default gate, exact observed provider entry and allowlisted immutable pairs',()=>{
 assert.equal(p.externalPilotConfig({a:'fixture'},{}),null);assert.ok(p.externalPilotConfig({a:'fixture'},e))
 for(const q of [{a:['fixture','fixture']},{a:'other'},{a:'fixture',extra:'x'},{a:'fixture<script>'},{}])assert.equal(p.externalPilotConfig(q,e),null)
 for(const tuples of ['prod_A:plan_A,prod_A:plan_B','prod_A:plan_A,prod_B:plan_A','prod_A:plan_A,prod_B:plan_B,prod_C:plan_C','prod_A:wrong'])assert.equal(p.externalPilotConfig({a:'fixture'},{...e,SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_TUPLES:tuples}),null)
 assert.equal(p.externalPilotConfig({a:'fixture'},{...e,SOCIAS_WHOP_EXTERNAL_EMBED_PILOT_OBSERVED_URL:'https://other.invalid/?a=fixture'}),null)
})
test('only current mirror exact plans, no price, fail closed stale/mismatch',()=>{
 const cfg=p.externalPilotConfig({a:'fixture'},e),items=p.externalPilotProducts(snap,cfg,now)
 assert.deepEqual(items,[{id:'prod_A',planId:'plan_A',name:'Cartera A'},{id:'prod_B',planId:'plan_B',name:'Cartera B'}])
 assert.deepEqual(p.externalPilotProducts(snap,cfg,now+49*3600000),[])
 assert.deepEqual(p.externalPilotProducts({...snap,items:[snap.items[0],{...snap.items[1],variantId:'plan_other'}]},cfg,now),[])
})
test('iframe exact plan and code before official loader, reject malformed; no form submission',()=>{
 const html=frame.externalPilotFrame('fixture','plan_A');assert.match(html,/data-whop-checkout-plan-id="plan_A" data-whop-affiliate="fixture"/)
 assert.ok(html.indexOf('data-whop-affiliate')<html.indexOf('<script'));assert.match(html,/script async defer src="https:\/\/js.whop.com\/static\/checkout\/loader.js"/)
 assert.match(html,/form-action 'none'/);assert.equal(frame.externalPilotFrame('x"><script>','plan_A'),null);assert.equal(frame.externalPilotFrame('fixture','plan_A"><script>'),null)
})
test('client server-render has no iframe or script before explicit consent',()=>{
 const c=load('src/app/catalogo/whop/referidos/ExternalEmbedTrial.tsx',{'@/lib/whop-external-embed-frame':frame}).default,html=render(React.createElement(c,{code:'fixture',products:[{id:'prod_A',planId:'plan_A',name:'Cartera A'}]}))
 assert.doesNotMatch(html,/<iframe|<script|loader\.js/);assert.match(html,/No voy a completar el pago/);assert.match(html,/disabled=""/)
 const src=fs.readFileSync(path.join(__dirname,'../src/app/catalogo/whop/referidos/ExternalEmbedTrial.tsx'),'utf8')
 assert.match(src,/sandbox="allow-scripts"/);assert.doesNotMatch(src,/allow-same-origin|localStorage|sessionStorage|fetch\(/)
})
