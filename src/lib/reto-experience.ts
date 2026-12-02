import 'server-only'
type Env=Record<string,string|undefined>
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
/** Rollout only. Cohort, survey, user and provider authorization remain mandatory
 * in their own server gates. This flag never assigns or changes an access. */
export function retoExperienciaNuevaPara(ownerId:unknown,env:Env=process.env):boolean{
 if(env.SOCIAS_RETO_REVOLUTION_ENABLED!=='true'||!uuid(ownerId))return false
 const pilot=env.SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID
 return pilot===undefined||uuid(pilot)&&pilot===ownerId
}
