// Only an exact authenticated order detail may expose these operational data.
export type DatosEnvio={nombre:string|null;apellido:string|null;dni:string|null;telefono:string|null;email:string|null;provincia:string|null;localidad:string|null;calle:string|null;altura:string|null;sinNumero:boolean;cp:string|null;piso:string|null;depto:string|null;indicaciones:string|null}
export type ReferenciaEnvioWhop={nombre:string|null;direccion:string|null;linea2:string|null}
export type ModalidadEnvio='vendedora'|'clienta'
export const modalidadEnvio=(x:unknown):x is ModalidadEnvio=>x==='vendedora'||x==='clienta'
export type EnvioPedido={modalidad:ModalidadEnvio|null;datos:DatosEnvio|null;estado:'incompleto'|'completo';origen:'whop'|'manual'|'mixto';revision:number;referenciaWhop:ReferenciaEnvioWhop|null;cubiertoPorFlor:boolean}
const limites={nombre:100,apellido:100,dni:8,telefono:40,email:254,provincia:100,localidad:100,calle:160,altura:12,cp:8,piso:24,depto:24,indicaciones:500} as const
const campos=Object.keys(limites) as (keyof typeof limites)[]
export const datosEnvioVacios=():DatosEnvio=>({nombre:null,apellido:null,dni:null,telefono:null,email:null,provincia:null,localidad:null,calle:null,altura:null,sinNumero:false,cp:null,piso:null,depto:null,indicaciones:null})
export function textoEnvio(x:unknown,max:number):string|null{return typeof x==='string'&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(x)?x.trim():null}
export const cpEnvio=(x:unknown):string|null=>{const s=textoEnvio(x,8)?.toUpperCase();return s&&/^(\d{4}|[A-Z]\d{4}[A-Z]{3})$/.test(s)?s:null}
export const emailEnvio=(x:unknown):string|null=>{const s=textoEnvio(x,254);return s&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)?s:null}
export const telefonoEnvio=(x:unknown):string|null=>{const s=textoEnvio(x,40);return s&&/^\+?[0-9(][0-9 ().-]*$/.test(s)&&s.replace(/\D/g,'').length>=8&&s.replace(/\D/g,'').length<=15?s:null}
/** Exact complete input, never a partial overwrite or a client-selected source. */
export function validarDatosEnvio(raw:unknown):DatosEnvio|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>,expected=[...campos,'sinNumero'].sort().join(',')
 if(Object.keys(x).sort().join(',')!==expected||typeof x.sinNumero!=='boolean')return null
 const d=datosEnvioVacios();d.sinNumero=x.sinNumero
 for(const key of campos){if(x[key]===null)continue;const v=textoEnvio(x[key],limites[key]);if(v===null)return null;d[key]=v}
 if(!d.nombre||!d.apellido||!d.dni||!/^\d{7,8}$/.test(d.dni)||!d.provincia||!d.localidad||!d.calle||!telefonoEnvio(d.telefono)||!emailEnvio(d.email)||!cpEnvio(d.cp))return null
 if(d.sinNumero?d.altura!==null:!d.altura||!/^\d[A-Za-z0-9 /.-]{0,11}$/.test(d.altura))return null
 d.cp=cpEnvio(d.cp);return d
}
export function envioResumen(revision:number,origen:EnvioPedido['origen']|null,cubiertoPorFlor=false,modalidad:ModalidadEnvio|null=null):EnvioPedido{return {modalidad,datos:null,estado:origen?'completo':'incompleto',origen:origen??'manual',revision,referenciaWhop:null,cubiertoPorFlor}}
