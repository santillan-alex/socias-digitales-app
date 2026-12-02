'use client'
import {useRef,useState} from 'react'
const mensajes={deshabilitado:'Diagnóstico no habilitado.',cuenta_no_verificada:'No pudimos comprobar la cuenta MujerBlack.',no_autorizado:'Whop no autorizó la consulta.',sin_permiso:'Whop no permitió leer afiliaciones.',limite:'Whop limitó las consultas.',producto_no_confirmado:'No pudimos confirmar el producto exacto.',incompleto:'La respuesta fue incompleta o ambigua.',sin_coincidencia:'No encontramos una afiliación activa exacta para esta cartera.',coincidencia_activa:'Whop informó una afiliación activa exacta para esta cartera.',error:'No pudimos completar la consulta.'} as const
export default function LucasDiagnostic(){
 const [estado,setEstado]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false)
 async function consultar(){
  if(lock.current)return;lock.current=true;setBusy(true);setEstado('')
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/lucas-diagnostic',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(39000)})
   const x=await response.json()
   if(!response.ok||!x||!Object.hasOwn(mensajes,x.estado)||x.atribucionComprobada!==false||Object.keys(x).sort().join(',')!=='atribucionComprobada,estado')throw Error()
   setEstado(mensajes[x.estado as keyof typeof mensajes])
  }catch{setEstado(mensajes.error)}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-xl">Prueba puntual de afiliación</h2><p className="mt-2 text-sm text-[#655B56]">Lucas · Cartera Michael Kors Jet Set Negra. Solo lectura, sin enlaces, cobros ni cambios.</p><button type="button" disabled={busy} onClick={()=>void consultar()} className="mt-3 min-h-11 rounded-full border border-[#294A38] px-5 text-sm text-[#294A38] disabled:opacity-50">{busy?'Consultando…':'Comprobar afiliación activa'}</button>{estado&&<p role="status" className="mt-3 text-sm">{estado} La atribución del enlace y las comisiones no se comprobaron.</p>}</section>
}
