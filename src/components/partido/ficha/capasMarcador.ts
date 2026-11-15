import type { Movimiento } from "@/lib/analitica/movimientos";

export type ModoMarcador = "resumen" | "exclusiones" | "tm" | "perdidas";
export type GolTrasAccion = { segundo: number; jugadorId: string | null; segundoAccion: number | null; tipo: "perdida" | "fallo" };

/** Claves estables de cada marca (para señalarla desde la lista). */
export const claveMovimiento = (m: Movimiento) => `${m.tipo}-${m.equipo}-${m.segundo}`;
export const claveGol = (g: GolTrasAccion, i: number) => `g-${i}-${g.segundo}`;
