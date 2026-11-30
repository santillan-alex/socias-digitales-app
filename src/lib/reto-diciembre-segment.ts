// This classification is presentation-only; class access is also enforced server-side/DB.
export type PerfilSegmentoReto = { rol?: string | null; tipo_usuario?: string | null; estado?: string | null; desafio_socias_habilitada?: boolean | null; socias_farmaci_habilitada?: boolean | null }
export function esPerfilBaseReto(perfil: PerfilSegmentoReto | null | undefined) {
  return perfil?.rol === 'alumna' && perfil.tipo_usuario === 'gratuito' && !perfil.desafio_socias_habilitada && !perfil.socias_farmaci_habilitada
}
export function esMembresiaReto(estado: unknown) {
  return estado === 'pendiente' || estado === 'aprobada' || estado === 'revocada'
}
