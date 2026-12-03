export class ErrorConsulta extends Error {
 constructor(public status:number){super(status===401?'Iniciá sesión nuevamente para ver tus consultas.':status===403?'No pudimos comprobar tu acceso a esta conversación.':status===404?'Este espacio de ayuda no está disponible.':status===409?'La conversación cambió. Actualizala antes de continuar.':status===413?'La imagen es demasiado grande. Elegí JPG, PNG o WebP de hasta 3 MB.':status===415?'El archivo no es una imagen JPG, PNG o WebP válida.':status===429?'Esperá un momento antes de volver a enviar.':status===400?'Revisá el mensaje y volvé a intentar.':'No pudimos completar la consulta. Volvé a intentar.')}
}
export const accesoPerdido=(e:unknown)=>e instanceof ErrorConsulta&&[401,403,404].includes(e.status)
export const mensajeErrorConsulta=(e:unknown)=>e instanceof ErrorConsulta?e.message:'No pudimos completar la consulta. Volvé a intentar.'
/** All callers use fixed same-origin support paths; no external delivery. */
export async function solicitudConsulta(path:string,signal:AbortSignal,body?:object,archivo?:File|null):Promise<unknown>{
 // Compatible with Safari versions before AbortSignal.any/timeout. Never
 // abandon the timeout or unmount cancellation when those APIs are missing.
 const ctrl=new AbortController(),abortar=()=>ctrl.abort()
 if(signal.aborted)ctrl.abort();else signal.addEventListener('abort',abortar,{once:true})
 const timer=setTimeout(abortar,archivo?45000:18000)
 try{
  let datos:RequestInit={}
  if(body&&archivo){const form=new FormData();form.set('payload',JSON.stringify(body));form.set('adjunto',archivo);datos={body:form}}
  else if(body)datos={headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}
  const r=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:ctrl.signal,...datos})
  if(!r.ok)throw new ErrorConsulta(r.status)
  return await r.json()
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abortar)}
}
