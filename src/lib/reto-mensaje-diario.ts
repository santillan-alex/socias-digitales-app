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
 ['Diciembre empieza hoy. Elegí una acción que te acerque a tu objetivo.','tareas'],
 ['Una agenda clara ordena tu día. Reservá un ratito para vos y tu negocio.','agenda'],
 ['Otro día más para romperla. Empezá por lo que está en tus manos.','tareas'],
 ['Hoy hagamos que las ideas se conviertan en acciones. Elegí tu próxima prioridad.','tareas'],
 ['Un mensaje, una conexión, una oportunidad. Andá a tu ritmo y disfrutá del proceso.','agenda'],
 ['No todo tiene que quedar perfecto. Avanzá con intención, paso a paso.','tareas'],
 ['Tomate un momento para revisar qué aprendiste y qué querés mejorar.','clases'],
 ['¡Nueva energía! Organizá tu semana con un objetivo claro y posible.','agenda'],
 ['Cada conversación cuenta. Prepará tu lista de acciones de hoy.','tareas'],
 ['Hoy es un buen día para aprender algo que puedas aplicar enseguida.','clases'],
 ['Hacete espacio para intentarlo. Una pequeña acción ya es movimiento.','tareas'],
 ['Dale un lugar a lo importante: mirá tu agenda y elegí dónde poner tu energía.','agenda'],
 ['Tu recorrido es tuyo. Celebrá los pequeños pasos y seguí aprendiendo.','clases'],
 ['Antes de arrancar, elegí una cosa que quieras terminar hoy.','tareas'],
 ['Mitad del mes, aire nuevo. Revisá tus prioridades sin compararte con nadie.','agenda'],
 ['Un ratito para aprender y otro para ponerlo en práctica. Vos elegís el ritmo.','clases'],
 ['Tu marca personal también se construye con constancia. Anotá una idea para hoy.','tareas'],
 ['Ordená lo que viene. Tu agenda es un espacio para hacerlo posible.','agenda'],
 ['A veces una buena pregunta abre nuevas ideas. Volvé a una clase y tomá nota.','clases'],
 ['Hoy enfocá tu tiempo en lo que realmente te importa. Una prioridad alcanza.','tareas'],
 ['Cada experiencia te enseña algo. Reservá un momento para revisar el camino.','agenda'],
 ['Dale una nueva vuelta a esa idea que tenías pendiente.','tareas'],
 ['Tu tiempo vale. Agendá un momento para vos y otro para tu proyecto.','agenda'],
 ['Hoy disfrutá de lo que construiste y encontrá espacio para lo que querés compartir.','agenda'],
 ['Que tengas un lindo día. Si querés, anotá una idea para retomar cuando estés lista.','tareas'],
 ['Volvamos a conectar con el foco. Elegí una tarea que puedas empezar hoy.','tareas'],
 ['Un aprendizaje puede convertirse en tu próxima acción.','clases'],
 ['Cerramos el mes con calma e intención. Mirá qué te queda por organizar.','agenda'],
 ['Hoy revisá qué acciones querés llevarte al próximo desafío.','tareas'],
 ['Hacé lugar para las nuevas ideas y reconocé el esfuerzo de este mes.','agenda'],
 ['Cerramos diciembre juntas. Guardá lo que aprendiste para el próximo comienzo.','clases'],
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
 if(!fechaEdicionMensaje(fecha))return {fecha,saludo:`${momento}, ${n}`,mensaje:'Volvé a mirar tus resultados del Reto Diciembre cuando quieras.',accion:null}
 const i=dia(fecha)
 const saludo=i%4===0?`${momento}, ${n}`:i%4===1?`¡${momento}, ${n}!`:i%4===2?`${momento}, ${n}. ¡Vamos juntas!`:`${momento}, ${n}. Un nuevo día`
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
