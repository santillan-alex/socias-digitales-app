const items=[
 {href:'#saludos-diarios',title:'Saludo del día',description:'Programá el mensaje de Mi negocio.'},
 {href:'#inscripciones',title:'Inscripciones',description:'Empezá por las cuentas y sus pasos de ingreso.'},
 {href:'/admin/whop-single-code',title:'Solicitudes de afiliación',description:'Revisá las solicitudes de afiliación.'},
 {href:'#clases',title:'Clases del Reto',description:'Bienvenida, carga de videos y publicación.'},
 {href:'/admin/reto-diciembre/encuesta',title:'Encuesta',description:'Respuestas de esta edición.'},
 {href:'/admin/reto-diciembre/ventas',title:'Ventas verificadas',description:'Comprobantes, operaciones y comisiones.'},
 {href:'/admin/reto-catalogo',title:'Catálogo',description:'Productos publicados para vender.'},
] as const
export default function RetoWorkflowNav({encuesta}:{encuesta:boolean}){
 return <nav aria-label="Gestión del Reto" className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
 {items.filter(x=>encuesta||x.title!=='Encuesta').map(x=><a href={x.href} key={x.href} className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-4 py-3 text-sm text-[#294A38] hover:border-[#EC9BB6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]"><span className="min-w-0"><span className="block font-semibold">{x.title}</span><span className="mt-1 block text-xs leading-5 text-[#746A64]">{x.description}</span></span><span aria-hidden="true" className="shrink-0 text-lg">↗</span></a>)}
 </nav>
}
