'use client'

import {useEffect,useId,useMemo,useRef,useState,type ChangeEvent} from 'react'
import {contenidoHistoriaReto,periodoHistoriaReto,proyectarHistoriasReto,RETO_STORY_CAPTION,RETO_STORY_TAG,STORY_HEIGHT,STORY_WIDTH,type HistoriasReto,type StoryPeriod} from '@/lib/reto-share-story'
import {cargarLogoHistoriaReto,dibujarHistoriaReto} from '@/lib/reto-share-image'
import {liberarFotoHistoriaReto,prepararFotoHistoriaReto,type FotoLocalHistoriaReto} from '@/lib/reto-share-photo-client'
import s from './RetoRedes.module.css'

type Foto={revision:number;local:FotoLocalHistoriaReto}
type Archivo={key:string;blob:Blob;url:string}
function aborted(error:unknown){return error instanceof DOMException&&error.name==='AbortError'}
async function leerHistorias(signal:AbortSignal){
 const res=await fetch('/api/reto-diciembre/ventas',{method:'GET',cache:'no-store',credentials:'same-origin',signal})
 if(!res.ok)throw Error('No disponible')
 const rawDate=res.headers?.get('date'),serverTime=rawDate?new Date(rawDate):new Date()
 const projected=proyectarHistoriasReto(await res.json(),serverTime)
 if(!projected)throw Error('Datos sin confirmar')
 return projected
}
const archivoNombre=(periodo:StoryPeriod)=>'mi-reto-diciembre-'+(periodo==='semana'?'ultimos-7-dias':'diciembre')+'.png'

export default function RetoRedes({ancla=true}:{ancla?:boolean}={}){
 const [data,setData]=useState<HistoriasReto|null>(null),[loading,setLoading]=useState(true),[reload,setReload]=useState(0),[readError,setReadError]=useState('')
 const [periodo,setPeriodo]=useState<StoryPeriod>('diciembre'),[facturacion,setFacturacion]=useState(true),[comision,setComision]=useState(false)
 const [photo,setPhoto]=useState<Foto|null>(null),[photoBusy,setPhotoBusy]=useState(false),[photoError,setPhotoError]=useState('')
 const [archivo,setArchivo]=useState<Archivo|null>(null),[renderError,setRenderError]=useState(''),[status,setStatus]=useState(''),[shareBusy,setShareBusy]=useState(false)
 const fileInput=useRef<HTMLInputElement>(null),photoController=useRef<AbortController|null>(null),photoVersion=useRef(0),shareLock=useRef(false),exportKey=useRef<string|null>(null),photoBusyRef=useRef(false)
 const titleId=useId(),fileId=useId(),periodId=useId()
 const historia=data?.[periodo]??null
 const visible=useMemo(()=>historia?contenidoHistoriaReto(historia,{mostrarFacturacion:facturacion,mostrarComision:comision}):null,[historia,facturacion,comision])
 const key=visible?JSON.stringify([visible,photo?.revision??0]):''
 const ready=Boolean(key&&archivo?.key===key&&!loading&&!photoBusy&&!renderError)
 const preview=historia?.vistaPrevia===true
 const canExport=ready&&!preview&&!shareBusy
 useEffect(()=>{
  const controller=new AbortController()
  void leerHistorias(controller.signal).then(value=>{if(!controller.signal.aborted){setData(value);setReadError('')}}).catch(()=>{if(!controller.signal.aborted){setData(null);setReadError('No pudimos comprobar tus resultados. Volvé a intentarlo.')}}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[reload])
 useEffect(()=>()=>{photoController.current?.abort()},[])
 useEffect(()=>()=>{liberarFotoHistoriaReto(photo?.local)},[photo])
 useEffect(()=>{
  if(!visible||!key)return
  const element=document.createElement('canvas')
  let canceled=false,previewUrl:string|null=null
  async function draw(){
   try{
    if(document.fonts)await document.fonts.ready
    if(canceled)return
    element.width=STORY_WIDTH;element.height=STORY_HEIGHT
    const context=element.getContext('2d')
    if(!context)throw Error()
    const root=getComputedStyle(document.documentElement),sans=root.getPropertyValue('--font-dm-sans').trim()||'Arial, sans-serif',editorial=root.getPropertyValue('--font-playfair').trim()||'Georgia, serif',impact=root.getPropertyValue('--font-poppins').trim()||sans
    if(document.fonts&&impact!==sans)await document.fonts.load(`700 32px ${impact}`)
    const logo=await cargarLogoHistoriaReto()
    if(canceled)return
    dibujarHistoriaReto(context,visible!,{sans,editorial,impact},photo?.local,logo)
    element.toBlob(blob=>{
     if(canceled)return
     if(!blob||blob.type!=='image/png'||blob.size<=0||blob.size>16*1024*1024){setRenderError('No pudimos generar la historia. Probá desde otro navegador.');return}
     previewUrl=URL.createObjectURL(blob);exportKey.current=visible!.vistaPrevia?null:key;setArchivo({key,blob,url:previewUrl});setRenderError('')
    },'image/png')
   }catch{if(!canceled)setRenderError('No pudimos preparar tu historia. Volvé a intentarlo.')}
  }
  void draw()
  return()=>{canceled=true;if(exportKey.current===key)exportKey.current=null;if(previewUrl)URL.revokeObjectURL(previewUrl);element.width=0;element.height=0}
 },[key,visible,photo])
 function actualizar(){
  exportKey.current=null;setLoading(true);setData(null);setArchivo(null);setReadError('');setRenderError('');setStatus('');setReload(n=>n+1)
 }
 function modificar(){exportKey.current=null;setArchivo(null);setRenderError('');setStatus('')}
 async function elegirFoto(event:ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0]
  if(!file)return
  photoController.current?.abort()
  const controller=new AbortController();photoController.current=controller;const revision=++photoVersion.current
  photoBusyRef.current=true;setPhotoBusy(true);setPhotoError('');setStatus('')
  try{
   const local=await prepararFotoHistoriaReto(file,controller.signal)
   if(controller.signal.aborted||revision!==photoVersion.current){liberarFotoHistoriaReto(local);return}
   exportKey.current=null;setArchivo(null);setPhoto({revision,local});setRenderError('')
  }catch(e){if(!controller.signal.aborted)setPhotoError(e instanceof Error?e.message:'No pudimos preparar esta foto. Probá otra imagen.')}
  finally{if(!controller.signal.aborted&&revision===photoVersion.current){photoBusyRef.current=false;setPhotoBusy(false)};if(fileInput.current)fileInput.current.value=''}
 }
 function quitarFoto(){
  photoController.current?.abort();photoController.current=null;photoVersion.current++;if(photo){exportKey.current=null;setArchivo(null);setPhoto(null)}photoBusyRef.current=false;setPhotoBusy(false);setPhotoError('');setRenderError('');setStatus('')
  if(fileInput.current)fileInput.current.value=''
 }
 function descargarArchivo(file:Archivo){
  try{
   const url=URL.createObjectURL(file.blob),link=document.createElement('a')
   link.href=url;link.download=archivoNombre(periodo);document.body.appendChild(link)
   try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
   setStatus('Historia descargada. Podés subirla a Instagram y etiquetar a Flor.')
  }catch{setStatus('No pudimos iniciar la descarga. Probá de nuevo o compartí desde el celular.')}
 }
 async function exportar(native:boolean){
  if(!canExport||!archivo||archivo.key!==key||exportKey.current!==key||photoBusyRef.current||shareLock.current)return
  shareLock.current=true;setShareBusy(true);setStatus('')
  try{
   // Never export a cached chart after a signed dispute/refund placed its
   // contributing payment on hold. Revalidate the exact visible projection
   // before the user's explicit download/share action.
   const latest=await leerHistorias(AbortSignal.timeout(12000))
   const actual=contenidoHistoriaReto(latest[periodo],{mostrarFacturacion:facturacion,mostrarComision:comision})
   const currentKey=JSON.stringify([actual,photo?.revision??0])
   if(exportKey.current!==key||photoBusyRef.current)return
   if(latest[periodo].vistaPrevia||currentKey!==key){
    exportKey.current=null;setArchivo(null);setData(latest);setRenderError('');setReadError('')
    setStatus('Tus resultados cambiaron. Revisá la historia actualizada antes de compartirla.');return
   }
   if(!native){descargarArchivo(archivo);return}
   let file:File
   try{file=new File([archivo.blob],archivoNombre(periodo),{type:'image/png'});if(!navigator.share||!navigator.canShare?.({files:[file]})){descargarArchivo(archivo);return}}
   catch{descargarArchivo(archivo);return}
   // Some devices require a fresh gesture after the server recheck. If the
   // chooser cannot open, no image is sent; the verified PNG can be downloaded.
   try{await navigator.share({files:[file],title:'Mis resultados · Reto Diciembre'});setStatus('Imagen enviada al menú de compartir de tu dispositivo.')}
   catch(e){if(!aborted(e))setStatus('No pudimos abrir Compartir. Usá Descargar PNG.')}
  }catch{
   if(exportKey.current===key){exportKey.current=null;setArchivo(null);setData(null);setReadError('No pudimos comprobar tus resultados actuales. Actualizá antes de compartir.')}
  }finally{shareLock.current=false;setShareBusy(false)}
 }
 function descargar(){void exportar(false)}
 function compartir(){void exportar(true)}
 async function copiarEtiqueta(caption=false){
  if(preview)return
  try{await navigator.clipboard.writeText(caption?RETO_STORY_CAPTION:RETO_STORY_TAG);setStatus(caption?'Texto copiado.':'Etiqueta de Flor copiada.')}
  catch{setStatus('Seleccioná el texto para copiarlo manualmente.')}
 }
 return <section id={ancla?'para-redes-reto':undefined} className={s.root} aria-labelledby={titleId}>
  <div className={s.header}><div><p className={s.eyebrow}>Tus resultados, tu historia</p><h3 id={titleId}>Para redes.</h3><p>Celebrá tus avances con una historia hecha a partir de tus ventas verificadas.</p></div><button type="button" className={s.ghost} disabled={loading} onClick={actualizar}>Actualizar resultados</button></div>
  {loading?<p role="status" className={s.loading}>Estamos comprobando tus resultados…</p>:readError?<p role="alert" className={s.notice}>{readError}</p>:historia&&visible&&<>
   {preview&&<p role="status" className={s.qa}>Vista de prueba · no suma al ranking · no se puede exportar</p>}
   <div className={s.layout}>
    <figure className={s.previewFrame}>
     <div className={s.canvasWrap}>
      {/* The preview is the exact generated local PNG, not a second render. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ready&&archivo&&<img src={archivo.url} width={STORY_WIDTH} height={STORY_HEIGHT} className={s.canvas} alt={`Historia: ${visible.periodo}. ${visible.principal.label}: ${visible.principal.valor}. ${visible.secundarios.map(m=>m.label+': '+m.valor).join('. ')}. ${preview?'Vista de prueba, no publicar.':''}`}/>}
      {!ready&&<div className={s.canvasLoading} role="status">{renderError?'Vista previa no disponible':'Preparando tu historia…'}</div>}
     </div>
     <figcaption>Vista previa · Historia 1080 × 1920</figcaption>
    </figure>
    <div className={s.controls}>
     <div className={s.period}><label className={s.label} htmlFor={periodId}>Período de tus resultados</label><select id={periodId} value={periodo} onChange={e=>{setPeriodo(e.target.value as StoryPeriod);modificar()}}><option value="diciembre">Diciembre a la fecha</option><option value="semana">Últimos 7 días</option></select><span>{periodoHistoriaReto(historia)}</span></div>
     <fieldset className={s.privacy}><legend className={s.label}>Elegí lo que querés mostrar</legend>
      <label><input type="checkbox" checked={facturacion} onChange={e=>{setFacturacion(e.target.checked);modificar()}}/>Mi facturación y puntos</label>
      <label><input type="checkbox" checked={comision} onChange={e=>{setComision(e.target.checked);modificar()}}/>Mi comisión ganada</label>
      <p>Si ocultás la facturación, los gráficos muestran cantidad de ventas, no importes.</p>
     </fieldset>
     <div className={s.photo}><label className={s.label} htmlFor={fileId}>Personalizala con tu foto <span>Opcional</span></label><p>Una foto tuya, no comprobantes ni datos de clientas. Se procesa solo en tu dispositivo y no se guarda en Socias.</p><input id={fileId} ref={fileInput} className={s.file} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void elegirFoto(e)} disabled={shareBusy}/><div className={s.photoStatus}>{photoBusy?<span role="status">Preparando foto…</span>:photo?<span>Tu foto está incluida</span>:<span>JPG, PNG o WebP</span>}{(photo||photoBusy)&&<button type="button" className={s.textButton} onClick={quitarFoto}>Quitar foto</button>}</div>{photoError&&<p role="alert" className={s.error}>{photoError}</p>}</div>
     <div className={s.publish}><p className={s.label}>Etiquetá a Flor al compartir</p><p className={s.tag}>{RETO_STORY_TAG}</p><p className={s.caption}>{RETO_STORY_CAPTION}</p><button type="button" className={s.textButton} disabled={preview} onClick={()=>void copiarEtiqueta()}>Copiar etiqueta</button><button type="button" className={s.textButton} disabled={preview} onClick={()=>void copiarEtiqueta(true)}>Copiar texto</button></div>
     <div className={s.actions}><button type="button" className={s.primary} disabled={!canExport} onClick={descargar}>Descargar PNG</button><button type="button" className={s.secondary} disabled={!canExport} onClick={()=>void compartir()}>{shareBusy?'Abriendo…':'Compartir historia'}</button></div>
     <p className={s.footnote}>Revisá qué datos incluye tu historia antes de compartir. No se publica automáticamente en ninguna red.</p>
     {status&&<p role="status" className={s.notice}>{status}</p>}{renderError&&<p role="alert" className={s.error}>{renderError}</p>}
    </div>
   </div>
  </>}
 </section>
}
