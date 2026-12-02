'use client'
import {useRef,useState} from 'react'
type Resultado={estado:string;httpStatus?:number;sellerId?:string;affiliateId?:string;userId?:string}
const labels:Record<string,string>={verificado:'Identidad activa encontrada',disabled:'Consulta deshabilitada',deshabilitado:'Piloto no configurado',denegado:'Acceso no comprobado',identity:'Identidad de la cuenta no comprobada',http:'Whop no autorizó o no completó la lectura',invalid_response:'Respuesta no reconocida',incomplete:'Lista incompleta',no_exact_match:'Sin coincidencia exacta',invalid_binding:'Vínculo no comprobado',transport:'Consulta no disponible'}
export default function Diagnostico({habilitado}:{habilitado:boolean}){
 const [r,setR]=useState<Resultado|null>(null),[busy,setBusy]=useState(false),lock=useRef(false)
 async function consultar(){
  if(!habilitado||lock.current)return;lock.current=true;setBusy(true);setR(null)
  try{const res=await fetch('/api/admin/whop/affiliate-pilot-diagnostic',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(20000)}),data=await res.json()
   setR(data&&typeof data.estado==='string'?data:{estado:'transport'})
  }catch{setR({estado:'transport'})}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-6 border-t border-[#E7DDD5] pt-5">{habilitado?<button type="button" disabled={busy} onClick={()=>void consultar()} className="min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white disabled:opacity-50">{busy?'Consultando…':'Consultar afiliación en Whop'}</button>:<p role="status" className="text-sm text-[#746A64]">El piloto privado no está configurado; no se llamó a Whop.</p>}
 {r&&<div role="status" className="mt-4 rounded-xl border border-[#E7DDD5] p-4 text-sm"><p className="font-medium">{labels[r.estado]??'Consulta no disponible'}{r.estado==='http'&&Number.isInteger(r.httpStatus)?' (HTTP '+r.httpStatus+')':''}</p>{r.estado==='verificado'&&r.sellerId&&r.affiliateId&&r.userId&&<dl className="mt-3 space-y-2 break-all text-xs"><div><dt>Vendedor</dt><dd>{r.sellerId}</dd></div><div><dt>Afiliación</dt><dd>{r.affiliateId}</dd></div><div><dt>Identidad Whop</dt><dd>{r.userId}</dd></div></dl>}<p className="mt-3 text-xs text-[#746A64]">Resultado de lectura, no aprobación ni validación de atribución de una venta.</p></div>}</section>
}
