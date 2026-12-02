'use client'
import {useRef,useState} from 'react'
const messages={deshabilitado:'Consulta no habilitada.',cuenta_no_verificada:'No pudimos comprobar MujerBlack.',no_autorizado:'Whop no autorizó la lectura.',sin_permiso:'Whop no permitió la lectura.',limite:'Whop limitó las consultas.',incompleto:'La respuesta fue incompleta o ambigua. No reintentes la creación.',sin_configuracion:'No se encontró una configuración exacta en el intervalo inspeccionado. No se creó nada desde esta consulta.',configuracion_encontrada:'Whop confirmó la configuración existente. No se creó otra ni se comprobó una venta.',error:'No se pudo completar la lectura.'} as const
export default function LucasRecovery(){
 const [status,setStatus]=useState(''),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false)
 async function consultar(){
  if(lock.current)return;lock.current=true;setBusy(true);setStatus('');setUrl('')
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/lucas-recovery',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(39000)});const data=await response.json()
   if(!response.ok||!data||!Object.hasOwn(messages,data.estado)||data.atribucionComprobada!==false||Object.keys(data).sort().join(',')!=='atribucionComprobada,estado,url')throw Error()
   if(data.estado==='configuracion_encontrada'){if(typeof data.url!=='string'||!/^https:\/\/whop\.com\/checkout\/(?:ch_[A-Za-z0-9]{1,80}\/|plan_psM8j7IyE5QqG\/\?session=ch_[A-Za-z0-9]{1,80})$/.test(data.url))throw Error();setUrl(data.url)}else if(data.url!==null)throw Error()
   setStatus(messages[data.estado as keyof typeof messages])
  }catch{setStatus(messages.error)}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-xl">Recuperar enlace de prueba</h2><p className="mt-2 text-sm text-[#655B56]">Cartera Michael Kors Jet Set Negra. Verifica si existe un checkout de la prueba anterior. No crea enlaces ni realiza pagos.</p><button type="button" disabled={busy} onClick={()=>void consultar()} className="mt-3 min-h-11 rounded-full border border-[#294A38] px-5 text-sm text-[#294A38] disabled:opacity-50">{busy?'Consultando…':'Buscar configuración existente'}</button>{status&&<p role="status" className="mt-3 text-sm">{status}</p>}{url&&<label className="mt-3 block text-sm">Enlace recuperado de Whop<input readOnly value={url} onFocus={e=>e.currentTarget.select()} className="mt-2 w-full rounded-xl border border-[#D8CFC8] p-3 text-sm"/></label>}</section>
}
