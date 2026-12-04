// Only provider-origin HTTPS gallery images; no arbitrary stored/user URLs or credentials.
const WHOP_IMAGE_HOSTS=new Set(['img-v2-prod.whop.com','img.whop.com','cdn.whop.com','assets.whop.com','assets-2-prod.whop.com','images.whop.com'])
const pathSafe=/^\/[A-Za-z0-9_./%~-]{1,1200}$/
export const fotoHostValido=(host:unknown):host is string=>typeof host==='string'&&host.length<=100&&/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(host)&&(host==='whop.com'||host.endsWith('.whop.com')||host.endsWith('.s3.amazonaws.com'))
export function whopFotoPublica(raw:unknown,secret?:string,productId?:string):string|null{
 if(typeof raw!=='string'||raw.length>1600||secret&&raw.includes(secret)||/[\s\u0000-\u001f\u007f]/.test(raw))return null
 try{const u=new URL(raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!pathSafe.test(u.pathname)||u.pathname.includes('..'))return null
  if(u.hostname==='whop.com'){
   if(!/^\/core\/images\/whop\/i\/mujerblack\/prod_[A-Za-z0-9]+\/?$/.test(u.pathname)||productId&&u.pathname.replace(/\/$/,'').split('/').at(-1)!==productId)return null
   if(u.search&&(!/^\?v=[A-Za-z0-9_-]{1,50}$/.test(u.search)))return null
  }else if(!WHOP_IMAGE_HOSTS.has(u.hostname)||u.search)return null
  return u.href
 }catch{return null}
}
export function hostFotoWhop(raw:unknown,secret?:string):string|null{
 if(typeof raw!=='string'||raw.length>3000||secret&&raw.includes(secret))return null
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&fotoHostValido(u.hostname)?u.hostname:null}catch{return null}
}
