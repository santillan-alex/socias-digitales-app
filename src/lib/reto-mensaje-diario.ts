export type AccionMensajeReto='agenda'|'tareas'|'clases'|null
export type MensajeProgramadoReto={fecha:string;apertura:string;mensaje:string;accion:AccionMensajeReto;activo:boolean;revision:number}
export type MensajeDiarioReto={fecha:string;saludo:string;mensaje:string;accion:AccionMensajeReto}
const zona='America/Argentina/Cordoba'
export const fechaMensajeReto=(ahora:Date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:zona,year:'numeric',month:'2-digit',day:'2-digit'}).format(ahora)
export const fechaEdicionMensaje=(x:unknown):x is string=>typeof x==='string'&&/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(x)
export const accionMensajeReto=(x:unknown):x is AccionMensajeReto=>x===null||x==='agenda'||x==='tareas'||x==='clases'
export const accionesMensajeReto={agenda:'Organizá tu agenda',tareas:'Elegí tu próxima tarea',clases:'Mirá tus clases'} as const
const dia=(fecha:string)=>Math.max(0,Math.min(30,Number(fecha.slice(-2))-1||0))
const respaldo:readonly [string,AccionMensajeReto][]=[
 ['¿Qué tenés pendiente hoy?','tareas'],
 ['Agendá un rato para tu negocio.','agenda'],
 ['Otro día más para romperla.','tareas'],
 ['¿Por dónde querés empezar hoy?','tareas'],
 ['¿Tenés alguien a quien responderle?','agenda'],
 ['Marcá una tarea que puedas terminar hoy.','tareas'],
 ['Ponete al día con alguna clase.','clases'],
 ['¿Ya organizaste esta semana?','agenda'],
 ['Revisá los mensajes que te quedaron pendientes.','tareas'],
 ['Mirá una clase cuando tengas un rato.','clases'],
 ['¿Qué podés resolver en diez minutos?','tareas'],
 ['Reservá un ratito para vos y tu negocio.','agenda'],
 ['Anotá algo de la clase que te sirvió.','clases'],
 ['Elegí una cosa para terminar hoy.','tareas'],
 ['Ya estamos a mitad de mes. Mirá tu agenda.','agenda'],
 ['¿Te quedó alguna clase pendiente?','clases'],
 ['Anotá qué querés mostrar hoy en redes.','tareas'],
 ['¿Qué tenés previsto para mañana?','agenda'],
 ['Volvé a mirar lo que necesites de alguna clase.','clases'],
 ['Hacé esa tarea que venís dejando.','tareas'],
 ['Dejá agendado lo importante de esta semana.','agenda'],
 ['Revisá tus pendientes antes de cerrar el día.','tareas'],
 ['Organizá tus horarios de los próximos días.','agenda'],
 ['Si podés, dejá todo listo para descansar.','agenda'],
 ['¡Feliz Navidad! Disfrutá tu día.','tareas'],
 ['¿Hay algo que quieras retomar hoy?','tareas'],
 ['Ponete al día con lo que te faltó mirar.','clases'],
 ['Revisá tu agenda antes de terminar el mes.','agenda'],
 ['¿Qué tarea te queda por cerrar?','tareas'],
 ['Dejá un espacio para lo que viene.','agenda'],
 ['¡Último día del Reto! Revisá las clases cuando quieras.','clases'],
]
export function nombreMensajeReto(raw:unknown){
 if(typeof raw!=='string'||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(raw))return 'Socia'
 return raw.trim().split(/\s+/)[0]?.slice(0,48)||'Socia'
}
export function respaldoMensajeReto(fecha:string){const [mensaje,accion]=respaldo[dia(fecha)];return {mensaje,accion}}
export function momentoMensajeReto(ahora:Date=new Date()){
 const hora=Number(new Intl.DateTimeFormat('es-AR',{timeZone:zona,hour:'2-digit',hourCycle:'h23'}).format(ahora))
 return hora>=6&&hora<12?'Buenos días':hora>=12&&hora<20?'Buenas tardes':'Buenas noches'
}
export function construirMensajeDiarioReto(nombre:unknown,ahora:Date,programado?:MensajeProgramadoReto|null):MensajeDiarioReto{
 const fecha=fechaMensajeReto(ahora),n=nombreMensajeReto(nombre),momento=momentoMensajeReto(ahora)
 const saludo=`${momento}, ${n}.`
 if(!fechaEdicionMensaje(fecha))return {fecha,saludo,mensaje:'Tus resultados del Reto Diciembre están acá.',accion:null}
 const vigente=programado?.activo===true&&programado.fecha===fecha?programado:null
 const contenido=vigente??respaldoMensajeReto(fecha)
 return {fecha,saludo:vigente?.apertura?`${momento}, ${n}. ${vigente.apertura}`:saludo,mensaje:contenido.mensaje,accion:contenido.accion}
}
const texto=(x:unknown,min:number,max:number):x is string=>typeof x==='string'&&x===x.trim()&&x.length>=min&&x.length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(x)
export function leerMensajeProgramadoReto(raw:unknown):MensajeProgramadoReto|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>
 if(Object.keys(x).sort().join(',')!=='accion,activo,apertura,fecha,mensaje,revision'||!fechaEdicionMensaje(x.fecha)||!texto(x.apertura,0,64)||!texto(x.mensaje,1,240)||!accionMensajeReto(x.accion)||typeof x.activo!=='boolean'||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<1||x.revision>999999999)return null
 return {fecha:x.fecha,apertura:x.apertura,mensaje:x.mensaje,accion:x.accion,activo:x.activo,revision:x.revision}
}
export function validarEdicionMensajeReto(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>
 if(Object.keys(x).sort().join(',')!=='accion,activo,apertura,fecha,mensaje,revision'||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>=999999999)return null
 const validado=leerMensajeProgramadoReto({...x,revision:x.revision+1})
 return validado?{...validado,revision:x.revision}:null
}
