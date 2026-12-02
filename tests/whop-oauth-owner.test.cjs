// Ordinary isolated functional tests; no provider or real credentials.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const source=fs.readFileSync(path.join(__dirname,'../src/lib/whop-oauth-owner.ts'),'utf8'),compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true})
assert.deepEqual(compiled.diagnostics,[]);const m={exports:{}};new Function('module','exports','require',compiled.outputText)(m,m.exports,require);const f=m.exports
test('explicit consent without copied code, disabled configuration and sealed session-bound challenge',()=>{
 const key=crypto.randomBytes(32),a='11111111-1111-4111-8111-111111111111',s='session-fixture',c=f.makeOAuthChallenge(key,a,s),sealed=f.sealChallenge(key,c.stateHash,c.nonce,c.verifier)
 assert.deepEqual(f.openChallenge(key,c.stateHash,sealed),{nonce:c.nonce,verifier:c.verifier})
 assert.equal(f.sessionDigest(key,a,s),c.sessionHash)
 assert.deepEqual(f.parseOAuthConsent({confirmed:true,consentVersion:2,expected:null}),{expected:null})
 assert.equal(f.parseOAuthConsent({confirmed:false,consentVersion:2,expected:null}),null)
 assert.equal(f.parseOAuthIdentityConfig({VERCEL_ENV:'production'}),null)
 const url=new URL(f.authorizeURL({id:'app_fixture',redirect:'https://app.sociasdigitales.com/api/catalogo-personal/whop/vincular/callback'},c))
 assert.equal(url.origin,'https://api.whop.com');assert.equal(url.searchParams.get('scope'),'openid profile');assert.equal(url.searchParams.get('code_challenge_method'),'S256')
})
test('verified ES256 fixture token and matching immutable userinfo identity',()=>{
 const kp=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}),jwk={...kp.publicKey.export({format:'jwk'}),kid:'fixture',alg:'ES256',use:'sig'},now=Math.floor(Date.now()/1000),nonce='fixture-nonce',client='app_fixture',b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
 const body=b64({alg:'ES256',kid:'fixture'})+'.'+b64({iss:f.WHOP_OAUTH_ISSUER,aud:client,sub:'user_fixture',nonce,iat:now,exp:now+300})
 const sig=crypto.sign('sha256',Buffer.from(body),{key:kp.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
 assert.equal(f.verifyWhopIdToken(body+'.'+sig,{keys:[jwk]},client,nonce,now),'user_fixture')
 assert.equal(f.verifiedWhopUserInfo({sub:'user_fixture',preferred_username:'fixture'},'user_fixture'),'fixture')
 assert.equal(f.verifiedWhopUserInfo({sub:'user_fixture'},'user_fixture'),null)
})
test('complete exact production discovery metadata required',()=>{
 const metadata={issuer:f.WHOP_OAUTH_ISSUER,...f.WHOP_OAUTH_ENDPOINTS,id_token_signing_alg_values_supported:['ES256'],code_challenge_methods_supported:['S256'],response_types_supported:['code'],token_endpoint_auth_methods_supported:['client_secret_post']}
 assert.equal(f.productionDiscovery(metadata),true);assert.equal(f.productionDiscovery({...metadata,issuer:'https://example.invalid'}),false)
})
