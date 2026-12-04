import 'server-only'

/** Private invite configuration, never a public env variable or guessed URL.
 * A real invite uses an opaque URL-safe token on chat.whatsapp.com. Strip
 * optional share-mode tracking query/hash parameters; never follow redirects or
 * accept a different site, path, userinfo or port. */
export function grupoWhatsAppRetoValido(raw:unknown):string|null{
 if(typeof raw!=='string'||raw.length>512||raw!==raw.trim()||!raw.startsWith('https://chat.whatsapp.com/')||/[\u0000-\u0020\u007f-\u009f]/.test(raw))return null
 const token=/^https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9_-]{16,64})\/?(?:\?[^#]*)?(?:#[^#]*)?$/.exec(raw)?.[1]
 return token?`https://chat.whatsapp.com/${token}`:null
}
export function leerGrupoWhatsAppReto(env:Record<string,string|undefined>=process.env):string|null{
 return grupoWhatsAppRetoValido(env.SOCIAS_RETO_WHATSAPP_GROUP_URL)
}
