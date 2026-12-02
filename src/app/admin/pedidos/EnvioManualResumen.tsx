import type { RegistroEnvioVista } from '@/lib/mujerblack-persistence-coordinator'
const money=(centavos:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(centavos/100)
const labels:Record<RegistroEnvioVista['estado'],string>={sin_cotizar:'Sin cotizar',cotizado:'Cotización registrada',flete_registrado:'Flete registrado manualmente',preparacion:'En preparación',despachado:'Despacho registrado',entregado:'Entrega registrada'}
/** Presentation only. Not mounted until server adapter and SQL are independently verified. */
export default function EnvioManualResumen({registro}:{registro:RegistroEnvioVista|null}){
 return <section aria-label="Registro privado de envío" className="mt-4 border-t border-[#E7DDD5] pt-4">
  <h4 className="text-sm font-semibold text-[#294A38]">Envío manual</h4>
  {!registro?<p className="mt-2 text-sm text-[#746A64]">Todavía no hay registros de envío.</p>:<>
   <p className="mt-2 text-sm text-[#211C19]">{labels[registro.estado]}</p>
   <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
    <div><dt className="text-xs text-[#746A64]">Cotización registrada</dt><dd className="mt-1 tabular-nums">{registro.cotizacion?money(registro.cotizacion.importeCentavos):'Sin comprobar'}</dd></div>
    <div><dt className="text-xs text-[#746A64]">Flete registrado manualmente</dt><dd className="mt-1 tabular-nums">{registro.fleteCentavos===null?'Sin comprobar':money(registro.fleteCentavos)}</dd></div>
    <div><dt className="text-xs text-[#746A64]">Vigencia informada</dt><dd className="mt-1">{registro.cotizacion?.venceAt?new Date(registro.cotizacion.venceAt).toLocaleDateString('es-AR',{timeZone:'America/Argentina/Cordoba'}):'Revisar con Andreani'}</dd></div>
    <div><dt className="text-xs text-[#746A64]">Guía registrada</dt><dd className="mt-1 break-all">{registro.tracking??'Sin registrar'}</dd></div>
   </dl>
   <p className="mt-3 text-xs leading-5 text-[#746A64]">Registro interno. La cotización no acredita pagos. Verificá nuevamente el pedido antes de despachar.</p>
  </>}
 </section>
}
