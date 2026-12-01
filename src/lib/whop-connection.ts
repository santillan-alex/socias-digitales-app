/** Public business identifier; not a credential. No user-provided destination. */
// This connection belongs only to the physical-products catalog, not memberships.
export const WHOP_EXPECTED_BUSINESS='biz_wCQ2aqZn3wJXuV'
export const WHOP_CATALOG_NAME='MujerBlack'
export const WHOP_ME_VERSION='2026-11-04-1'
export const WHOP_ESTADOS=['verificado','cuenta_distinta','cuenta_no_activa','sin_configurar','entorno_no_verificado','no_autorizado','sin_permiso','limite','error'] as const
export type EstadoWhopConexion=typeof WHOP_ESTADOS[number]
export type IdentidadWhop={id:string;titulo:string|null;ruta:string|null;estado:string}
export type ResultadoWhopConexion={estado:EstadoWhopConexion;esperada:typeof WHOP_EXPECTED_BUSINESS;cuenta:IdentidadWhop|null;consultadoEn:string}
const ID=/^biz_[A-Za-z0-9]{1,80}$/
const RUTA=/^[a-z0-9][a-z0-9-]{0,119}$/
const ESTADO=/^[a-z][a-z0-9_-]{0,39}$/
const CONTROLES=/[\u0000-\u001f\u007f-\u009f]/
function texto(value:unknown,max:number,secret?:string){
 return typeof value==='string'&&value.trim().length>0&&value.length<=max&&!CONTROLES.test(value)&&(!secret||!value.includes(secret))?value.trim():null
}
export function proyectarIdentidadWhop(value:unknown,secret?:string):IdentidadWhop|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const x=value as Record<string,unknown>,id=texto(x.id,84,secret),estado=texto(x.status,40,secret)
 if(!id||!ID.test(id)||!estado||!ESTADO.test(estado))return null
 const ruta=texto(x.route,120,secret)
 return {id,titulo:texto(x.title,160,secret),ruta:ruta&&RUTA.test(ruta)?ruta:null,estado}
}
export function esResultadoWhopConexion(value:unknown):value is ResultadoWhopConexion{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const x=value as Record<string,unknown>
 if(Object.keys(x).sort().join(',')!=='consultadoEn,cuenta,esperada,estado'||!(WHOP_ESTADOS as readonly unknown[]).includes(x.estado)||x.esperada!==WHOP_EXPECTED_BUSINESS||typeof x.consultadoEn!=='string'||!Number.isFinite(Date.parse(x.consultadoEn)))return false
 if(x.cuenta===null)return !['verificado','cuenta_distinta','cuenta_no_activa'].includes(String(x.estado))
 if(typeof x.cuenta!=='object'||Array.isArray(x.cuenta))return false
 const c=x.cuenta as Record<string,unknown>
 if(Object.keys(c).sort().join(',')!=='estado,id,ruta,titulo'||typeof c.id!=='string'||!ID.test(c.id)||typeof c.estado!=='string'||!ESTADO.test(c.estado)||!(c.titulo===null||texto(c.titulo,160)!==null)||!(c.ruta===null||typeof c.ruta==='string'&&RUTA.test(c.ruta)))return false
 if(x.estado==='cuenta_distinta')return c.id!==x.esperada
 if(x.estado==='cuenta_no_activa')return c.id===x.esperada&&c.estado!=='active'
 return x.estado==='verificado'&&c.id===x.esperada&&c.estado==='active'
}
