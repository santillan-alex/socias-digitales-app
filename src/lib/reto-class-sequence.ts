/** A completed class remains available if Flor later inserts a new class.
 * The first uncompleted published lesson is next within its own sequential
 * module. Free tools never wait for another lesson. No points are awarded. */
export type ClaseSecuenciaReto={id:string;orden:number;activo:boolean;moduloId?:string|null;moduloAcceso?:'secuencial'|'libre'}
export function clasesDesbloqueadasReto(clases:readonly ClaseSecuenciaReto[],completadas:ReadonlySet<string>,afiliada:boolean,secuencia:boolean,progresoDisponible=true):Set<string>{
 const abiertas=new Set<string>()
 if(!afiliada)return abiertas
 const ordenadas=clases.filter(c=>c.activo).slice().sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))
 const pendientes=new Set<string>()
 for(const c of ordenadas){
  if(!secuencia||c.moduloAcceso==='libre'){abiertas.add(c.id);continue}
  if(!progresoDisponible)continue
  const grupo=c.moduloId??''
  if(completadas.has(c.id)||!pendientes.has(grupo))abiertas.add(c.id)
  if(!completadas.has(c.id))pendientes.add(grupo)
 }
 return abiertas
}
export const secuenciaRetoHabilitada=(env:Record<string,string|undefined>=process.env)=>env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED==='true'
