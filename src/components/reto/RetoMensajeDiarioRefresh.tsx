'use client'
import {useEffect,useRef} from 'react'
import {useRouter} from 'next/navigation'
import {fechaMensajeReto,momentoMensajeReto} from '@/lib/reto-mensaje-diario'
/** Refresh only when the Argentine calendar day or greeting phase changes.
 * No notification, no polling request on unchanged days, no form mutation. */
export default function RetoMensajeDiarioRefresh({fecha,saludo}:{fecha:string;saludo:string}){
 const router=useRouter(),solicitado=useRef<string|null>(null)
 useEffect(()=>{
  const original=fecha+'|'+(saludo.match(/Buenos días|Buenas tardes|Buenas noches/)?.[0]??'')
  function comprobar(){
   if(document.hidden)return
   const actual=fechaMensajeReto()+'|'+momentoMensajeReto()
   if(actual!==original&&solicitado.current!==actual){solicitado.current=actual;router.refresh()}
  }
  const timer=window.setInterval(comprobar,60_000);document.addEventListener('visibilitychange',comprobar);comprobar()
  return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',comprobar)}
 },[fecha,saludo,router])
 return null
}
