/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
function load(p,deps={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>Object.hasOwn(deps,n)?deps[n]:require(n),m,m.exports);return m.exports}
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222',whopId='user_ownership',clientId='app_fixture',origin='https://app.sociasdigitales.com',callback=origin+'/api/whop/callback'
const env={VERCEL_ENV:'production',SOCIAS_WHOP_OAUTH_ENABLED:'true',WHOP_OAUTH_CLIENT_ID:clientId,WHOP_OAUTH_CLIENT_SECRET:'synthetic-confidential-key',WHOP_OAUTH_REDIRECT_URI:callback}
const experience=load('src/lib/reto-experience.ts',{'server-only':{}})
const digest=v=>crypto.createHash('sha256').update(v).digest('hex')
function fixture(options={}){
 const data={state:null,identity:null,lastState:null,providerCalls:[],writes:[],authReads:0},setting={owner:ownerId,session:sessionId,active:true,cohort:'aprobada',...options}
 function project(row,columns){return row&&columns!=='*'?Object.fromEntries(columns.split(',').map(k=>[k,row[k]])):row&&{...row}}
 function query(table){let action='select',value,columns='*';const filters=[]
  const builder={select(c){columns=c;return builder},eq(k,v){filters.push(r=>r?.[k]===v);return builder},is(k,v){filters.push(r=>r?.[k]===v);return builder},gt(k,v){filters.push(r=>r?.[k]>v);return builder},upsert(v){action='upsert';value=v;return builder},insert(v){action='insert';value=v;return builder},update(v){action='update';value=v;return builder},delete(){action='delete';return builder},async maybeSingle(){
   const key=table==='whop_oauth_link_states'?'state':table==='whop_oauth_verified_identities'?'identity':null;assert.ok(key,'Only OAuth tables are used')
   if(setting.dbFailure)return {data:null,error:{message:'private database failure'}}
   const row=data[key],matches=row&&filters.every(f=>f(row))
   if(action==='upsert'){data[key]={...value};data.lastState={...value};data.writes.push({table,action,value:{...value}});return {data:project(value,columns),error:null}}
   if(action==='insert'){if(row||setting.alreadyBoundOtherOwner)return {data:null,error:{message:'private conflict'}};data[key]={...value};data.writes.push({table,action,value:{...value}});return {data:project(value,columns),error:null}}
   if(action==='update'){if(!matches)return {data:null,error:null};data[key]={...row,...value};data.writes.push({table,action,value:{...value}});return {data:project(data[key],columns),error:null}}
   if(action==='delete'){if(matches)data[key]=null;return {data:matches?project(row,columns):null,error:null}}
   return {data:matches?project(row,columns):null,error:null}
  }};return builder
 }
 const admin={from:query,rpc:async(name,args)=>{assert.equal(name,'whop_oauth_session_is_active');assert.deepEqual(args,{p_owner:setting.owner,p_session:setting.session});return {data:setting.active,error:null}}}
 const session={auth:{getUser:async()=>{data.authReads++;return {data:{user:setting.noSession?null:{id:setting.owner,is_anonymous:setting.anonymous??false,email_confirmed_at:setting.unconfirmed?null:'2026-01-01T00:00:00Z'}},error:setting.authError??null}},getClaims:async()=>({data:{claims:{sub:setting.claimOwner??setting.owner,session_id:setting.session}},error:setting.claimError??null})}}
 const deps={'./reto-experience':{...experience,retoExperienciaNuevaPara:()=>!setting.nonPilot},'./reto-encuesta-access':{encuestaRetoPara:()=>!setting.surveyUnavailable},'server-only':{},'next/navigation':{unstable_rethrow(){}},'./supabase/server':{createClient:async()=>session},'./supabase/admin':{createAdminClient:()=>admin},'./reto-diciembre-server':{estadoRetoDiciembre:async()=>({estado:setting.cohort,usuariaId:setting.cohortOwner??setting.owner})}}
 const api=load('src/lib/whop-oauth-server.ts',deps)
 const transport=async(raw,request)=>{
  const url=new URL(raw);data.providerCalls.push({url,request});assert.equal(url.origin,'https://api.whop.com');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store')
  if(setting.providerThrow)throw Error('private-secret-transport')
  if(setting.providerStatus)return Response.json({private:'never exposed'},{status:setting.providerStatus})
  if(url.pathname==='/oauth/token'){
   assert.equal(request.method,'POST');const body=JSON.parse(request.body);assert.deepEqual(Object.keys(body).sort(),['client_id','client_secret','code','code_verifier','grant_type','redirect_uri']);assert.equal(body.client_id,clientId);assert.equal(body.client_secret,env.WHOP_OAUTH_CLIENT_SECRET);assert.equal(body.code_verifier,data.lastState.pkce_verifier);assert.equal(body.redirect_uri,callback);assert.equal(body.grant_type,'authorization_code')
   return Response.json(setting.tokens??{access_token:'synthetic-access',refresh_token:'synthetic-refresh',token_type:'Bearer',expires_in:3600,id_token:'forged.and.ignored'})
  }
  assert.equal(request.method,'GET');assert.equal(request.headers.Authorization,'Bearer synthetic-access')
  if(url.pathname==='/oauth/userinfo')return Response.json(setting.info??{sub:whopId,preferred_username:'not-used-for-ownership',email:'not-persisted@example.invalid'})
  if(url.pathname==='/api/v1/users/me'){assert.equal(url.searchParams.get('include_balance'),'false');if(setting.revokeDuringProvider)setting.active=false;if(setting.revokeCohortDuringProvider)setting.cohort='revocada';return Response.json(setting.me??{id:whopId,username:'not-used-for-ownership',email:'not-persisted@example.invalid'})}
  throw Error('Unexpected provider request')
 }
 const callbackRequest=state=>new Request(callback+'?'+new URLSearchParams({code:'synthetic-code',state}))
 async function start(){const r=await api.iniciarConexionWhop(env);assert.equal(r.status,303);return new URL(r.url).searchParams.get('state')}
 return {api,data,setting,transport,start,callbackRequest}
}
async function processConfig(fn,extra={}){
 const configured={...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:undefined,SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS:undefined,...extra},old={}
 for(const [k,v] of Object.entries(configured)){old[k]=process.env[k];if(v===undefined)delete process.env[k];else process.env[k]=v}
 try{return await fn()}finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
}
test('production configuration is closed by default and cannot redirect to another provider, app origin or preview',async()=>{
 const f=fixture();assert.equal(f.api.whopOAuthDisponible(env),true)
 for(const patch of [{SOCIAS_WHOP_OAUTH_ENABLED:'false'},{VERCEL_ENV:'preview'},{WHOP_OAUTH_CLIENT_ID:'biz_not_app'},{WHOP_OAUTH_CLIENT_SECRET:''},{WHOP_OAUTH_REDIRECT_URI:'https://other.invalid/callback'}]){assert.equal(f.api.whopOAuthDisponible({...env,...patch}),false);assert.deepEqual(await f.api.iniciarConexionWhop({...env,...patch}),{status:404})}
 assert.equal(f.data.authReads,0);assert.equal(f.data.writes.length,0)
})
test('start requires verified current owner/session and stores only a hashed random state with private PKCE verifier',async()=>{
 for(const opts of [{noSession:true},{anonymous:true},{unconfirmed:true},{authError:{}},{claimError:{}},{claimOwner:'33333333-3333-4333-8333-333333333333'},{session:'invalid'},{active:false}]){const f=fixture(opts);assert.equal((await f.api.iniciarConexionWhop(env)).status,401);assert.equal(f.data.writes.length,0)}
 const f=fixture(),state=await f.start(),row=f.data.state
 assert.match(state,/^[A-Za-z0-9_-]{43}$/);assert.equal(row.state_digest,digest(state));assert.equal(row.session_digest,digest(sessionId));assert.equal(JSON.stringify(row).includes(state),false);assert.equal(Date.parse(row.expires_at)-Date.parse(row.created_at),600000)
 const result=await f.api.iniciarConexionWhop(env),url=new URL(result.url);assert.equal(url.origin,'https://api.whop.com');assert.equal(url.pathname,'/oauth/authorize');assert.equal(url.searchParams.get('redirect_uri'),callback);assert.equal(url.searchParams.get('scope'),'openid profile');assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(url.searchParams.get('code_challenge'),crypto.createHash('sha256').update(f.data.state.pkce_verifier).digest('base64url'));assert.notEqual(url.searchParams.get('state'),state)
})
test('only a valid own Reto inscription can start, read or finish ownership; pending OAuth assigns no access',async()=>{
 for(const cohort of ['revocada','sin_solicitud','sin_sesion','sin_confirmar','encuesta','inactiva','admin','error','deshabilitado']){
  const f=fixture({cohort});assert.deepEqual(await f.api.iniciarConexionWhop(env),{status:401});assert.equal(f.data.state,null);assert.equal(f.data.writes.length,0)
  await processConfig(async()=>{assert.equal(await f.api.whopOAuthDisponibleParaMi(),false);assert.equal(await f.api.leerMiIdentidadWhopVerificada(),null)})
 }
 const pending=fixture({cohort:'pendiente'}),pendingState=await pending.start();assert.equal((await pending.api.completarConexionWhop(pending.callbackRequest(pendingState),env,pending.transport)).status,303);assert.equal(pending.setting.cohort,'pendiente')
 for(const opts of [{nonPilot:true},{surveyUnavailable:true}])assert.equal((await fixture(opts).api.iniciarConexionWhop(env)).status,401)
 const foreign=fixture({cohortOwner:'33333333-3333-4333-8333-333333333333'});assert.equal((await foreign.api.iniciarConexionWhop(env)).status,401)
 const f=fixture(),state=await f.start();f.setting.cohort='inactiva';assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),env,f.transport)).status,401);assert.equal(f.data.providerCalls.length,0);assert.equal(f.data.identity,null)
 assert.ok(f.data.writes.every(x=>x.table==='whop_oauth_link_states'))
})
test('optional owner pilot gates start, reader and callback without changing the Whop client or choosing owner from input',async()=>{
 const ownPilot={...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:ownerId},otherPilot={...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:'33333333-3333-4333-8333-333333333333'}
 for(const pilot of [otherPilot,{...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:''},{...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:'not-a-user'}]){
  const f=fixture();assert.equal((await f.api.iniciarConexionWhop(pilot)).status,401);assert.equal(await f.api.whopOAuthDisponibleParaMi(pilot),false);assert.equal(f.data.writes.length,0)
 }
 const f=fixture(),r=await f.api.iniciarConexionWhop(ownPilot),url=new URL(r.url),state=url.searchParams.get('state');assert.equal(r.status,303);assert.equal(url.searchParams.get('client_id'),clientId);assert.equal(f.data.state.owner_id,ownerId);assert.equal(f.data.state.client_id,clientId);assert.equal(await f.api.whopOAuthDisponibleParaMi(ownPilot),true)
 assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),otherPilot,f.transport)).status,401);assert.equal(f.data.providerCalls.length,0)
 assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),ownPilot,f.transport)).status,303)
 await processConfig(async()=>assert.deepEqual(await f.api.leerMiIdentidadWhopVerificada(),{ownerId,userId:whopId}),{SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:ownerId})
 await processConfig(async()=>assert.equal(await f.api.leerMiIdentidadWhopVerificada(),null),{SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:otherPilot.SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID})
 assert.equal(f.data.identity.whop_user_id,whopId,'Pilot masking does not erase ownership or alter affiliation')
})
test('explicit OAuth allowlist works for both owners and fails closed before any provider call',async()=>{
 const second='33333333-3333-4333-8333-333333333333',third='44444444-4444-4444-8444-444444444444'
 const flags={...env,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:ownerId,SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS:`${ownerId},${second}`}
 for(const id of [ownerId,second]){
  const f=fixture({owner:id,cohort:'pendiente'}),start=await f.api.iniciarConexionWhop(flags)
  assert.equal(start.status,303);assert.equal(f.data.state.owner_id,id);assert.equal(await f.api.whopOAuthDisponibleParaMi(flags),true)
  const state=new URL(start.url).searchParams.get('state')
  const restricted={...flags,SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS:ownerId,SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID:second}
  assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),restricted,f.transport)).status,401)
  assert.equal(f.data.providerCalls.length,0);assert.ok(f.data.state)
  assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),flags,f.transport)).status,303)
  await processConfig(async()=>assert.deepEqual(await f.api.leerMiIdentidadWhopVerificada(),{ownerId:id,userId:whopId}),flags)
  assert.equal(f.setting.cohort,'pendiente')
 }
 for(const [id,list] of [[third,`${ownerId},${second}`],[ownerId,''],[ownerId,`${ownerId},`],[ownerId,`${ownerId},${ownerId}`],[ownerId,second],[ownerId,`${ownerId},invalid`]]){
  const f=fixture({owner:id}),config={...flags,SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS:list}
  assert.equal((await f.api.iniciarConexionWhop(config)).status,401);assert.equal(await f.api.whopOAuthDisponibleParaMi(config),false);assert.equal(f.data.writes.length,0)
 }
})
test('callback consumes state exactly once, obtains exact Whop identity through server reads and persists no tokens or email',async()=>{
 const f=fixture(),state=await f.start(),r=await f.api.completarConexionWhop(f.callbackRequest(state),env,f.transport)
 assert.deepEqual(r,{status:303,url:origin+'/afiliadas/catalogo-personal?whop=connected'});assert.equal(f.data.state,null);assert.equal(f.data.providerCalls.length,3);assert.equal(f.data.identity.whop_user_id,whopId);assert.equal(f.data.identity.owner_id,ownerId);assert.equal(Date.parse(f.data.identity.expires_at)-Date.parse(f.data.identity.verified_at),30*86400000)
 assert.doesNotMatch(JSON.stringify(f.data.identity),/synthetic-access|synthetic-refresh|forged|email|not-used/)
 assert.deepEqual(await f.api.completarConexionWhop(f.callbackRequest(state),env,f.transport),{status:400});assert.equal(f.data.providerCalls.length,3)
 await processConfig(async()=>assert.deepEqual(await f.api.leerMiIdentidadWhopVerificada(),{userId:whopId,ownerId}))
})
test('state belongs to one owner, session, client, callback, issuer and ten-minute window before exchange',async()=>{
 const patches=[{owner_id:'33333333-3333-4333-8333-333333333333'},{session_digest:digest('other')},{client_id:'app_other'},{issuer:'https://evil.invalid'},{redirect_uri:'https://evil.invalid'},{pkce_verifier:'short'},{nonce:'short'},{created_at:new Date(Date.now()+60000).toISOString()},{expires_at:new Date(Date.now()-1).toISOString()}]
 for(const patch of patches){const f=fixture(),state=await f.start();Object.assign(f.data.state,patch);assert.equal((await f.api.completarConexionWhop(f.callbackRequest(state),env,f.transport)).status,400);assert.equal(f.data.providerCalls.length,0);assert.equal(f.data.identity,null)}
 const changed=fixture(),s=await changed.start();changed.setting.session='33333333-3333-4333-8333-333333333333';assert.equal((await changed.api.completarConexionWhop(changed.callbackRequest(s),env,changed.transport)).status,400);assert.equal(changed.data.providerCalls.length,0)
})
test('callback rejects query injection, errors, duplicate parameters and foreign issuer without provider calls',async()=>{
 for(const query of ['state=x&code=x','state='+('a'.repeat(43))+'&code=a&code=b','state='+('a'.repeat(43))+'&code=a&iss=https://evil.invalid','state='+('a'.repeat(43))+'&code=a&redirect_uri=https://evil.invalid','state='+('a'.repeat(43))+'&code=a&error=denied']){const f=fixture();assert.equal((await f.api.completarConexionWhop(new Request(callback+'?'+query),env,f.transport)).status,400);assert.equal(f.data.providerCalls.length,0)}
})
test('provider errors, malformed tokens and different userinfo/current-user subjects never persist identity',async()=>{
 const opts=[{providerStatus:403},{providerThrow:true},{tokens:{access_token:'synthetic-access',token_type:'mac',expires_in:3600}},{tokens:{access_token:'synthetic-access',token_type:'Bearer',expires_in:0}},{info:{sub:'not-user'}},{me:{id:'user_other'}},{revokeDuringProvider:true},{revokeCohortDuringProvider:true}]
 for(const option of opts){const f=fixture(option),s=await f.start(),r=await f.api.completarConexionWhop(f.callbackRequest(s),env,f.transport);assert.ok([401,502,503].includes(r.status));assert.equal(f.data.state,null);assert.equal(f.data.identity,null);assert.doesNotMatch(JSON.stringify(r),/private|synthetic|code|token|secret/)}
})
test('existing or concurrently claimed different identity cannot be overwritten by reconnecting',async()=>{
 for(const patch of [{whop_user_id:'user_other'},{client_id:'app_other'},{issuer:'https://other.invalid'},{revoked_at:new Date().toISOString()}]){const f=fixture(),s=await f.start();f.data.identity={owner_id:ownerId,whop_user_id:whopId,issuer:'https://api.whop.com',client_id:clientId,revoked_at:null,...patch};const before={...f.data.identity};assert.equal((await f.api.completarConexionWhop(f.callbackRequest(s),env,f.transport)).status,409);assert.deepEqual(f.data.identity,before)}
 const f=fixture({alreadyBoundOtherOwner:true}),s=await f.start();assert.equal((await f.api.completarConexionWhop(f.callbackRequest(s),env,f.transport)).status,409);assert.equal(f.data.identity,null)
})
test('identity reader rejects expired, revoked, foreign and malformed records and has no email or profile fallback',async()=>{
 await processConfig(async()=>{
  for(const patch of [{owner_id:'33333333-3333-4333-8333-333333333333'},{whop_user_id:'bad'},{issuer:'https://other.invalid'},{client_id:'app_other'},{revoked_at:new Date().toISOString()},{verified_at:new Date(Date.now()+10000).toISOString()},{expires_at:new Date(Date.now()-1).toISOString()},{expires_at:new Date(Date.now()+31*86400000).toISOString()}]){const f=fixture();f.data.identity={owner_id:ownerId,whop_user_id:whopId,issuer:'https://api.whop.com',client_id:clientId,verified_at:new Date(Date.now()-10000).toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),revoked_at:null,...patch};assert.equal(await f.api.leerMiIdentidadWhopVerificada(),null)}
 })
})
test('connect route is POST-only, checks exact origin and empty body before creating protocol state',async()=>{
 let starts=0;const route=load('src/app/api/whop/connect/route.ts',{'@/lib/whop-oauth-server':{iniciarConexionWhop:async()=>{starts++;return {status:303,url:'https://api.whop.com/oauth/authorize?state=synthetic'}}}})
 assert.equal(route.GET,undefined)
 for(const r of [new Request(origin+'/api/whop/connect',{method:'POST'}),new Request(origin+'/api/whop/connect?owner=other',{method:'POST',headers:{origin}}),new Request('https://other.invalid/api/whop/connect',{method:'POST',headers:{origin}}),new Request(origin+'/api/whop/connect',{method:'POST',headers:{origin:'https://other.invalid'}}),new Request(origin+'/api/whop/connect',{method:'POST',headers:{origin},body:'owner=other'})])assert.ok([400,403].includes((await route.POST(r)).status))
 assert.equal(starts,0);const r=await route.POST(new Request(origin+'/api/whop/connect',{method:'POST',headers:{origin}}));assert.equal(r.status,303);assert.equal(starts,1);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('referrer-policy'),'no-referrer')
})
test('callback revalidates cohort association only after confirmed OAuth ownership and keeps protocol data private',async()=>{
 let result={status:400},calls=0,linked={status:200,diagnostic:'connection_verified'};const route=load('src/app/api/whop/callback/route.ts',{'next/navigation':{unstable_rethrow(){}},'@/lib/whop-oauth-server':{completarConexionWhop:async()=>result},'@/lib/whop-single-affiliate-server':{revalidarMiConexionWhopReto:async()=>{calls++;return linked}}})
 assert.equal(route.POST,undefined);assert.equal((await route.GET(new Request(callback))).status,400);assert.equal(calls,0)
 result={status:303,url:origin+'/afiliadas/catalogo-personal?whop=connected'};const r=await route.GET(new Request(callback));assert.equal(r.status,303);assert.equal(calls,1);assert.equal(r.headers.get('location'),result.url);assert.equal(r.headers.get('referrer-policy'),'no-referrer');linked={status:409,diagnostic:'reto_activation_unconfirmed'};const pending=await route.GET(new Request(callback));assert.equal(new URL(pending.headers.get('location')).searchParams.get('whop'),'verification_pending')
})
test('migration has server-only RLS, unique identities, bounded state and a restricted live-session bridge',()=>{
 const sql=read('supabase/migrations/20261202211225_whop_oauth_verified_user_identity.sql')
 assert.equal((sql.match(/enable row level security/g)||[]).length,2);assert.match(sql,/unique \(issuer,client_id,whop_user_id\)/);assert.match(sql,/expires_at=created_at\+interval '10 minutes'/);assert.match(sql,/delete returning/i);assert.match(sql,/security definer set search_path=''/);assert.match(sql,/s\.id=p_session and s\.user_id=p_owner/);assert.match(sql,/s\.not_after>statement_timestamp\(\)/)
 assert.match(sql,/revoke all on function public\.whop_oauth_session_is_active\(uuid,uuid\) from public,anon,authenticated,service_role/);assert.match(sql,/grant execute on function public\.whop_oauth_session_is_active\(uuid,uuid\) to service_role/);assert.doesNotMatch(sql,/create policy|grant[^;]+to (?:anon|authenticated)|access_token\s+text|refresh_token\s+text/i)
})

test('callback tolerates one bounded opaque Whop tracking parameter without trusting, persisting or forwarding it',async()=>{
 const opaque='synthetic.opaque/+-_=!'.repeat(9).slice(0,178);assert.equal(opaque.length,178)
 const f=fixture({cohort:'pendiente'}),state=await f.start(),url=new URL(f.callbackRequest(state).url);url.searchParams.set('_swuid',opaque)
 const result=await f.api.completarConexionWhop(new Request(url),env,f.transport)
 assert.equal(result.status,303);assert.equal(f.data.state,null);assert.equal(f.data.identity.whop_user_id,whopId);assert.equal(f.setting.cohort,'pendiente')
 assert.equal(JSON.stringify(f.data.writes).includes(opaque),false);assert.equal(JSON.stringify(f.data.providerCalls).includes(opaque),false);assert.equal(JSON.stringify(result).includes(opaque),false)
 for(const value of ['', 'x'.repeat(513),'non-ascii-ñ','control\nvalue','two words']){const bad=fixture(),state=await bad.start(),url=new URL(bad.callbackRequest(state).url);url.searchParams.set('_swuid',value);assert.equal((await bad.api.completarConexionWhop(new Request(url),env,bad.transport)).status,400);assert.equal(bad.data.providerCalls.length,0);assert.ok(bad.data.state)}
 for(const variant of ['duplicate','unknown','state']){const bad=fixture(),state=await bad.start(),url=new URL(bad.callbackRequest(state).url);url.searchParams.set('_swuid',opaque);if(variant==='duplicate')url.searchParams.append('_swuid','second');if(variant==='unknown')url.searchParams.set('unrecognized','x');if(variant==='state')url.searchParams.set('state','x'.repeat(43));assert.equal((await bad.api.completarConexionWhop(new Request(url),env,bad.transport)).status,400);assert.equal(bad.data.providerCalls.length,0);assert.ok(bad.data.state)}
})
