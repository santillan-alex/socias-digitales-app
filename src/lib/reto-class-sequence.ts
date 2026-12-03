/** A completed class remains available if Flor later inserts a new class.
 * The first uncompleted published lesson is next. No points are awarded here. */
export type ClaseSecuenciaReto={id:string;orden:number;activo:boolean}
export function clasesDesbloqueadasReto(clases:readonly ClaseSecuenciaReto[],completadas:ReadonlySet<string>,afiliada:boolean,secuencia:boolean):Set<string>{
 const abiertas=new Set<string>()
 if(!afiliada)return abiertas
 const ordenadas=clases.filter(c=>c.activo).slice().sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))
 let encontroPendiente=false
 for(const c of ordenadas){if(!secuencia||completadas.has(c.id)||!encontroPendiente)abiertas.add(c.id);if(!completadas.has(c.id))encontroPendiente=true}
 return abiertas
}
export const secuenciaRetoHabilitada=(env:Record<string,string|undefined>=process.env)=>env.SOCIAS_RETO_LESSON_SEQUENCE_ENABLED==='true'
