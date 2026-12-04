import {rutaSoporteAdjunto} from '@/lib/reto-support-http'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request,ctx:{params:Promise<{id:string;seq:string}>}){return rutaSoporteAdjunto(request,false,await ctx.params)}
