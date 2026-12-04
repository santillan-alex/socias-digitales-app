import {textoEnvio,telefonoEnvio,emailEnvio} from './whop-envio-datos'
export type DireccionContactoPedido={linea1:string|null;linea2:string|null;localidad:string|null;provincia:string|null;cp:string|null;pais:string|null}
export type ContactoPedido={nombre:string|null;telefono:string|null;email:string|null;direccion:DireccionContactoPedido|null}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const exact=(x:Record<string,unknown>,keys:string)=>Object.keys(x).sort().join(',')===keys
const nullable=(x:unknown,max:number)=>x===null||typeof x==='string'&&textoEnvio(x,max)===x
/** Strict projection: hidden fields, payment IDs or any unrelated data reject the response. */
export function leerContactoPedidoUI(raw:unknown,id:string):ContactoPedido|null{
 if(!obj(raw)||!exact(raw,'contacto,estado,id')||raw.estado!=='lista'||raw.id!==id||!obj(raw.contacto))return null
 const c=raw.contacto
 if(!exact(c,'direccion,email,nombre,telefono')||!nullable(c.nombre,160)||!nullable(c.telefono,40)||!nullable(c.email,254)||(c.telefono!==null&&telefonoEnvio(c.telefono)!==c.telefono)||(c.email!==null&&emailEnvio(c.email)!==c.email))return null
 if(c.direccion!==null){const d=c.direccion;if(!obj(d)||!exact(d,'cp,linea1,linea2,localidad,pais,provincia')||!nullable(d.linea1,240)||!nullable(d.linea2,240)||!nullable(d.localidad,120)||!nullable(d.provincia,120)||!nullable(d.cp,24)||!(d.pais===null||typeof d.pais==='string'&&/^[A-Z]{2}$/.test(d.pais))||Object.values(d).every(x=>x===null))return null}
 return c as unknown as ContactoPedido
}
export function textoDireccionContacto(d:DireccionContactoPedido|null){return d?[d.linea1,d.linea2,d.localidad,d.provincia,d.cp,d.pais].filter(x=>x!==null).join(', '):''}
