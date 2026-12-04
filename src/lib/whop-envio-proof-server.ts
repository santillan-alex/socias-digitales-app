import 'server-only'
import {createHash} from 'node:crypto'
import {normalizarPruebaUsd} from './ranking-usd-server'
export const MAX_COMPROBANTE_ENVIO=3*1024*1024
export type ArchivoEnvio={bytes:Uint8Array;mime:string}
export type ComprobanteNormalizado={bytes:Buffer;mime:'image/webp'|'application/pdf';digest:string}
/** PDFs are NEVER interpreted by the app: only opaque private attachments.
 * Enforce exact declared type, PDF header/trailer and a bounded valid xref
 * offset, reject malformed/obviously active/encrypted attachments. */
function pdfLegible(bytes:Buffer):boolean{
 if(bytes.length<80||bytes.length>MAX_COMPROBANTE_ENVIO)return false
 const text=bytes.toString('latin1')
 if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text))return false
 const tail=text.slice(-2048).match(/startxref[\t\r\n ]+(\d{1,10})[\t\r\n ]+%%EOF[\t\r\n ]*$/)
 if(!tail)return false
 const offset=Number(tail[1]);if(!Number.isSafeInteger(offset)||offset<8||offset>=bytes.length-20)return false
 const xref=text.slice(offset,offset+256)
 if(!/^xref[\t\r\n ]/.test(xref)&&!/^\d+\s+\d+\s+obj\b[\s\S]{0,220}\/Type\s*\/XRef\b/.test(xref))return false
 // Known active directives, including PDF name #xx escapes. This is not an
 // active-content sanitizer; attachment-only delivery is the security boundary.
 const names=text.replace(/#([a-fA-F0-9]{2})/g,(_,hex:string)=>String.fromCharCode(parseInt(hex,16)))
 if(/\/(?:JavaScript|JS|OpenAction|AA|Launch|RichMedia|EmbeddedFile|XFA|SubmitForm|Encrypt)\b/.test(names))return false
 return true
}
export async function normalizarComprobanteEnvio(input:ArchivoEnvio):Promise<ComprobanteNormalizado|null>{
 if(!input.bytes.length||input.bytes.length>MAX_COMPROBANTE_ENVIO||!['image/jpeg','image/png','image/webp','application/pdf'].includes(input.mime))return null
 try{
  const mime=input.mime==='application/pdf'?'application/pdf':'image/webp'
  const bytes=mime==='application/pdf'?Buffer.from(input.bytes):await normalizarPruebaUsd(input.bytes,input.mime)
  if(!bytes.length||bytes.length>MAX_COMPROBANTE_ENVIO||mime==='application/pdf'&&!pdfLegible(bytes))return null
  return {bytes,mime,digest:createHash('sha256').update(bytes).digest('hex')}
 }catch{return null}
}
export const digestEnvio=(d:unknown):d is string=>typeof d==='string'&&/^[a-f0-9]{64}$/.test(d)
export const keyEnvioV3=(payment:string,revision:number,digest:string,mime:'image/webp'|'application/pdf')=>'v3/'+payment+'/'+revision+'/'+digest+(mime==='application/pdf'?'.pdf':'.webp')
