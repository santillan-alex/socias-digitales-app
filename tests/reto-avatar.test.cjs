/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>deps[n]??require(n),m,m.exports);return m.exports}
const helper=load('src/lib/reto-avatar.ts'),id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',base='https://proyecto-avatar.example.test',prefix=base+'/storage/v1/object/public/avatars/'+id+'/',own=prefix+'avatar-1764815586123.jpg'
test('validates a current own project raster path and known preexisting profile/registration filenames',()=>{
 for(const ext of ['jpg','jpeg','png','webp','PNG'])for(const name of ['avatar-1764815586123','reto-'+other]){const url=prefix+name+'.'+ext;assert.equal(helper.avatarPropioReto(url,id,base+'/'),url)}
 for(const url of [null,undefined,5,'',own.replace(id,other),own.replace(base,'https://foreign.example.test'),own.replace(base,base+':8443'),own.replace('https:','http:'),own.replace('https://','https://x@'),own+'?x=1',own+'#fragment',prefix+'../avatar-5.png',prefix+'x/avatar-5.png',prefix+'avatar-5.svg',prefix+'avatar-5.svg.png',prefix+'reto-abc.png',prefix+'avatar-%35.png',prefix+'avatar-5%2Epng',prefix+'avatar-5.png/',own.replace('/avatars/','/avatars//'),own.replace('/avatars/','/avatars/./'),own.replace('/avatars/','/avatars%2f'),own.replace('/avatars/','/avatars\\'),own.replace('https:',''),own+'\n']){
  assert.equal(helper.avatarPropioReto(url,id,base),null,String(url))
 }
 for(const url of [null,undefined,'http://proyecto-avatar.example.test',base+'/other',base+'?x=1',base+'#x','https://x@proyecto-avatar.example.test'])assert.equal(helper.avatarPropioReto(own,id,url),null)
 assert.equal(helper.avatarPropioReto(own,'invalid',base),null)
})
test('validates local chooser bytes/types, no arbitrary extension or upload permission changes',()=>{
 for(const [type,ext] of [['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']])assert.equal(helper.extensionAvatar(type,helper.AVATAR_MAX_BYTES),ext)
 for(const [type,size] of [['image/svg+xml',200],['image/gif',200],['text/html',10],['toString',2],['image/png',0],['image/png',-1],['image/png',Infinity],['image/png',helper.AVATAR_MAX_BYTES+1]])assert.equal(helper.extensionAvatar(type,size),null)
})
test('avatar is only an image or initial, CTA same-origin fixed profile, nothing remotely proxied',()=>{
 const Component=load('src/components/reto/RetoAvatarNegocio.tsx',{'next/link':{default:({prefetch,...p})=>React.createElement('a',p)},'@/lib/reto-avatar':helper}).default
 const html=avatar=>renderToStaticMarkup(React.createElement(Component,{avatar,nombre:'Érica',className:'fixture-avatar'}))
 const a=html(own);assert.ok(a.includes(own));assert.match(a,/referrerPolicy="no-referrer"/i);assert.match(a,/Cambiar foto/);assert.match(a,/href="\/perfil\?desde=reto-negocio#foto-perfil"/);assert.doesNotMatch(a,/<(?:iframe|object|form)\b|<a[^>]+href="https?:/)
 const b=html(null);assert.match(b,/>É<\/span>/);assert.match(b,/Subir foto/);assert.doesNotMatch(b,/<img/)
})
test('existing own profile flow remains explicit, no new storage/API, exact return path and top save',()=>{
 const source=read('src/app/perfil/PerfilCliente.tsx')
 assert.match(source,/id="foto-perfil"/);assert.match(source,/form="perfil-formulario"/);assert.match(source,/Foto elegida\. Guardá los cambios/);assert.match(source,/href=\{RETO_NEGOCIO_URL\}/)
 assert.match(source,/const nombreArchivo = `\${user\.id}\/avatar-/)
 assert.match(source,/storage\.from\('avatars'\)\.upload/);assert.match(source,/\.eq\('id', user\.id\)/)
 assert.equal(helper.RETO_NEGOCIO_URL,'/reto-diciembre?paso=negocio')
})
