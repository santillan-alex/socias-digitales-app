const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const personal=read('src/app/afiliadas/catalogo-personal/MiCatalogoPersonal.tsx'),hub=read('src/components/MiCatalogoPersonalLink.tsx')
test('affiliate CTA uses the verified official merchant portal and remains commercial-eligible only',()=>{
 for(const source of [personal,hub]) {
  assert.equal((source.match(/https:\/\/whop\.com\/mujerblack\/affiliates/g)||[]).length,1)
  assert.ok(source.includes('target="_blank" rel="noopener noreferrer"'))
  assert.ok(source.includes('Afiliarme a Flor en Whop'))
 }
 assert.match(personal,/\{elegible&&!automatic&&<section aria-label="Afiliación Whop"[^>]*>[\s\S]*?href="https:\/\/whop\.com\/mujerblack\/affiliates"/)
 assert.ok(personal.includes("elegible=inicial.estado==='lista'&&inicial.elegible"))
 assert.ok(hub.indexOf("if(!info.elegible)")<hub.indexOf("https://whop.com/mujerblack/affiliates"))
 assert.ok(hub.includes("Gestionar autorización anterior"))
 assert.ok(hub.includes("if(!catalogoPersonalHabilitado())return null"))
})
