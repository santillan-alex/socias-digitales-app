const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const source=fs.readFileSync(path.join(__dirname,'../src/lib/reto-whatsapp-group-server.ts'),'utf8'),m={exports:{}}
new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n==='server-only'?{}:require(n),m,m.exports)
const {grupoWhatsAppRetoValido,leerGrupoWhatsAppReto}=m.exports,token='ABCDEFGHIJKLMNOPQRSTUV',valid='https://chat.whatsapp.com/'+token

test('only canonical HTTPS WhatsApp group invitation path is accepted, optional tracking stripped, no invented URL',()=>{
 assert.equal(grupoWhatsAppRetoValido(valid),valid);assert.equal(grupoWhatsAppRetoValido(valid+'/'),valid);assert.equal(grupoWhatsAppRetoValido(valid+'?mode=ems_copy_t'),valid);assert.equal(grupoWhatsAppRetoValido(valid+'?mode=wwt#share'),valid);assert.equal(grupoWhatsAppRetoValido(valid+'#foo'),valid);assert.equal(grupoWhatsAppRetoValido('https://chat.whatsapp.com/0123456789ab_C-d'),'https://chat.whatsapp.com/0123456789ab_C-d')
 for(const raw of [undefined,null,'',' https://chat.whatsapp.com/'+token,'http://chat.whatsapp.com/'+token,'https://chat.whatsapp.com.evil.invalid/'+token,'https://www.chat.whatsapp.com/'+token,'https://chat.whatsapp.com:443/'+token,'https://user@chat.whatsapp.com/'+token,'https://chat.whatsapp.com/'+token+'/otra','https://chat.whatsapp.com/otro/../'+token,'https://chat.whatsapp.com/%41'+token,'https://chat.whatsapp.com/'+token+'\n','https://chat.whatsapp.com/123','https://chat.whatsapp.com/'+('A'.repeat(65)),'https://wa.me/'+token,'javascript:alert(1)'])assert.equal(grupoWhatsAppRetoValido(raw),null,String(raw))
 assert.equal(leerGrupoWhatsAppReto({}),null);assert.equal(leerGrupoWhatsAppReto({NEXT_PUBLIC_SOCIAS_RETO_WHATSAPP_GROUP_URL:valid}),null);assert.equal(leerGrupoWhatsAppReto({SOCIAS_RETO_WHATSAPP_GROUP_URL:valid+'?mode=wwt'}),valid)
 assert.match(source,/import 'server-only'/)
})
