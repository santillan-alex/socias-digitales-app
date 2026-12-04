/** Client DTO/validation only. The API separately authorizes the exact paid
 * sale, normalizes trusted provider fields and validates every save. */
export type DatosEnvio = {
 nombre:string|null;apellido:string|null;dni:string|null;telefono:string|null;email:string|null;
 provincia:string|null;localidad:string|null;calle:string|null;altura:string|null;sinNumero:boolean;
 cp:string|null;piso:string|null;depto:string|null;indicaciones:string|null;
}
export type ReferenciaWhop = {nombre:string|null;direccion:string|null;linea2:string|null}
export type ModalidadEnvio='vendedora'|'clienta'
export type EnvioPedido = {modalidad?:ModalidadEnvio|null;datos:DatosEnvio|null;referenciaWhop:ReferenciaWhop|null;cubiertoPorFlor:boolean;estado:'incompleto'|'completo';origen:'whop'|'manual'|'mixto';revision:number}
export const ENVIO_CAMPOS = ['nombre','apellido','dni','telefono','email','provincia','localidad','calle','altura','sinNumero','cp','piso','depto','indicaciones'] as const
export const datosEnvioVacios = ():DatosEnvio => ({nombre:null,apellido:null,dni:null,telefono:null,email:null,provincia:null,localidad:null,calle:null,altura:null,sinNumero:false,cp:null,piso:null,depto:null,indicaciones:null})
const limits={nombre:100,apellido:100,dni:16,telefono:40,email:254,provincia:100,localidad:100,calle:160,altura:12,cp:10,piso:24,depto:24,indicaciones:500} as const
export const longitudesDatosEnvio=limits
const control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const exact=(x:Record<string,unknown>,keys:readonly string[])=>Object.keys(x).sort().join(',')===[...keys].sort().join(',')
function texto(x:unknown,max:number):string|null{
 if(typeof x!=='string'||control.test(x)||x.length>max)return null
 const value=x.trim();return value&&!/^(?:-|—|n\/a|null|undefined|sin informar|sin datos|no informado|desconocido)$/i.test(value)?value:null
}
export function leerDatosEnvioUI(raw:unknown):DatosEnvio|null{
 const x=obj(raw);if(!x||!exact(x,ENVIO_CAMPOS)||typeof x.sinNumero!=='boolean')return null
 const result=datosEnvioVacios()
 for(const k of Object.keys(limits) as (keyof typeof limits)[]){const v=x[k];if(v!==null&&(typeof v!=='string'||v.length>limits[k]||control.test(v)))return null;result[k]=texto(v,limits[k])}
 result.sinNumero=x.sinNumero
 if(result.sinNumero)result.altura=null
 return result
}
export function leerEnvioPedidoUI(raw:unknown):EnvioPedido|null{
 const x=obj(raw),campos=['datos','estado','origen','revision','referenciaWhop','cubiertoPorFlor'];if(!x||(!exact(x,campos)&&!exact(x,[...campos,'modalidad']))||!['incompleto','completo'].includes(String(x.estado))||!['whop','manual','mixto'].includes(String(x.origen))||typeof x.cubiertoPorFlor!=='boolean'||x.cubiertoPorFlor&&x.estado!=='completo'||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>1_000_000_000||x.estado==='completo'&&x.revision===0)return null
 const modalidadPresente=Object.hasOwn(x,'modalidad'),modalidad=x.modalidad
 if(modalidadPresente&&modalidad!==null&&modalidad!=='vendedora'&&modalidad!=='clienta')return null
 const d=x.datos===null?null:leerDatosEnvioUI(x.datos)
 if(x.datos!==null&&!d||x.estado==='completo'&&d&&!normalizarDatosEnvioUI(d))return null
 const ref=obj(x.referenciaWhop);if(x.referenciaWhop!==null&&(!ref||!exact(ref,['nombre','direccion','linea2'])||Object.values(ref).some(v=>v!==null&&(typeof v!=='string'||v.length>320||control.test(v)))))return null
 const referenciaWhop=ref?{nombre:texto(ref.nombre,320),direccion:texto(ref.direccion,320),linea2:texto(ref.linea2,320)}:null
 return {datos:d,referenciaWhop,cubiertoPorFlor:x.cubiertoPorFlor,estado:x.estado as EnvioPedido['estado'],origen:x.origen as EnvioPedido['origen'],revision:x.revision,...(modalidadPresente?{modalidad:modalidad as ModalidadEnvio|null}:{})}
}
export function normalizarDatosEnvioUI(d:DatosEnvio):DatosEnvio|null{
 const n=leerDatosEnvioUI(d);if(!n)return null
 const dni=n.dni?.replace(/[.\s]/g,'')??'',tel=n.telefono?.replace(/\D/g,'')??'',cp=n.cp?.replace(/\s/g,'').toUpperCase()??''
 if(!n.nombre||!n.apellido||!n.dni||!/^\d{7,8}$/.test(dni)||!n.telefono||!/^\+?[0-9(][0-9 ().-]*$/.test(n.telefono)||tel.length<8||tel.length>15||!n.email||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(n.email)||!n.provincia||!n.localidad||!n.calle||(!n.sinNumero&&(!n.altura||!/^\d[A-Za-z0-9 /.-]{0,11}$/.test(n.altura)))||!(/^(?:\d{4}|[A-Z]\d{4}[A-Z]{3})$/.test(cp)))return null
 return {...n,dni,cp,altura:n.sinNumero?null:n.altura}
}
export const comprobanteEnvioValidoUI=(x:File|null):x is File=>!!x&&x.size>0&&x.size<=3*1024*1024&&['application/pdf','image/jpeg','image/png','image/webp'].includes(x.type)
