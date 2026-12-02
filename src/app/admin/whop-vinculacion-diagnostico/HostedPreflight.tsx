'use client'
import {useRef,useState} from 'react'
type Resultado={estado:string;precioARS?:number;stock?:number;httpStatus?:number}
const labels:Record<string,string>={preflight_ok:'Producto vigente comprobado',catalogo_desactualizado:'Precio o variante del catálogo desactualizados: no apto para crear checkout',producto_no_elegible:'Producto, variante, precio o stock no coinciden',identity:'Cuenta de MujerBlack no comprobada',http:'Whop no autorizó o no completó la lectura',invalid_response:'Respuesta no reconocida',transport:'Consulta no disponible',denegado:'Acceso no comprobado',deshabilitado:'Prueba deshabilitada'}
export default function HostedPreflight({habilitado}:{habilitado:boolean}){
 const [r,setR]=useState<Resultado|null>(null),[busy,setBusy]=useState(false),lock=useRef(false)
 async function consultar(){
  if(!habilitado||lock.current)return;lock.current=true;setBusy(true);setR(null)
  try{const res=await fetch('/api/admin/whop/hosted-checkout-preflight',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(25000)}),data=await res.json()
   setR(data&&typeof data.estado==='string'?data:{estado:'transport'})
  }catch{setR({estado:'transport'})}finally{lock.current=false;setBusy(false)}
 }
 return <section className="mt-6 border-t border-[#E7DDD5] pt-5"><h2 className="font-serif text-xl">Comprobar producto para checkout alojado</h2><p className="mt-2 text-sm text-[#746A64]">Solo lectura de Michael Kors Jet Set Negra. No crea un checkout, no vincula una cuenta ni confirma comisiones.</p>{habilitado?<button type="button" disabled={busy} onClick={()=>void consultar()} className="mt-3 min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white disabled:opacity-50">{busy?'Consultando…':'Comprobar producto en Whop'}</button>:<p role="status" className="mt-3 text-sm">Prueba deshabilitada. No se llamó al proveedor.</p>}{r&&<div role="status" className="mt-4 rounded-xl border border-[#E7DDD5] p-4 text-sm"><p className="font-medium">{labels[r.estado]??'Consulta no disponible'}{r.estado==='http'&&Number.isInteger(r.httpStatus)?' (HTTP '+r.httpStatus+')':''}</p>{Number.isFinite(r.precioARS)&&Number.isSafeInteger(r.stock)&&<p className="mt-2">Whop: ARS {r.precioARS!.toLocaleString('es-AR')} · Stock {r.stock}</p>}<p className="mt-3 text-xs text-[#746A64]">Resultado preliminar de inventario; la atribución y el permiso de creación siguen sin verificar.</p></div>}</section>
}
