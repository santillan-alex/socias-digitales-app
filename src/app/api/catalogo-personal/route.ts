import { guardarMiAliasPersonal,HEADERS_CATALOGO_PERSONAL } from '@/lib/catalogo-personal-server'
import { leerImagenAcotada,ImagenDemasiadoGrande } from '@/lib/class-cover-server'
const json=(body:object,status:number)=>Response.json(body,{status,headers:HEADERS_CATALOGO_PERSONAL})
export const runtime='nodejs'
export async function POST(request:Request){
 const url=new URL(request.url)
 if(request.headers.get('origin')!==url.origin||url.search)return json({error:'Solicitud no válida.'},403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json({error:'Solicitud no válida.'},415)
 let input:unknown
 try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,1024)))}catch(e){return json({error:'Revisá los datos.'},e instanceof ImagenDemasiadoGrande?413:400)}
 const r=await guardarMiAliasPersonal(input);return r.alias?json({alias:r.alias},r.status):json({error:r.mensaje??'No pudimos confirmar el guardado.'},r.status)
}
