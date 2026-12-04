/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8')
function load(p,deps){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
test('the unused access-level QA route and its simulated role selector are absent from the release; legacy pages only redirect',()=>{
 assert.equal(fs.existsSync(path.join(root,'src/app/preview/accesos/page.tsx')),false)
 assert.equal(fs.existsSync(path.join(root,'src/app/preview/accesos/AccesosPreview.tsx')),false)
 for(const [name,dest] of [['admin','/admin'],['usuario','/inicio'],['lanzamiento','/lanzamiento']]){
  let actual=null;const page=load('src/app/preview/'+name+'/page.tsx',{'next/navigation':{redirect:v=>{actual=v}}});page.default();assert.equal(actual,dest)
 }
})
test('legacy preview paths redirect to real routes; nonexistent QA paths fail closed without accessing user data',async()=>{
 let auth=0,passes=0
 class NR extends Response{static next(){passes++;return new NR(null)}static redirect(url){return new NR(null,{status:307,headers:{location:String(url)}})}}
 const m=load('src/proxy.ts',{'@supabase/ssr':{createServerClient(){auth++;throw Error('unexpected session read')}},'next/server':{NextResponse:NR},'@/lib/access':{},'@/lib/perfil-preguntas':{},'@/lib/farmasi-registration':{},'@/lib/class-access':{},'@/lib/reto-diciembre-segment':{}})
 const base='https://fixture.invalid',req=pathname=>({url:base+pathname,nextUrl:{pathname}})
 for(const [pathname,target] of [['/preview/admin','/admin'],['/preview/usuario','/inicio'],['/preview/lanzamiento','/lanzamiento']]){const r=await m.proxy(req(pathname));assert.equal(r.status,307);assert.equal(r.headers.get('location'),base+target)}
 for(const pathname of ['/preview','/preview/accesos','/preview/qa-fixture']){const r=await m.proxy(req(pathname));assert.equal(r.status,404);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(await r.text(),'')}
 assert.equal(auth,0);assert.equal(passes,0)
 assert.doesNotMatch(read('src/proxy.ts'),/pathname\.startsWith\('\/preview'\)\) return supabaseResponse/)
})
