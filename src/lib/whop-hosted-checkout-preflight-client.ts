export type ResultadoPreflight={estado:string;fase?:string;precioARS?:number;stock?:number;httpStatus?:number}
const estados=new Set(['preflight_ok','catalogo_desactualizado','producto_no_elegible','identity','http','invalid_response','provider_timeout','provider_transport','denegado','deshabilitado','invalido','server_error'])
const fases=new Set(['identity','product','mirror','complete','route'])
export async function solicitarPreflightHosted(transport:typeof fetch=fetch):Promise<ResultadoPreflight>{
 const signal=AbortSignal.timeout(40000)
 let res:Response
 try{res=await transport('/api/admin/whop/hosted-checkout-preflight',{method:'POST',cache:'no-store',signal})}
 catch(e){return {estado:signal.aborted||e instanceof Error&&['TimeoutError','AbortError'].includes(e.name)?'client_timeout':'client_transport'}}
 const httpStatus=res.status
 if(res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return {estado:'client_non_json',httpStatus}
 let data:unknown
 try{data=await res.json()}catch{return {estado:signal.aborted?'client_timeout':'client_parse',httpStatus}}
 if(!data||typeof data!=='object'||Array.isArray(data))return {estado:'client_parse',httpStatus}
 const d=data as Record<string,unknown>
 if(typeof d.estado!=='string'||!estados.has(d.estado))return {estado:'client_parse',httpStatus}
 if(!res.ok&&d.estado!=='denegado'&&d.estado!=='deshabilitado'&&d.estado!=='invalido'&&d.estado!=='server_error')return {estado:'client_http',httpStatus}
 return {estado:d.estado,...(typeof d.fase==='string'&&fases.has(d.fase)?{fase:d.fase}:{}),...(typeof d.precioARS==='number'&&Number.isFinite(d.precioARS)?{precioARS:d.precioARS}:{}),...(typeof d.stock==='number'&&Number.isSafeInteger(d.stock)&&d.stock>=0?{stock:d.stock}:{}),...(typeof d.httpStatus==='number'&&d.httpStatus>=400&&d.httpStatus<=599?{httpStatus:d.httpStatus}:!res.ok?{httpStatus}:{})}
}
