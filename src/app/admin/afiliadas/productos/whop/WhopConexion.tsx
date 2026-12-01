'use client'
import { useRef,useState } from 'react'
import { esResultadoWhopConexion,WHOP_EXPECTED_BUSINESS,WHOP_CATALOG_NAME,type ResultadoWhopConexion } from '@/lib/whop-connection'
import { esResultadoWhopProducto,WHOP_PILOT_PUBLIC_URL,type ResultadoWhopProducto } from '@/lib/whop-catalog-probe'
import { esResultadoAfiliacion,type ResultadoAfiliacion } from '@/lib/whop-affiliate-pilot'
const mensajes={
 verificado:'La clave identifica la cuenta MujerBlack y está activa. Esta verificación no confirma permisos de productos, afiliación, ventas ni pagos.',
 cuenta_distinta:'La clave identifica otra cuenta, no la de MujerBlack esperada para este catálogo. No se usa para productos.',
 cuenta_no_activa:'La clave identifica la cuenta esperada, pero Whop no la informó como activa.',
 sin_configurar:'La clave de servidor no está disponible en este despliegue.',
 entorno_no_verificado:'No se pudo comprobar el entorno de producción. No hicimos una consulta a Whop.',
 no_autorizado:'Whop no autorizó la credencial. Revisá la clave o su entorno.',
 sin_permiso:'Whop no permitió consultar la cuenta. Revisá el alcance de la credencial.',
 limite:'Whop limitó las consultas temporalmente. Volvé a intentar más tarde.',
 error:'No pudimos comprobar la identidad de la cuenta. No se guardó ninguna conexión.',
} as const
const productoMensajes={verificado:'Producto público y variante de pago único informados por Whop.',sin_variante_publica:'Encontramos la mochila, pero no pudimos comprobar una variante pública de pago único con precio.',sin_resultado:'No encontramos el producto exacto publicado en esta cuenta.',resultado_ambiguo:'La búsqueda no fue concluyente; no se seleccionó ningún producto.',cuenta_no_verificada:'No pudimos confirmar la cuenta activa de MujerBlack; no se consultó o aceptó otro catálogo.',no_autorizado:'Whop no autorizó la consulta.',sin_permiso:'Whop no permitió la consulta. Revisá los permisos de lectura.',limite:'Whop limitó las consultas temporalmente.',error:'No pudimos verificar el producto. No se guardó ningún dato.'} as const
export default function WhopConexion(){
 const [resultado,setResultado]=useState<ResultadoWhopConexion|null>(null),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),lock=useRef(false)
 const [producto,setProducto]=useState<ResultadoWhopProducto|null>(null)
 const [afiliacion,setAfiliacion]=useState<ResultadoAfiliacion|null>(null)
 async function verificarAfiliacion(){
  if(lock.current)return;lock.current=true;setOcupado(true);setError('');setAfiliacion(null)
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/affiliate',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(25_000)});const body:unknown=await response.json();if(!response.ok||!esResultadoAfiliacion(body))throw Error();setAfiliacion(body)}catch{setError('No pudimos comprobar el programa de afiliación.')}finally{lock.current=false;setOcupado(false)}
 }
 async function verificarProducto(){
  if(lock.current)return;lock.current=true;setOcupado(true);setError('');setProducto(null)
  try{const response=await fetch('/api/admin/afiliadas/productos/whop/pilot',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(25_000)});const body:unknown=await response.json();if(!response.ok||!esResultadoWhopProducto(body))throw Error();setProducto(body)}catch{setError('No pudimos comprobar la mochila desde este panel.')}finally{lock.current=false;setOcupado(false)}
 }
 async function verificar(){
  if(lock.current)return
  lock.current=true;setOcupado(true);setError('');setResultado(null);setProducto(null);setAfiliacion(null)
  try{
   const response=await fetch('/api/admin/afiliadas/productos/whop/status',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(15_000)})
   const body:unknown=await response.json()
   if(!response.ok||!esResultadoWhopConexion(body))throw Error('No pudimos comprobar la conexión desde este panel. Volvé a intentar.')
   setResultado(body)
  }catch{setError('No pudimos comprobar la conexión desde este panel. Volvé a intentar.')}
  finally{lock.current=false;setOcupado(false)}
 }
 return <section aria-label="Conexión de Whop" className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
  <p className="text-sm leading-6 text-[#655B56]">Verificá la identidad de la cuenta con la clave de servidor. Es una única consulta de lectura. No crea productos, cobros, afiliaciones ni sincronizaciones.</p>
  <p className="mt-3 text-xs text-[#655B56]">Origen del catálogo físico: {WHOP_CATALOG_NAME} · <span className="break-all font-medium">{WHOP_EXPECTED_BUSINESS}</span></p>
  <button type="button" onClick={verificar} disabled={ocupado} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white disabled:opacity-60">{ocupado?'Comprobando…':'Verificar conexión con Whop'}</button>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-4 text-sm">{error}</p>}
  {resultado&&<div role={resultado.estado==='verificado'?'status':'alert'} className="mt-5 rounded-xl border border-[#E7DDD5] bg-[#F4EFEA] p-4 text-sm">
   <p className="font-medium">{mensajes[resultado.estado]}</p>
   {resultado.cuenta&&<dl className="mt-3 space-y-1 text-[#655B56]"><div><dt className="inline">Cuenta informada: </dt><dd className="inline break-all font-medium">{resultado.cuenta.id}</dd></div>{resultado.cuenta.titulo&&<div><dt className="inline">Nombre: </dt><dd className="inline break-words">{resultado.cuenta.titulo}</dd></div>}<div><dt className="inline">Estado de la cuenta: </dt><dd className="inline">{resultado.cuenta.estado}</dd></div></dl>}
   <p className="mt-3 text-xs text-[#655B56]">Consulta: {new Date(resultado.consultadoEn).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'})} ART</p>
  </div>}
  {resultado?.estado==='verificado'&&<div className="mt-6 border-t border-[#E7DDD5] pt-5">
   <h2 className="text-base font-medium">Prueba piloto · Mochila Minnie Disney</h2>
   <p className="mt-2 text-sm leading-6 text-[#655B56]">Consulta de lectura limitada al producto público de MujerBlack. No publica productos, crea enlaces de afiliadas ni registra ventas o comisiones.</p>
   <a href={WHOP_PILOT_PUBLIC_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex text-sm text-[#294A38] underline">Ver publicación de Whop</a>
   <div><button type="button" onClick={verificarProducto} disabled={ocupado} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Consultar mochila</button></div>
   <div className="mt-5 border-t border-[#E7DDD5] pt-4"><h3 className="text-sm font-medium">Programa de afiliación de la mochila</h3><p className="mt-2 text-sm text-[#655B56]">Consulta de configuración, sin cambiar porcentajes ni activar ventas.</p><button type="button" onClick={verificarAfiliacion} disabled={ocupado} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-5 py-2 text-sm font-medium text-[#294A38] disabled:opacity-60">Comprobar afiliación</button>{afiliacion&&<div role={afiliacion.estado==='verificado'?'status':'alert'} className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#F4EFEA] p-4 text-sm">{afiliacion.configuracion?<dl className="space-y-2">{(['global','miembros'] as const).map(k=>{const p=afiliacion.configuracion![k];return <div key={k}><dt className="font-medium">{k==='global'?'Afiliadas globales':'Afiliadas miembro'}</dt><dd>{p.estado==='enabled'?'Habilitado':p.estado==='disabled'?'Deshabilitado':'Sin informar'} · Comisión informada: {p.porcentaje===null?'Sin informar':p.porcentaje+'%'}</dd></div>})}</dl>:<p>No se pudo confirmar la configuración: {({cuenta_no_verificada:'Cuenta no verificada',producto_no_verificado:'Producto o configuración no verificados',no_autorizado:'Credencial no autorizada',sin_permiso:'Permisos insuficientes',limite:'Límite temporal',error:'Error de lectura'} as Record<string,string>)[afiliacion.estado]||'Sin comprobar'}.</p>}<p className="mt-3 text-xs text-[#655B56]">No confirma que una socia esté afiliada, su link, su comisión acreditada ni disponibilidad de retiro.</p></div>}</div>
   {producto&&<div role={producto.estado==='verificado'?'status':'alert'} className="mt-4 rounded-xl border border-[#E7DDD5] bg-[#F4EFEA] p-4 text-sm">
    <p className="font-medium">{productoMensajes[producto.estado]}</p>
    {producto.producto&&<dl className="mt-2 space-y-1 break-words text-[#655B56]"><div><dt className="inline">Producto: </dt><dd className="inline">{producto.producto.id}</dd></div>{producto.producto.varianteId&&<div><dt className="inline">Variante: </dt><dd className="inline">{producto.producto.varianteId}</dd></div>}{producto.producto.precio&&<div><dt className="inline">Precio inicial: </dt><dd className="inline">{producto.producto.precio.moneda} {producto.producto.precio.importe}</dd></div>}</dl>}
   </div>}
  </div>}
 </section>
}
