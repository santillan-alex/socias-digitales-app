import 'server-only'
type Env=Record<string,string|undefined>
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
/** A configured pilot always fails closed. A list can extend a valid legacy
 * single-owner pilot, but cannot silently replace or override it. Only the
 * absence of both settings selects the general rollout. */
export function propietarioPermitidoEnPiloto(ownerId:unknown,legacy?:string,allowlist?:string):boolean{
 if(!uuid(ownerId))return false
 if(allowlist===undefined)return legacy===undefined||uuid(legacy)&&legacy===ownerId
 if(typeof allowlist!=='string'||allowlist.length>16*37-1)return false
 const ids=allowlist.split(',')
 if(!ids.every(uuid)||new Set(ids).size!==ids.length)return false
 if(legacy!==undefined&&(!uuid(legacy)||!ids.includes(legacy)))return false
 return ids.includes(ownerId)
}
/** Explicit production rollout for the Reto Diciembre. Keeping the narrow
 * allowlists intact makes it reversible with a single production flag. This
 * never bypasses cohort, verified identity, survey or test-account gates. */
function despliegueGeneralReto(ownerId:unknown,env:Env):boolean{
 return uuid(ownerId)&&env.VERCEL_ENV==='production'&&env.SOCIAS_RETO_REVOLUTION_ENABLED==='true'&&env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED==='true'
}
// Presentation/administrative distinction, not an entitlement. The general
// onboarding grants entry after authenticated survey completion; technical
// membership stays pending until commercial affiliation is verified.
export function inscripcionGratuitaRetoGeneral(env:Env=process.env):boolean{
 return env.VERCEL_ENV==='production'&&env.RETO_DICIEMBRE_ENABLED==='true'&&env.RETO_ENCUESTA_ENABLED==='true'&&env.RETO_ENCUESTA_SCHEMA_READY==='true'&&env.SOCIAS_RETO_REVOLUTION_ENABLED==='true'&&env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED==='true'
}
export function whopOAuthPropietarioPermitido(ownerId:unknown,env:Env=process.env):boolean{
 return despliegueGeneralReto(ownerId,env)||propietarioPermitidoEnPiloto(ownerId,env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID,env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS)
}
/** Rollout only. Cohort, survey, user and provider authorization remain mandatory
 * in their own server gates. This flag never assigns or changes an access. */
export function retoExperienciaNuevaPara(ownerId:unknown,env:Env=process.env):boolean{
 return env.SOCIAS_RETO_REVOLUTION_ENABLED==='true'&&(despliegueGeneralReto(ownerId,env)||propietarioPermitidoEnPiloto(ownerId,env.SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID,env.SOCIAS_RETO_REVOLUTION_PILOT_OWNER_IDS))
}
