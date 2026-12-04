import type {VistaRankingNegocioReto} from '@/lib/reto-business-server'
import {rankingRetoVisible} from '@/lib/reto-ranking-live'
import RetoRankingLive from './RetoRankingLive'
import s from './RetoVentas.module.css'
export default function RetoRanking({lectura,vistaPrevia=false}:{lectura:VistaRankingNegocioReto;vistaPrevia?:boolean}){
 if(vistaPrevia)return <section className={s.panel} aria-label="Ranking del Reto"><h3>Tu lugar en el ranking</h3><p className={s.help}>Cuenta de prueba · fuera del ranking.</p></section>
 return <RetoRankingLive lectura={rankingRetoVisible(lectura)}/>
}
