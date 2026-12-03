/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const read = file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
function load(file,mocks={}){
  const m={exports:{}}
  const code=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
  new Function('require','module','exports',code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),m,m.exports)
  return m.exports
}
const farmasi=load('src/lib/farmasi-registration.ts')
const img=({priority,...props})=>{void priority;return React.createElement('img',props)}
function mocks(react=React, authError=null){
  const calls=[]
  let sdkLoaded=0
  const router={push:r=>calls.push(['push',r]),refresh:()=>calls.push(['refresh'])}
  const deps={
    react, 'next/navigation':{useRouter:()=>router}, 'next/image':{default:img},
    '@/lib/farmasi-registration':farmasi,
    '@/lib/farmasi-request-client':{continuarAutenticacionFarmasi:async()=>{calls.push(['farmasi']);return '/classroom?espacio=farmasi'}},
    '@/components/RetoDiciembreCover':{default:()=>React.createElement('span',{'data-retocover':true})},
  }
  Object.defineProperty(deps,'@/lib/supabase/client',{enumerable:true,get(){
    sdkLoaded++
    return {createClient:()=>({auth:{signInWithPassword:async d=>{calls.push(['sign-in',d]);return {error:authError}}}})}
  }})
  return {deps,calls,sdkLoaded:()=>sdkLoaded}
}
function find(node,predicate){
  if(!React.isValidElement(node))return null
  if(predicate(node))return node
  for(const child of React.Children.toArray(node.props.children)){const result=find(child,predicate);if(result)return result}
  return null
}
test('login inicial SSR muestra el formulario antes de cargar JS y respeta el contexto de la primera query',async()=>{
  const m=mocks(),Form=load('src/app/login/LoginForm.tsx',m.deps).default
  const Page=load('src/app/login/page.tsx',{'./LoginForm':{default:Form}}).default
  for(const [query,expected,cover] of [
    [{},'Tu espacio',false],
    [{next:'/registro/farmasi'},'Socias Farmasi',false],
    [{next:'/registro/reto-diciembre'},'Reto Diciembre',true],
    [{next:['/registro/reto-diciembre','/registro/farmasi']},'Reto Diciembre',true],
  ]){
    const html=renderToStaticMarkup(await Page({searchParams:Promise.resolve(query)}))
    assert.match(html,/<form/)
    assert.match(html,/id="login-email"/)
    assert.match(html,/id="login-password"/)
    assert.ok(html.includes(expected))
    assert.equal(html.includes('data-retocover'),cover)
  }
  assert.equal(m.sdkLoaded(),0)
  assert.equal(m.calls.length,0)
  assert.doesNotMatch(read('src/app/login/LoginForm.tsx'),/useSearchParams|Suspense/)
})
test('inicio de sesión carga SDK solo al interactuar, normaliza email y conserva destino y error',async()=>{
  for(const [destino,esperado,error] of [
    ['/perfil','/perfil',null],
    [null,'/',null],
    ['https://example.test','/',null],
    ['/registro/reto-diciembre','/registro/reto-diciembre',null],
    ['/perfil',null,{code:'email_not_confirmed'}],
  ]){
    let n=0
    const estado=['  SOCIA@EXAMPLE.TEST  ','test-password']
    const react={...React,useState(initial){const i=n++;if(estado[i]===undefined)estado[i]=initial;return [estado[i],v=>{estado[i]=v}]}}
    const m=mocks(react,error), Form=load('src/app/login/LoginForm.tsx',m.deps).default
    const tree=Form({destinoSolicitado:destino})
    assert.equal(m.sdkLoaded(),0)
    const form=find(tree,x=>x.type==='form')
    await form.props.onSubmit({preventDefault(){}})
    assert.equal(m.sdkLoaded(),1)
    assert.deepEqual(m.calls[0],['sign-in',{email:'socia@example.test',password:'test-password'}])
    assert.deepEqual(m.calls.slice(1),esperado?[['push',esperado],['refresh']]:[])
    if(error)assert.match(estado[2],/confirmar tu email/)
    assert.equal(estado[3],false)
  }
})
test('Farmasi sólo solicita después de autenticación exitosa, sin cambiar el destino oficial',async()=>{
  const originalWindow=global.window
  try{
    for (const error of [null,{code:'invalid_credentials'}]){
      let i=0
      const react={...React,useState(initial){const j=i++;return [j===0?'socia@example.test':j===1?'test-password':initial,()=>{}]}}
      const m=mocks(react,error), Form=load('src/app/login/LoginForm.tsx',m.deps).default
      global.window={location:{replace:value=>m.calls.push(['replace',value])}}
      await find(Form({destinoSolicitado:'/registro/farmasi'}),n=>n.type==='form').props.onSubmit({preventDefault(){}})
      assert.deepEqual(m.calls.map(c=>c[0]),error?['sign-in']:['sign-in','farmasi','replace'])
      if(!error)assert.equal(m.calls[2][1],'/classroom?espacio=farmasi')
    }
  }finally{if(originalWindow===undefined)delete global.window;else global.window=originalWindow}
})
test('logo responsive comparte un único preload y conserva ambos diseños por breakpoint',()=>{
 for(const file of ['src/app/login/LoginForm.tsx','src/app/registro/page.tsx']){
  const text=read(file)
  const tags=[...text.matchAll(/<Image\b[^>]*src="\/academy-stacked-color\.png"[^>]*\/>/g)].map(m=>m[0])
  assert.equal(tags.length,2)
  assert.equal(tags.filter(t=>/\bpriority\b/.test(t)).length,1)
  for(const tag of tags)assert.match(tag,/sizes="\(min-width: 1024px\) 208px, 176px"/)
 }
})
