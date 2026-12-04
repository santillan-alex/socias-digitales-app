/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const conn={WHOP_EXPECTED_BUSINESS:'biz_fixture'},photo=load('src/lib/whop-photo.ts'),mirror=load('src/lib/whop-public-catalog.ts',{'./whop-connection':conn,'./whop-photo':photo})
const now=Date.parse('2026-12-03T10:00:00Z')
function fixture(){
 const items=Array.from({length:139},(_,i)=>({productId:'prod_fixture'+i,variantId:'plan_fixture'+i,title:'Cartera de muestra '+i,priceARS:'65000',...(i%13===0?{}:{productoUrl:'https://whop.com/mujerblack/fixture-'+i})}))
 return {key:mirror.WHOP_MIRROR_KEY,revision:4,observed_at:new Date(now).toISOString(),items}
}
let reads=0
const rules=load('src/lib/whop-single-checkout.ts',{'./whop-connection':conn,'./whop-public-catalog':{...mirror,mirrorSnapshot(...args){reads++;return mirror.mirrorSnapshot(...args)}}})
function oldIds(raw,ids,limit,when=now){return [...new Set(ids)].slice(0,limit).filter(id=>!!rules.checkoutTuple(raw,id,when))}
test('bulk render is exactly equivalent for a 139 item catalogue and preserves ordering, missing URLs, duplicates and old caps',()=>{
 const raw=fixture(),ids=['prod_unknown',...raw.items.map(p=>p.productId).reverse(),'prod_fixture45','invalid']
 for(const limit of [60,mirror.WHOP_MIRROR_MAX]){
  const expected=oldIds(raw,ids,limit);reads=0
  assert.deepEqual(rules.checkoutProductIds(raw,ids,limit,now),expected)
  assert.equal(reads,1,'validate and project the whole snapshot once')
  assert.ok(expected.length>0)
  assert.equal(expected.includes('prod_unknown'),false)
  assert.equal(expected.includes('prod_fixture13'),false)
 }
})
test('empty, expired, future or malformed snapshots still fail closed for every requested card',()=>{
 const raw=fixture(),ids=raw.items.map(p=>p.productId),invalidRows=[
  {...raw.items[0],productId:'bad-product'},
  {...raw.items[0],variantId:raw.items[1].variantId},
  {...raw.items[0],productId:raw.items[1].productId},
  {...raw.items[0],productoUrl:'https://whop.com/other/fixture-0'},
  {...raw.items[0],priceARS:'not-a-price'},
  {...raw.items[0],ownerId:'unexpected'},
 ]
 for(const bad of [null,{...raw,key:'other'},{...raw,items:[]},
  {...raw,observed_at:new Date(now-mirror.WHOP_MIRROR_TTL-1).toISOString()},
  {...raw,observed_at:new Date(now+60001).toISOString()},
  ...invalidRows.map(r=>({...raw,items:[r,...raw.items.slice(1)]}))]){
  assert.deepEqual(oldIds(bad,ids,mirror.WHOP_MIRROR_MAX),[])
  reads=0;assert.deepEqual(rules.checkoutProductIds(bad,ids,mirror.WHOP_MIRROR_MAX,now),[]);assert.equal(reads,1)
 }
})
test('each invocation honors the time and current snapshot with no reuse or cache between requests',()=>{
 const raw=fixture(),ids=['prod_fixture1','prod_fixture2']
 assert.deepEqual(rules.checkoutProductIds(raw,ids,60,now),ids)
 const changed={...raw,revision:raw.revision+1,items:raw.items.filter(p=>p.productId!=='prod_fixture1')}
 assert.deepEqual(rules.checkoutProductIds(changed,ids,60,now),['prod_fixture2'])
 assert.deepEqual(rules.checkoutProductIds(raw,ids,60,now+mirror.WHOP_MIRROR_TTL+1),[])
 assert.deepEqual(rules.checkoutProductIds(raw,[],60,now),[])
})
