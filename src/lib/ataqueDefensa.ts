import type { EquipoOrigenEvento, EstadisticasPartido, EstadoAtaqueDefensa, FaseAtaqueDefensa, TipoEvento } from "@/types/database";

/**
 * Cambios ataque-defensa en el registro en vivo (spec 2026-11-07): lógica
 * pura, sin React. Una alineación guardada por fase; el botón "⇄" compara la
 * pista con la alineación de la fase destino y propone/registra solo los
 * cambios necesarios. Nunca cambia nada por su cuenta.
 */

/** Máximo de jugadores en pista (y por alineación). */
export const MAX_EN_PISTA = 7;

export type ParCambio = { sale: string; entra: string };

export function faseContraria(f: FaseAtaqueDefensa): FaseAtaqueDefensa {
  return f === "ataque" ? "defensa" : "ataque";
}

export function estadoInicialAtaqueDefensa(): EstadoAtaqueDefensa {
  return {
    activo: true,
    fase: "ataque",
    alineaciones: { ataque: null, defensa: null },
    propuestas: { ataque: false, defensa: false },
  };
}

/**
 * Cambios para pasar de la `pista` actual a la alineación `destino`.
 * - Un excluido (exclusión en curso, o quien ocupa su hueco) ni entra ni sale.
 * - Nunca entran más de los que salen: se emparejan salidas y entradas (primero
 *   portero con portero) y lo que se queda sin pareja no se toca.
 * - Quien está en ambas (p. ej. el mismo portero) no se mueve.
 * Orden: salidas en el orden de `pista`, entradas en el de `destino`.
 */
export function movimientosCambioFase(
  pista: string[],
  destino: string[] | null,
  excluidos: Set<string>,
  esPortero: (id: string) => boolean,
): ParCambio[] {
  if (!destino) return [];
  const enPista = new Set(pista);
  const enDestino = new Set(destino);
  const salen = pista.filter((id) => !enDestino.has(id) && !excluidos.has(id));
  const entran = destino.filter((id) => !enPista.has(id) && !excluidos.has(id));
  const pares: ParCambio[] = [];
  const usadosS = new Set<string>();
  const usadosE = new Set<string>();
  // 1º portero ↔ portero, para que un cambio de portero no se cruce con uno de campo.
  for (const s of salen.filter(esPortero)) {
    const e = entran.find((id) => esPortero(id) && !usadosE.has(id));
    if (!e) continue;
    pares.push({ sale: s, entra: e });
    usadosS.add(s);
    usadosE.add(e);
  }
  const restoS = salen.filter((id) => !usadosS.has(id));
  const restoE = entran.filter((id) => !usadosE.has(id));
  for (let i = 0; i < Math.min(restoS.length, restoE.length); i++) pares.push({ sale: restoS[i], entra: restoE[i] });
  return pares;
}

export function pistaTrasMovimientos(pista: string[], pares: ParCambio[]): string[] {
  const salen = new Set(pares.map((p) => p.sale));
  return [...pista.filter((id) => !salen.has(id)), ...pares.map((p) => p.entra)];
}

/** Alineación que queda confirmada al aplicar una propuesta con algunos
 * cambios quitados: cada rechazado deja al que no salió en el sitio del que
 * no entró. El resto (incluidos excluidos que no se movieron) se mantiene. */
export function alineacionConfirmada(propuesta: string[], rechazados: ParCambio[]): string[] {
  const porEntra = new Map(rechazados.map((p) => [p.entra, p.sale]));
  return propuesta.map((id) => porEntra.get(id) ?? id);
}

/** Fase que toca tras una acción que cambia la posesión: nuestro tiro o
 * pérdida → defender; tiro del rival o robo nuestro (pérdida del rival) →
 * atacar. El resto no dice nada. */
export function faseSugerida(accion: { tipo: TipoEvento; equipo_origen: EquipoOrigenEvento }): FaseAtaqueDefensa | null {
  if (accion.tipo !== "tiro" && accion.tipo !== "perdida") return null;
  return accion.equipo_origen === "propio" ? "defensa" : "ataque";
}

/**
 * Propuesta para un partido sin datos de ataque-defensa: lo del último partido
 * previo (más reciente primero) que tenga el estado guardado. Si ese partido lo
 * tenía apagado, no se propone nada. Alineaciones filtradas a los convocados de
 * hoy; las que se quedan vacías pasan a null. Sin ninguna, null.
 */
export function propuestaDesdePrevios(
  previos: { estadisticas: EstadisticasPartido | null }[],
  convocados: Set<string>,
): EstadoAtaqueDefensa | null {
  const ultimo = previos.find((p) => p.estadisticas?.ataqueDefensa)?.estadisticas?.ataqueDefensa;
  if (!ultimo?.activo) return null;
  const filtrar = (l: string[] | null) => {
    const r = (l ?? []).filter((id) => convocados.has(id)).slice(0, MAX_EN_PISTA);
    return r.length > 0 ? r : null;
  };
  const ataque = filtrar(ultimo.alineaciones?.ataque ?? null);
  const defensa = filtrar(ultimo.alineaciones?.defensa ?? null);
  if (!ataque && !defensa) return null;
  return {
    activo: true,
    fase: "ataque",
    alineaciones: { ataque, defensa },
    propuestas: { ataque: !!ataque, defensa: !!defensa },
  };
}

/** Tras un "Cambiar" manual en una fase: la alineación de esa fase pasa a ser
 * quién queda en pista (ya no es propuesta). */
export function aprenderTrasCambio(estado: EstadoAtaqueDefensa, pistaDespues: string[]): EstadoAtaqueDefensa {
  return conAlineacion(estado, estado.fase, pistaDespues);
}

/** Fija la alineación de una fase (confirmada). Vacía → null. */
export function conAlineacion(estado: EstadoAtaqueDefensa, fase: FaseAtaqueDefensa, ids: string[] | null): EstadoAtaqueDefensa {
  const lista = ids && ids.length > 0 ? ids.slice(0, MAX_EN_PISTA) : null;
  return {
    ...estado,
    alineaciones: { ...estado.alineaciones, [fase]: lista },
    propuestas: { ...estado.propuestas, [fase]: false },
  };
}

/** Editor manual: mete o saca a un jugador de una alineación (máximo 7; el
 * 8º no entra). Vacía → null. */
export function alternarEnAlineacion(alineacion: string[] | null, id: string): string[] | null {
  const actual = alineacion ?? [];
  if (actual.includes(id)) {
    const r = actual.filter((x) => x !== id);
    return r.length > 0 ? r : null;
  }
  if (actual.length >= MAX_EN_PISTA) return alineacion;
  return [...actual, id];
}
