// The legacy avatars bucket is public. Accept only an own raster URL from the
// configured Supabase origin; never proxy or render an arbitrary external URL.
export const RETO_PERFIL_FOTO_URL='/perfil?desde=reto-negocio#foto-perfil'
export const RETO_NEGOCIO_URL='/reto-diciembre?paso=negocio'
export const AVATAR_MAX_BYTES=5*1024*1024
const IdAvatar=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const AVATAR_TIPOS:Readonly<Record<string,string>>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}

export function extensionAvatar(tipo:unknown,bytes:unknown):string|null{
 if(typeof tipo!=='string'||typeof bytes!=='number'||!Number.isSafeInteger(bytes)||bytes<=0||bytes>AVATAR_MAX_BYTES)return null
 return Object.prototype.hasOwnProperty.call(AVATAR_TIPOS,tipo)?AVATAR_TIPOS[tipo]:null
}
export function avatarPropioReto(url:unknown,usuario:unknown,supabaseUrl:unknown):string|null{
 if(typeof url!=='string'||url.length>1024||url!==url.trim()||/[\u0000-\u0020\u007f]/.test(url)||typeof usuario!=='string'||usuario.length!==36||!IdAvatar.test(usuario)||typeof supabaseUrl!=='string')return null
 let base:URL
 try{base=new URL(supabaseUrl)}catch{return null}
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)return null
 const prefijo=base.origin+'/storage/v1/object/public/avatars/'+usuario+'/'
 if(!url.startsWith(prefijo))return null
 const archivo=url.slice(prefijo.length)
 if(!/^(?:avatar-[0-9]{1,16}|reto-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|jpeg|png|webp)$/i.test(archivo))return null
 return url
}
