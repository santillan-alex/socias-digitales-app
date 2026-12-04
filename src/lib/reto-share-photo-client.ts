import {prepararFotoComunidad} from './community-photo-client'
import type {FotoHistoriaReto} from './reto-share-image'

export type FotoLocalHistoriaReto=FotoHistoriaReto&{source:HTMLCanvasElement}
const cancel=(signal:AbortSignal)=>{if(signal.aborted)throw new DOMException('Preparación cancelada.','AbortError')}

/** Local-only decode/re-encode. Never returns a filename, original metadata,
 * data URL, remote URL, upload or storage location. Canvas can be released
 * immediately after the photo is replaced/removed. */
export async function prepararFotoHistoriaReto(file:File,signal:AbortSignal):Promise<FotoLocalHistoriaReto>{
 const prepared=await prepararFotoComunidad(file,signal)
 cancel(signal)
 const url=URL.createObjectURL(prepared.archivo),image=new Image()
 try{
  await new Promise<void>((resolve,reject)=>{
   let finished=false
   const finish=(error?:Error)=>{if(finished)return;finished=true;clearTimeout(timeout);signal.removeEventListener('abort',abort);image.onload=null;image.onerror=null;if(error)reject(error);else resolve()}
   const abort=()=>finish(new DOMException('Preparación cancelada.','AbortError'))
   const timeout=setTimeout(()=>finish(Error('No pudimos abrir la foto.')),15000)
   image.onload=()=>finish();image.onerror=()=>finish(Error('No pudimos abrir la foto.'));signal.addEventListener('abort',abort,{once:true});image.src=url
   if(signal.aborted)abort()
  })
  cancel(signal)
  const originalWidth=image.naturalWidth,originalHeight=image.naturalHeight
  if(!Number.isSafeInteger(originalWidth)||!Number.isSafeInteger(originalHeight)||originalWidth<1||originalHeight<1||originalWidth*originalHeight>2048*2048)throw Error('No pudimos preparar esta foto.')
  const scale=Math.min(1,1440/Math.max(originalWidth,originalHeight)),width=Math.max(1,Math.round(originalWidth*scale)),height=Math.max(1,Math.round(originalHeight*scale)),canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx){canvas.width=0;canvas.height=0;throw Error('No pudimos preparar esta foto.')}
  try{ctx.drawImage(image,0,0,width,height);cancel(signal);return {source:canvas,width,height}}
  catch(e){canvas.width=0;canvas.height=0;throw e}
 }finally{image.src='';URL.revokeObjectURL(url)}
}
export function liberarFotoHistoriaReto(photo:FotoLocalHistoriaReto|null|undefined){if(photo){photo.source.width=0;photo.source.height=0}}
