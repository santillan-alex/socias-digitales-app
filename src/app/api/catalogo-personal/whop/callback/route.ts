// Do not read, log or redirect callback query parameters. No token exchange.
// Before enabling, validate infra access-log redaction and exact host/session.
export const dynamic='force-dynamic'
export async function GET(){
 return new Response(null,{status:404,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
}
