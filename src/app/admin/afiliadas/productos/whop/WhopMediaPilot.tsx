'use client'

import { useEffect, useRef, useState } from 'react'

type Props={product:string;sku:string;sha:string}
const LIMIT=3*1024*1024
const mensajes:Record<string,string>={
 confirmado:'Foto asociada y confirmada en la galería.',
 deshabilitado:'La carga está deshabilitada.',
 imagen_invalida:'El archivo no coincide con la foto aprobada o no cumple el formato.',
 cuenta_no_verificada:'No pudimos comprobar la cuenta de MujerBlack.',
 producto_no_verificado:'No pudimos comprobar el producto y su SKU.',
 galeria_existente:'El producto ya tiene galería. No la modificamos.',
 archivo_no_confirmado:'No pudimos confirmar el archivo. Puede haber quedado almacenado. No reintentes sin revisar.',
 adjunto_no_confirmado:'No pudimos confirmar la asociación. Revisá la galería antes de repetir.',
 bloqueado:'No pudimos confirmar el resultado. Revisá el producto antes de repetir.',
}
export default function WhopMediaPilot({product,sku,sha}:Props){
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[checked,setChecked]=useState(false),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[message,setMessage]=useState('')
 const sequence=useRef(0),lock=useRef(false)
 useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);setPreview(url);return()=>{URL.revokeObjectURL(url)}},[file])
 async function elegir(next:File|null){
  const i=++sequence.current;setFile(null);setChecked(false);setVerified(false);setMessage('')
  if(!next)return
  if(!['image/jpeg','image/png'].includes(next.type)||next.size===0||next.size>LIMIT){setMessage('Elegí la foto aprobada en JPG o PNG, hasta 3 MB.');return}
  try{
   const digest=await crypto.subtle.digest('SHA-256',await next.arrayBuffer())
   const actual=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')
   if(i!==sequence.current)return
   if(actual!==sha){setMessage('Este archivo no coincide con la foto aprobada.');return}
   setFile(next);setVerified(true)
  }catch{if(i===sequence.current)setMessage('No pudimos comprobar el archivo.')}
 }
 async function publicar(){
  if(!file||!verified||!checked||sent||lock.current)return
  lock.current=true;setBusy(true);setSent(true);setMessage('')
  try{
   const r=await fetch('/api/admin/afiliadas/productos/whop/media',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':file.type,'x-confirmar-foto-publica':'publicar-solo-foto-aprobada'},body:file})
   const value:unknown=await r.json()
   const estado=value&&typeof value==='object'&&'estado' in value?value.estado:null
   setMessage(typeof estado==='string'&&estado==='confirmado'&&r.ok?mensajes.confirmado:typeof estado==='string'&&estado!=='confirmado'&&Object.hasOwn(mensajes,estado)?mensajes[estado]:mensajes.bloqueado)
  }catch{setMessage(mensajes.bloqueado)}
  finally{setBusy(false)}
 }
 return <section aria-labelledby="whop-media-pilot" className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-6">
  <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#294A38]">Prueba controlada · Una foto</p>
  <h2 id="whop-media-pilot" className="mt-2 font-serif text-2xl">Asociar foto aprobada</h2>
  <p className="mt-2 text-sm leading-6 text-[#655B56]">Solo para este producto. No cambia precios, stock, publicación ni comisiones. Si ya existe una galería no se reemplaza.</p>
  <dl className="mt-4 grid gap-2 text-sm"><div><dt className="font-medium">SKU</dt><dd className="break-all text-[#655B56]">{sku}</dd></div><div><dt className="font-medium">Identificador de producto</dt><dd className="break-all text-[#655B56]">{product}</dd></div></dl>
  <label className="mt-5 block text-sm font-medium">Elegí el archivo aprobado<input type="file" accept="image/jpeg,image/png" disabled={sent||busy} onChange={e=>void elegir(e.currentTarget.files?.[0]??null)} className="mt-2 block w-full min-w-0 text-sm file:mr-3 file:rounded-full file:border file:border-[#E7DDD5] file:bg-[#F4EFEA] file:px-4 file:py-3 file:text-[#294A38]"/></label>
  {preview&&file&&<img src={preview} alt="Vista previa local de la foto aprobada" className="mt-4 aspect-video w-full rounded-2xl bg-[#F4EFEA] object-contain"/>}
  {verified&&<p className="mt-3 text-sm font-medium text-[#294A38]">El archivo coincide con la foto aprobada.</p>}
  <label className="mt-5 flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={checked} disabled={!verified||busy||sent} onChange={e=>setChecked(e.target.checked)} className="mt-1 h-5 w-5 shrink-0"/><span>Confirmo que esta foto puede quedar accesible de forma permanente y que nadie está editando la galería en Whop.</span></label>
  <button type="button" disabled={!verified||!checked||busy||sent} onClick={()=>void publicar()} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?'Comprobando y asociando…':sent?'Solicitud realizada':'Asociar foto aprobada'}</button>
  {message&&<p role="status" className="mt-4 rounded-xl bg-[#F4EFEA] p-3 text-sm leading-6">{message}</p>}
  {sent&&<p className="mt-3 text-xs leading-5 text-[#746A64]">No se hace otro intento desde esta vista. Comprobá el producto antes de realizar una nueva operación.</p>}
 </section>
}
