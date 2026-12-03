export const RETO_PREMIOS={300:'Kit de cocina',1000:'Zapatillas GirlBlack',1500:'$50.000 ARS'} as const
export type MetaReto=keyof typeof RETO_PREMIOS
export const esMetaReto=(x:unknown):x is MetaReto=>typeof x==='number'&&Object.hasOwn(RETO_PREMIOS,x)
export type PremioReto={
 meta:MetaReto
 logrado:string
 puntos:number|null
 enRevision:boolean
 leido:boolean
 entregado:string|null
}
export type PremioRetoAdmin=PremioReto&{ownerId:string;nombre:string}
