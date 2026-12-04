// Provider hard-closed pending reviewed sandbox OIDC contract and QA isolation.
// Do not read credentials, DB, browser session or perform network requests.
export const dynamic='force-dynamic'
export async function POST(){
 return Response.json({estado:'no_disponible'},{status:404,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
}
