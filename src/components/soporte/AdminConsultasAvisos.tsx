'use client'

import Link from 'next/link'
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import NavigationIcon from '@/components/NavigationIcon'
import {CONSULTAS_BANDEJA_ACTUALIZADA,CONSULTAS_RESUMEN_ENDPOINT,CONSULTAS_RESUMEN_INTERVAL_MS,etiquetaCantidadConsultas,leerResumenAvisosConsultas,siguienteAlertaConsultas,textoCantidadConsultas,type AlertaConsultas,type ResumenAvisosConsultas} from '@/lib/admin-consultas-avisos'
import {accesoPerdido,solicitudConsulta} from './consulta-http'
type Avisos={habilitada:boolean;resumen:ResumenAvisosConsultas|null;desactualizada:boolean;alerta:AlertaConsultas|null;cerrar:()=>void}
const inicial:Avisos={habilitada:false,resumen:null,desactualizada:false,alerta:null,cerrar:()=>{}}
const ContextoAvisos=createContext<Avisos>(inicial)
export const useAdminConsultasAvisos=()=>useContext(ContextoAvisos)
export function AdminConsultasAvisosProvider({habilitada,children}:{habilitada:boolean;children:ReactNode}){
 const [resumen,setResumen]=useState<ResumenAvisosConsultas|null>(null),[alerta,setAlerta]=useState<AlertaConsultas|null>(null),[desactualizada,setDesactualizada]=useState(false)
 useEffect(()=>{
  if(!habilitada){setResumen(null);setAlerta(null);setDesactualizada(false);return}
  let vigente=true,acceso=true,anterior:ResumenAvisosConsultas|null=null,enCurso:AbortController|null=null,repetir=false
  let timer:ReturnType<typeof setTimeout>|null=null
  const visible=()=>document.visibilityState==='visible'
  function cancelarTimer(){if(timer!==null){clearTimeout(timer);timer=null}}
  function programar(){
   cancelarTimer()
   if(vigente&&acceso&&visible())timer=setTimeout(()=>{timer=null;void consultar()},CONSULTAS_RESUMEN_INTERVAL_MS)
  }
  async function consultar(){
   if(!vigente||!acceso||!visible())return
   cancelarTimer()
   if(enCurso){repetir=true;return}
   const control=new AbortController();enCurso=control
   try{
    const nuevo=leerResumenAvisosConsultas(await solicitudConsulta(CONSULTAS_RESUMEN_ENDPOINT,control.signal))
    if(!nuevo)throw Error()
    if(!vigente||control.signal.aborted||enCurso!==control)return
    const previo=anterior;anterior=nuevo
    setResumen(nuevo);setDesactualizada(false);setAlerta(a=>siguienteAlertaConsultas(previo,nuevo,a))
   }catch(e){
    if(!vigente||control.signal.aborted||enCurso!==control)return
    if(accesoPerdido(e)){
     // Fail closed: never leave another session's unread count or toast on screen.
     acceso=false;anterior=null;setResumen(null);setAlerta(null);setDesactualizada(false)
    }else setDesactualizada(true)
   }finally{
    if(enCurso===control)enCurso=null
    if(!vigente||!acceso)return
    if(repetir&&visible()){repetir=false;void consultar()}
    else{repetir=false;programar()}
   }
  }
  const alVolver=()=>{
   if(visible()){void consultar()}
   else{cancelarTimer();repetir=false;enCurso?.abort()}
  }
  const actualizar=()=>{if(visible())void consultar()}
  document.addEventListener('visibilitychange',alVolver)
  window.addEventListener('focus',actualizar)
  window.addEventListener(CONSULTAS_BANDEJA_ACTUALIZADA,actualizar)
  void consultar()
  return()=>{vigente=false;cancelarTimer();enCurso?.abort();document.removeEventListener('visibilitychange',alVolver);window.removeEventListener('focus',actualizar);window.removeEventListener(CONSULTAS_BANDEJA_ACTUALIZADA,actualizar)}
 },[habilitada])
 return <ContextoAvisos.Provider value={habilitada?{habilitada,resumen,desactualizada,alerta,cerrar:()=>setAlerta(null)}:inicial}>{children}</ContextoAvisos.Provider>
}
export function CantidadConsultasAdmin({cantidad,desactualizada=false,clara=false}:{cantidad:number;desactualizada?:boolean;clara?:boolean}){
 if(cantidad<=0)return null
 const etiqueta=textoCantidadConsultas(cantidad)+(desactualizada?' (último dato comprobado)':'')
 return <span title={etiqueta} aria-label={etiqueta} className={`inline-flex shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${clara?'bg-[#FFFDFA] text-[#294A38]':'bg-[#A43856] text-white'}`}>{etiquetaCantidadConsultas(cantidad)}</span>
}
export function CampanaConsultasAdmin(){
 const {habilitada,resumen,desactualizada}=useAdminConsultasAvisos()
 if(!habilitada)return null
 const cantidad=resumen?.mensajesSinLeer??0
 const etiqueta=cantidad>0?textoCantidadConsultas(cantidad)+(desactualizada?' (último dato comprobado)':''):'Consultas privadas'
 return <Link href="/admin/notificaciones/consultas" prefetch={false} title={etiqueta} aria-label={etiqueta} className="relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[#E7DDD5] bg-[#FFFDFA] text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] hover:bg-[#F4CAD8]/45"><NavigationIcon name="notificaciones"/>{cantidad>0&&<span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full border-2 border-[#FAF7F3] bg-[#A43856] px-1 text-center text-[10px] font-bold leading-4 tabular-nums text-white">{etiquetaCantidadConsultas(cantidad)}</span>}</Link>
}
export function AlertaConsultasAdmin(){
 const {habilitada,alerta,cerrar}=useAdminConsultasAvisos()
 if(!habilitada||!alerta)return null
 const cantidad=alerta.cantidad
 const texto=alerta.tipo==='nuevos'?(cantidad===1?'Llegó un nuevo mensaje de una alumna.':`Llegaron ${cantidad} nuevos mensajes de alumnas.`):(cantidad===1?'Tenés una consulta sin leer.':`Tenés ${cantidad} mensajes de alumnas sin leer.`)
 return <div className="sticky top-[76px] z-30 border-b border-[#E7DDD5] bg-[#E7EFE3] px-3 py-2 sm:px-8"><div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-[#294A38]"><p role="status" className="flex min-w-[150px] flex-1 items-center gap-2 font-medium"><NavigationIcon name="comunidad"/><span>{texto}</span></p><div className="flex shrink-0 items-center gap-2"><Link href="/admin/notificaciones/consultas" prefetch={false} onClick={cerrar} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Ver consultas</Link><button type="button" onClick={cerrar} aria-label="Cerrar aviso de consultas" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">×</button></div></div></div>
}
