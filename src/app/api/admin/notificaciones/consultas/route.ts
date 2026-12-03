import {rutaSoporteReto} from '@/lib/reto-support-http'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request){return rutaSoporteReto(request,true)}
export async function POST(request:Request){return rutaSoporteReto(request,true)}
