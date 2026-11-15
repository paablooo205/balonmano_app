/** Tiempo jugado exacto de cada jugador (mm:ss), con el mismo criterio que el
 * tiempo acumulado de la pantalla en vivo: entradas/salidas de pista menos los
 * 2' que cumple excluido (suyos o del banquillo). Reutiliza `intervalosEnPista`. */
import { hayRegistroDePista, normalizarEventos } from "@/lib/partidoStats";
import type { EventosRow, PartidosRow } from "@/types/database";
import { intervalosEnPista } from "./pista";
import { disponible, noDisponible, type Metrica } from "./tipos";

export type TiempoJugado = { totalSeg: number; partes: [number, number] };

export const SIN_CAMBIOS = "Sin registro de cambios";

export function tiemposJugados(partido: PartidosRow, eventosPartido: EventosRow[]): Metrica<Map<string, TiempoJugado>> {
  const jsonb = partido.estadisticas.eventos ?? [];
  if (!hayRegistroDePista(jsonb)) return noDisponible(SIN_CAMBIOS);
  const duracion = partido.duracion_parte_min * 2 * 60;
  const corte = partido.duracion_parte_min * 60;
  const out = new Map<string, TiempoJugado>();
  for (const [id, ints] of intervalosEnPista(jsonb, normalizarEventos(eventosPartido), duracion)) {
    const en = (a: number, b: number) => ints.reduce((s, i) => s + Math.max(0, Math.min(b, i.fin) - Math.max(a, i.inicio)), 0);
    const partes: [number, number] = [en(0, corte), en(corte, duracion)];
    out.set(id, { totalSeg: partes[0] + partes[1], partes });
  }
  return disponible(out);
}

/** 2852 → "47:32". */
export function mmss(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
