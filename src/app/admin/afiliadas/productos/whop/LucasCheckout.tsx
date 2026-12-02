'use client'
import {useRef,useState} from 'react'
const messages={deshabilitado:'Prueba no habilitada.',cuenta_no_verificada:'No pudimos comprobar MujerBlack.',no_autorizado:'Whop no autorizó la lectura.',sin_permiso:'Whop no permitió la lectura.',limite:'Whop limitó las consultas.',producto_no_confirmado:'El producto, precio, disponibilidad o configuración no coincide con el piloto. No se generó el enlace.',incierto_no_reintentar:'La creación o su lectura no se pudo confirmar. No reintentes: primero revisá el checkout en Whop.',configuracion_confirmada:'Whop confirmó la configuración y su enlace de compra. No se realizó ningún pago ni se comprobó una comisión.',error:'No se pudo completar la comprobación previa.'} as const
export default function LucasCheckout(){
 const [status,setStatus]=useState(''),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[used,setUsed]=useState(false),lock=useRef(false)
 async function generar(){
  if(lock.current||used||!window.confirm('Generar una sola configuración de checkout en Whop para la cartera de prueba, sin realizar una compra. ¿Continuar?'))return
  lock.current=true;setBusy(true);setUsed(true);setStatus('');setUrl('')
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/lucas-checkout',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(39000)})
   const data=await response.json()
   if(!response.ok||!data||!Object.hasOwn(messages,data.estado)||data.atribucionComprobada!==false||Object.keys(data).sort().join(',')!=='atribucionComprobada,estado,url')throw Error()
   if(data.estado==='configuracion_confirmada'){
    if(typeof data.url!=='string'||!/^https:\/\/whop\.com\/checkout\/(?:ch_[A-Za-z0-9]{1,80}\/|plan_psM8j7IyE5QqG\/\?session=ch_[A-Za-z0-9]{1,80})$/.test(data.url))throw Error()
    setUrl(data.url)
   }else if(data.url!==null)throw Error()
   setStatus(messages[data.estado as keyof typeof messages])
  }catch{setStatus(messages.incierto_no_reintentar)}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-xl">Enlace piloto de Lucas</h2><p className="mt-2 text-sm text-[#655B56]">Cartera Michael Kors Jet Set Negra · código aportado lucassion. Genera una configuración de Whop, sin pago, cambio de stock o porcentaje.</p><button type="button" disabled={busy||used} onClick={()=>void generar()} className="mt-3 min-h-11 rounded-full border border-[#294A38] px-5 text-sm text-[#294A38] disabled:opacity-50">{busy?'Comprobando…':'Generar enlace de prueba'}</button>{status&&<p role="status" className="mt-3 text-sm">{status}</p>}{url&&<label className="mt-3 block text-sm">Enlace generado por Whop<input readOnly value={url} onFocus={e=>e.currentTarget.select()} className="mt-2 w-full rounded-xl border border-[#D8CFC8] p-3 text-sm"/></label>}</section>
}
