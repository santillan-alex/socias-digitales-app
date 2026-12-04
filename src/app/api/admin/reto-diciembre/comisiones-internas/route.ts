import {leerComisionesInternas,declararComisionInterna} from '@/lib/reto-comisiones-internas-server'
import {ventasRetoJson} from '@/lib/reto-business-sales-server'
export const runtime='nodejs'
export const maxDuration=60
export const dynamic='force-dynamic'
export async function GET(request:Request){return new URL(request.url).search?ventasRetoJson({error:'Consulta no válida.'},400):leerComisionesInternas('admin')}
export async function POST(request:Request){return declararComisionInterna(request)}
