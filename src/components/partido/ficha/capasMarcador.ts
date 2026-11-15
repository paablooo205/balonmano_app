import type { Movimiento } from "@/lib/analitica/movimientos";

export type ModoMarcador = "resumen" | "exclusiones" | "tm";

/** Clave estable de cada marca (para señalarla desde la lista). */
export const claveMovimiento = (m: Movimiento) => `${m.tipo}-${m.equipo}-${m.segundo}`;
