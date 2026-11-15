/** Qué ficha se pinta. Sin dependencias pesadas: lo usa FichaTecnica antes de
 * cargar (en un trozo aparte) el análisis. */

export const SIN_ACCIONES = "Sin acciones registradas en este partido: la ficha de análisis necesita el registro en vivo";
export const ERROR_ACCIONES = "No se han podido cargar las acciones de este partido";

/** Si los eventos del partido ya llegaron: mientras no, una lista vacía no
 * significa "sin acciones". */
export type EstadoEventos = "cargando" | "cargados" | "error";

/** "nueva": análisis para el cuerpo técnico con sesión. "antigua": la ficha
 * compartida (solo lectura) mantiene la de siempre. "sin-acciones": con
 * sesión, eventos cargados y ninguno; se avisa y se pinta la de siempre.
 * "cargando" / "error": aún no se sabe (o no se pudo saber) qué hay. */
export type ModoFicha = "nueva" | "antigua" | "sin-acciones" | "cargando" | "error";

export function modoFicha(soloLectura: boolean, numEventos: number, estado: EstadoEventos = "cargados"): ModoFicha {
  if (soloLectura) return "antigua";
  if (numEventos > 0) return "nueva";
  if (estado === "cargando") return "cargando";
  if (estado === "error") return "error";
  return "sin-acciones";
}
