'use client'
import {useId} from 'react'
import {longitudesDatosEnvio,type DatosEnvio,type ReferenciaWhop} from '@/lib/pedidos-datos-envio-ui'
const input='mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[#E7DDD5] bg-white px-3 py-2 text-base text-[#211C19] focus-visible:outline-2 focus-visible:outline-[#294A38] disabled:opacity-50'
const provinces=['Buenos Aires','Ciudad Autónoma de Buenos Aires','Catamarca','Chaco','Chubut','Córdoba','Corrientes','Entre Ríos','Formosa','Jujuy','La Pampa','La Rioja','Mendoza','Misiones','Neuquén','Río Negro','Salta','San Juan','San Luis','Santa Cruz','Santa Fe','Santiago del Estero','Tierra del Fuego','Tucumán']
type TextKey=Exclude<keyof DatosEnvio,'sinNumero'>
export default function DatosEnvioForm({valor,onChange,ocupado,soloLectura=false}:{valor:DatosEnvio;onChange:(v:DatosEnvio)=>void;ocupado:boolean;soloLectura?:boolean}){
 const disabled=ocupado||soloLectura,datalistId=useId()
 const field=(name:TextKey,label:string,opts:{required?:boolean;type?:'text'|'tel'|'email';inputMode?:'text'|'numeric'|'tel'|'email';placeholder?:string;wide?:boolean;off?:boolean}={})=><label key={name} className={`block min-w-0 text-xs font-semibold text-[#655B56] ${opts.wide?'sm:col-span-2':''}`}>{label}{opts.required?' *':''}<input type={opts.type??'text'} inputMode={opts.inputMode} autoComplete="off" value={valor[name]??''} maxLength={longitudesDatosEnvio[name]} required={opts.required&&!opts.off} disabled={disabled||opts.off} onChange={e=>onChange({...valor,[name]:e.currentTarget.value})} placeholder={opts.placeholder} className={input}/></label>
 return <div className="min-w-0"><div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
  {field('nombre','Nombre',{required:true})}{field('apellido','Apellido',{required:true})}{field('dni','DNI',{required:true,inputMode:'numeric',placeholder:'Sin puntos'})}{field('telefono','Teléfono',{required:true,type:'tel',inputMode:'tel',placeholder:'Con código de área'})}{field('email','Email',{required:true,type:'email',inputMode:'email',wide:true})}
  <label className="block min-w-0 text-xs font-semibold text-[#655B56]">Provincia *<input list={datalistId} type="text" required autoComplete="off" maxLength={100} value={valor.provincia??''} disabled={disabled} onChange={e=>onChange({...valor,provincia:e.currentTarget.value})} placeholder="Ej. Santa Fe" className={input}/></label>
  {field('localidad','Localidad',{required:true})}{field('calle','Calle',{required:true,wide:true})}{field('altura','Número',{required:!valor.sinNumero,off:valor.sinNumero})}
  <label className="flex min-h-11 items-end gap-2 text-xs font-semibold leading-5 text-[#655B56] pb-2"><input type="checkbox" checked={valor.sinNumero} disabled={disabled} onChange={e=>onChange({...valor,sinNumero:e.currentTarget.checked,altura:e.currentTarget.checked?null:valor.altura})} className="h-4 w-4 shrink-0 accent-[#294A38]"/>Sin número</label>
  {field('cp','Código postal',{required:true,placeholder:'2000 o CPA'})}{field('piso','Piso')}{field('depto','Departamento')}
  <label className="block min-w-0 text-xs font-semibold text-[#655B56] sm:col-span-2">Indicaciones de entrega (opcional)<textarea rows={2} maxLength={500} value={valor.indicaciones??''} disabled={disabled} onChange={e=>onChange({...valor,indicaciones:e.currentTarget.value})} className={input}/></label>
 </div><datalist id={datalistId}>{provinces.map(p=><option value={p} key={p}/>)}</datalist>{!soloLectura&&<p className="mt-2 text-xs text-[#746A64]">* Datos obligatorios. Comprobá que correspondan a quien recibe el pedido.</p>}</div>
}
export function ResumenDatosEnvio({valor}:{valor:DatosEnvio}){
 const lines=[['Destinataria',[valor.nombre,valor.apellido].filter(Boolean).join(' ')],['DNI',valor.dni],['Teléfono',valor.telefono],['Email',valor.email],['Provincia',valor.provincia],['Localidad',valor.localidad],['Dirección',[valor.calle,valor.sinNumero?'Sin número':valor.altura].filter(Boolean).join(' ')],['Código postal',valor.cp],['Piso',valor.piso],['Departamento',valor.depto],['Indicaciones',valor.indicaciones]]
 return <dl className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">{lines.filter(([,v])=>v).map(([k,v])=><div key={k} className="min-w-0 rounded-lg bg-white p-2"><dt className="text-[11px] font-medium text-[#746A64]">{k}</dt><dd className="mt-1 break-words text-sm font-medium text-[#211C19] [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
}

export function ReferenciaDatosWhop({referencia}:{referencia:ReferenciaWhop|null}){
 if(!referencia||!Object.values(referencia).some(Boolean))return null
 return <aside className="mb-3 min-w-0 rounded-xl border border-[#E7DDD5] bg-white p-3 text-xs leading-5 text-[#655B56]"><p className="font-semibold text-[#294A38]">Datos ingresados en Whop</p>{referencia.nombre&&<p className="mt-1 break-words">{referencia.nombre}</p>}{(referencia.direccion||referencia.linea2)&&<p className="mt-1 break-words">{[referencia.direccion,referencia.linea2].filter(Boolean).join(' · ')}</p>}<p className="mt-1">Usalos como referencia para completar nombre, apellido, calle y número por separado.</p></aside>
}
