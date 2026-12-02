import type { CatalogoPersonalMuestra } from './catalogo-personal'
import { esMirrorPublico, type MirrorPublic } from './whop-public-catalog'

// Only public, already projected products and a final owner authorization check.
export async function leerMuestraConEspejo(alias: string, leerMuestra: (alias: string) => Promise<CatalogoPersonalMuestra | null>, leerEspejo: () => Promise<MirrorPublic>): Promise<{ catalogo: CatalogoPersonalMuestra; espejo: MirrorPublic } | null> {
  const primera = await leerMuestra(alias)
  if (!primera || primera.alias !== alias) return null
  const espejo = await leerEspejo()
  const actual = await leerMuestra(alias)
  if (!actual || actual.alias !== alias) return null
  return { catalogo: actual, espejo: esMirrorPublico(espejo) ? espejo : { estado: 'error', productos: [], consultadoEn: null } }
}
