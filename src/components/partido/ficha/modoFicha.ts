/** Qué ficha se pinta. Sin dependencias pesadas: lo usa FichaTecnica antes de
 * cargar (en un trozo aparte) el análisis. */

export const SIN_ACCIONES = "Sin acciones registradas en este partido: la ficha de análisis necesita el registro en vivo";

/** "nueva": análisis para el cuerpo técnico con sesión. "antigua": la ficha
 * compartida (solo lectura) mantiene la de siempre. "sin-acciones": con
 * sesión pero sin nada registrado en vivo; se avisa y se pinta la de siempre. */
export type ModoFicha = "nueva" | "antigua" | "sin-acciones";

export function modoFicha(soloLectura: boolean, numEventos: number): ModoFicha {
  if (soloLectura) return "antigua";
  return numEventos === 0 ? "sin-acciones" : "nueva";
}
