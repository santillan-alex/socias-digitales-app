export const EXTERNAL_EMBED_LOADER='https://js.whop.com/static/checkout/loader.js'
/** Static sandbox document: never give third-party code access to the Socias parent origin. */
export function externalPilotFrame(code:unknown,plan:unknown):string|null{
 if(typeof code!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(code)||typeof plan!=='string'||!/^plan_[A-Za-z0-9]{1,80}$/.test(plan))return null
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src https://js.whop.com/static/checkout/loader.js; frame-src https://whop.com https://*.whop.com; connect-src https://whop.com https://*.whop.com; img-src data: https://whop.com https://*.whop.com; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Checkout de Whop</title></head><body><div class="whop-checkout-embed" data-whop-checkout-plan-id="'+plan+'" data-whop-affiliate="'+code+'" data-whop-color-scheme="light"></div><script async defer src="'+EXTERNAL_EMBED_LOADER+'"></script></body></html>'
}
