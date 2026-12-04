import {rutaPremiosReto} from '@/lib/reto-prizes-http'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(request:Request){return rutaPremiosReto(request)}
export async function POST(request:Request){return rutaPremiosReto(request)}
