import {registrarLiquidacionInterna} from '@/lib/reto-comisiones-internas-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
export async function POST(request:Request){return registrarLiquidacionInterna(request)}
