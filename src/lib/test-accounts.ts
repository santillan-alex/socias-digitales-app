// Identidad explícita: no excluir alumnas reales por nombre o email.
// Solo los dos primeros IDs tienen un piloto comercial separado y preexistente.
export const CUENTAS_PRUEBA_COMERCIALES_IDS = [
  '06bb7999-997b-49c8-ba80-b8d05bca4a84',
  '7113b596-5e18-4a72-822e-21b85d8c611c',
] as const
export const CUENTAS_PRUEBA_IDS = [
  ...CUENTAS_PRUEBA_COMERCIALES_IDS,
  // Cuenta interna de inscripción. Excluida de métricas, sin piloto comercial.
  'e9dc8f9e-f5c4-47cd-9f15-50185a4bd743',
] as const
export const FILTRO_CUENTAS_PRUEBA = `(${CUENTAS_PRUEBA_IDS.join(',')})`
export function esCuentaPrueba(id: string | null | undefined) {
  return CUENTAS_PRUEBA_IDS.some(prueba => prueba === id)
}
export function esCuentaPruebaComercial(id: string | null | undefined) {
  return CUENTAS_PRUEBA_COMERCIALES_IDS.some(prueba => prueba === id)
}
