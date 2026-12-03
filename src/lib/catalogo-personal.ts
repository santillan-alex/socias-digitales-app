import { esProductoPublicoReto, RETO_MAX_PRODUCTOS, idReto, urlCompartirCatalogoReto, versionReto, type ProductoPublicoReto } from './reto-catalogo'
import { esCuentaPrueba,esCuentaPruebaComercial } from './test-accounts'

export const RUTA_MI_CATALOGO='/afiliadas/catalogo-personal'
const RESERVADOS=new Set(['admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www'])
export function aliasCatalogoPersonal(x:unknown):x is string{return typeof x==='string'&&x.length>=3&&x.length<=32&&/^[a-z]+(?:-[a-z]+)*$/.test(x)&&!RESERVADOS.has(x)}
export function urlCatalogoPersonal(alias:string,origen:unknown){if(!aliasCatalogoPersonal(alias))throw Error('Alias inválido.');return urlCompartirCatalogoReto(origen)+'/'+alias}
const objeto=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x)
export type AliasPersonal={alias:string;consentimiento:boolean;revision:number}
export type GuardarAliasPersonal=Omit<AliasPersonal,'revision'>&{esperado:number|null}
export function esAliasPersonal(x:unknown):x is AliasPersonal{return objeto(x)&&Object.keys(x).sort().join(',')==='alias,consentimiento,revision'&&aliasCatalogoPersonal(x.alias)&&typeof x.consentimiento==='boolean'&&versionReto(x.revision)}
export function entradaAliasPersonal(x:unknown):GuardarAliasPersonal|null{
 return objeto(x)&&Object.keys(x).sort().join(',')==='alias,consentimiento,esperado'&&aliasCatalogoPersonal(x.alias)&&typeof x.consentimiento==='boolean'&&(x.esperado===null||versionReto(x.esperado))?{alias:x.alias,consentimiento:x.consentimiento,esperado:x.esperado}:null
}
export type EstadoMiCatalogo={estado:'deshabilitado'|'sin_sesion'|'sin_confirmar'|'error'}|{estado:'lista';elegible:boolean;alias:AliasPersonal|null;urlPropuesta:string|null}
export type ProductoVersionadoPublico={producto:ProductoPublicoReto;version:number}
export type ProductoCatalogoPersonal=ProductoPublicoReto&{checkoutUrl:string}
export type CatalogoPersonalPublico={alias:string;productos:ProductoCatalogoPersonal[]}
export type EnlacePersonalVerificado={idProducto:string;version:number;identidadId:string;sellerId:string;providerProductId:string;providerPlanId:string;checkoutUrl:string}
export type VerificacionCatalogoPersonal={ownerId:string;identidadId:string;verificadaAt:string;venceAt:string;revocadaAt:null;enlaces:EnlacePersonalVerificado[]}
const idProveedor=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,128}$/.test(x)
// URL syntax is only an extra restriction; it is NOT proof of attribution.
export function checkoutWhopSeguro(x:unknown):x is string{
 if(typeof x!=='string'||x.length>2048||/[\u0000-\u0020\u007f]/.test(x))return false
 try{const u=new URL(x);return u.origin==='https://whop.com'&&!u.username&&!u.password&&!u.hash&&u.pathname.startsWith('/checkout/')&&u.pathname.length>10}catch{return false}
}
export function proyectarCatalogoPersonal(alias:string,ownerId:string,productos:readonly ProductoVersionadoPublico[],verificacion:unknown):CatalogoPersonalPublico|null{
 if(!aliasCatalogoPersonal(alias)||!idReto(ownerId)||!objeto(verificacion)||verificacion.ownerId!==ownerId||!idProveedor(verificacion.identidadId)||!verificacion.identidadId.startsWith('user_')||verificacion.revocadaAt!==null||typeof verificacion.verificadaAt!=='string'||typeof verificacion.venceAt!=='string'||!Array.isArray(verificacion.enlaces)||verificacion.enlaces.length>productos.length)return null
 const now=Date.now(),verified=Date.parse(verificacion.verificadaAt),expires=Date.parse(verificacion.venceAt)
 if(!Number.isFinite(verified)||!Number.isFinite(expires)||verified>now||expires<=now||expires>verified+5*60_000)return null
 const porId=new Map(productos.map(p=>[p.producto.id,p]))
 if(porId.size!==productos.length||productos.some(p=>!versionReto(p.version)||!esProductoPublicoReto(p.producto)))return null
 const enlaces=new Map<string,string>(),urls=new Set<string>()
 for(const v of verificacion.enlaces){
  if(!objeto(v)||!idReto(v.idProducto)||!versionReto(v.version)||v.identidadId!==verificacion.identidadId||v.sellerId!=='biz_wCQ2aqZn3wJXuV'||!idProveedor(v.providerProductId)||!v.providerProductId.startsWith('prod_')||!idProveedor(v.providerPlanId)||!v.providerPlanId.startsWith('plan_')||!checkoutWhopSeguro(v.checkoutUrl)||enlaces.has(v.idProducto)||urls.has(v.checkoutUrl)||porId.get(v.idProducto)?.version!==v.version)return null
  enlaces.set(v.idProducto,v.checkoutUrl);urls.add(v.checkoutUrl)
 }
 const salida=productos.flatMap(({producto})=>{const checkoutUrl=enlaces.get(producto.id);return checkoutUrl?[{...producto,checkoutUrl}]:[]})
 return salida.length?{alias,productos:salida}:null
}

// Commercial opt-in eligibility is deliberately independent from ranking.
// Farmasi by itself grants training and general ranking, not the MujerBlack storefront.
export function elegibleCatalogoPersonal(perfil:{id:string;estado?:string|null;rol?:string|null;tipo_usuario?:string|null;desafio_socias_habilitada?:boolean|null;desafio_socias_estado?:string|null;socias_farmaci_habilitada?:boolean|null},afiliada:boolean,retoAprobado:boolean,opciones:{permitirCuentaPrueba?:boolean}={}){
 return idReto(perfil.id)&&(!esCuentaPrueba(perfil.id)||opciones.permitirCuentaPrueba===true&&esCuentaPruebaComercial(perfil.id))&&perfil.estado==='activa'&&typeof perfil.rol==='string'&&perfil.rol!=='admin'&&(perfil.tipo_usuario==='socia'||perfil.desafio_socias_habilitada===true&&perfil.desafio_socias_estado==='habilitada'||afiliada||retoAprobado)
}

/** Display-only consent is independent of deferred commercial consent. */
export const CONSENTIMIENTO_MUESTRA_VERSION=3
export type ConsentimientoMuestra={alias:string;publica:boolean;revision:number}
export type CatalogoPersonalMuestra={alias:string;productos:ProductoPublicoReto[]}
export function proyectarMuestraPersonal(alias:unknown,productos:readonly ProductoVersionadoPublico[]):CatalogoPersonalMuestra|null{
 if(!aliasCatalogoPersonal(alias)||productos.length>RETO_MAX_PRODUCTOS||productos.some(p=>!versionReto(p.version)||!esProductoPublicoReto(p.producto))||new Set(productos.map(p=>p.producto.id)).size!==productos.length)return null
 return {alias,productos:productos.map(p=>({...p.producto}))}
}
export function entradaConsentimientoMuestra(x:unknown):{publica:boolean;revision:number;consentVersion:3}|null{
 return objeto(x)&&Object.keys(x).sort().join(',')==='consentVersion,publica,revision'&&x.consentVersion===CONSENTIMIENTO_MUESTRA_VERSION&&typeof x.publica==='boolean'&&versionReto(x.revision)?{publica:x.publica,revision:x.revision,consentVersion:3}:null
}
