import type { Contexto } from "./rachas";
import type { Equipo } from "./tipos";

/** Qué explica un momento clave de la serie de probabilidad. */
export type Causa =
  | { tipo: "parcial"; equipo: Equipo; goles: number; contexto: Contexto | null }
  | { tipo: "exclusion" | "tiempo_muerto"; equipo: Equipo }
  | { tipo: "goles" };

/** Mayor salto entre dos puntos consecutivos de la serie. `minuto`: minuto
 * de partido (1-based) en que termina el tramo; `segundo`: segundo exacto del
 * punto final (para situarlo en el gráfico). */
export type MomentoClave = { minuto: number; segundo: number; delta: number; causa: Causa };
