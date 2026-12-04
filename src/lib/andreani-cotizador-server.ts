import 'server-only'
import type { EntradaCotizacion,OpcionEnvio,PaqueteEnvio } from './envios-catalogo'
// The official domestic tariff contract is not available in the public index.
// No guessed endpoint/params, no actual request, no supplier credentials read.
export type ContextoEnvioVerificado={
 ownerId:string;productoId:string;productoVersion:number;alias:string;
 sellerId:string;whopProductId:string;whopVariantId:string;affiliateIdentityId:string;
 origenPostal:string;paquete:PaqueteEnvio;valorDeclaradoCentavos:number;moneda:'ARS';
}
export type CotizacionAndreaniVerificada={origenPostal:string;destinoPostal:string;venceAt:string;opciones:OpcionEnvio[];evidenciaProveedor:string}
export function andreaniCotizadorDisponible():boolean{return false}
export async function resolverContextoEnvioVerificado(_entrada:EntradaCotizacion):Promise<ContextoEnvioVerificado|null>{void _entrada;return null}
export async function cotizarAndreaniVerificado(_contexto:ContextoEnvioVerificado,_destinoPostal:string):Promise<CotizacionAndreaniVerificada|null>{void _contexto;void _destinoPostal;return null}
// A future reviewed adapter must: pin official QA/production hosts and endpoint,
// contract/service codes, auth, localities, dimensions/value units, tax-inclusive
// ARS amount, options and expiry semantics; no call may create an order/label.
