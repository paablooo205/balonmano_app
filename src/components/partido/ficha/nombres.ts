import { nombreCorto } from "@/lib/analitica/textos";
import type { JugadoresRow } from "@/types/database";

export type Nombres = {
  /** Primer nombre ("Jon"); "" si no está en la plantilla. */
  nombre: (id: string | null) => string;
  dorsal: (id: string | null) => number | null;
  jugador: (id: string | null) => JugadoresRow | undefined;
};

export function nombresDe(jugadores: JugadoresRow[]): Nombres {
  const porId = new Map(jugadores.map((j) => [j.id, j]));
  return {
    nombre: (id) => (id ? nombreCorto(porId.get(id)?.nombre) : ""),
    dorsal: (id) => (id ? (porId.get(id)?.dorsal ?? null) : null),
    jugador: (id) => (id ? porId.get(id) : undefined),
  };
}
