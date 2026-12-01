import 'server-only'
import type { ProductoVersionadoPublico, VerificacionCatalogoPersonal } from './catalogo-personal'
// Identity OAuth alone does not prove commercial affiliate eligibility or a
// product-specific attributed checkout. No provider calls until verified contract.
export function proveedorCatalogoPersonalDisponible():boolean{return false}
export async function resolverCatalogoPersonalVerificado(ownerId:string,productos:readonly ProductoVersionadoPublico[]):Promise<VerificacionCatalogoPersonal|null>{void ownerId;void productos;return null}
