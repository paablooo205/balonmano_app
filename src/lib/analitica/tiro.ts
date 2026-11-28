/** Ficha técnica: "¿Cómo tiramos?" — el informe llano de nuestros tiros
 * (cuántos, cómo acabaron, a qué zona fueron, por posición y por jugador),
 * opcionalmente solo de unos jugadores. Puro: sin redacción ni pintura. */
import { esPortero, origenPorPuesto } from "@/lib/partidoStats";
import type { EventosRow } from "@/types/database";
import { certeza, type Certeza } from "./claves";
import { comparacion, deCadaDiez, EQUIPO_TIRO, type SujetoTiro, type TonoComparacion } from "./textos";
import { disponible, noDisponible, type Metrica } from "./tipos";
import { tipoLanzamiento, type TipoLanzamiento } from "./xg";

/** Tiros de temporada (de los mismos jugadores) para tener "lo normal". */
export const MIN_TIROS_NORMAL_TIRO = 20;
export const SIN_TEMPORADA_TIRO = "Pocos tiros en otros partidos para comparar";

export type ConteoTiros = { tiros: number; goles: number; parados: number; fuera: number; poste: number; sinResultado: number };

export type CeldaTiros = { zona: number; aPuerta: number; goles: number };

/** Mapa de volumen: dónde fueron los tiros a puerta (gol o parado) de un tipo. */
export type MapaTiros = {
  conteo: ConteoTiros;
  celdas: CeldaTiros[];
  /** A puerta (gol o parado) sin zona apuntada: no se dibujan, se dicen. */
  aPuertaSinZona: number;
  /** Tiros a puerta de la zona con más (para el sombreado). */
  maxZona: number;
};

export type ViaTiro = TipoLanzamiento;
/** Orden de las posiciones de lanzamiento en la ficha. */
export const ORDEN_VIAS_TIRO: ViaTiro[] = ["exterior", "extremo", "pivote", "contragolpe", "7m", "desconocido"];

export type FilaViaTiro = { via: ViaTiro; conteo: ConteoTiros };
export type FilaJugadorTiro = { jugadorId: string | null; conteo: ConteoTiros; siete: { tiros: number; goles: number } };

export type ComparacionTiro = { valor: number; normal: number; tono: TonoComparacion; certeza: Certeza | null };

export type ReporteTiro = {
  total: ConteoTiros;
  juego: MapaTiros;
  siete: MapaTiros;
  vias: FilaViaTiro[];
  jugadores: FilaJugadorTiro[];
  /** Frente a lo normal (temporada sin este partido, mismos jugadores). */
  normal: Metrica<{ acierto: ComparacionTiro; fuera: ComparacionTiro; tirosTemporada: number }>;
};

export const conteoVacio = (): ConteoTiros => ({ tiros: 0, goles: 0, parados: 0, fuera: 0, poste: 0, sinResultado: 0 });

export const esTiroPropio = (e: EventosRow) => e.tipo === "tiro" && e.equipo_origen === "propio";
const aPuerta = (e: EventosRow) => e.resultado === "gol" || e.resultado === "parado";
const zonaValida = (e: EventosRow) => e.zona != null && e.zona >= 1 && e.zona <= 9;

export function contar(tiros: EventosRow[]): ConteoTiros {
  const c = conteoVacio();
  for (const e of tiros) {
    c.tiros++;
    if (e.resultado === "gol") c.goles++;
    else if (e.resultado === "parado") c.parados++;
    else if (e.resultado === "fuera") c.fuera++;
    else if (e.resultado === "poste") c.poste++;
    else c.sinResultado++;
  }
  return c;
}

/** Fuera o al poste: los que no fueron a puerta. */
export const sinPuerta = (c: ConteoTiros) => c.fuera + c.poste;

export function mapaTiros(tiros: EventosRow[]): MapaTiros {
  const celdas: CeldaTiros[] = [];
  for (let z = 1; z <= 9; z++) {
    const en = tiros.filter((e) => aPuerta(e) && e.zona === z);
    celdas.push({ zona: z, aPuerta: en.length, goles: en.filter((e) => e.resultado === "gol").length });
  }
  return {
    conteo: contar(tiros),
    celdas,
    aPuertaSinZona: tiros.filter((e) => aPuerta(e) && !zonaValida(e)).length,
    maxZona: Math.max(0, ...celdas.map((c) => c.aPuerta)),
  };
}

function comparar(k: number, n: number, normal: number, mejorSiMayor: boolean): ComparacionTiro {
  const valor = k / n;
  const tono = comparacion(deCadaDiez(valor), deCadaDiez(normal), mejorSiMayor).tono;
  return { valor, normal, tono, certeza: tono === "igual" ? null : certeza(k, n, normal) };
}

/** Informe de tiro de `tiros` (nuestros, normalizados) y, de `temporada`
 * (nuestros tiros de los demás partidos), lo normal. Con `seleccion` no
 * vacía cuenta solo los tiros de esos jugadores, también en la temporada. */
export function reporteTiro(tiros: EventosRow[], temporada: EventosRow[], seleccion: ReadonlySet<string> = new Set()): ReporteTiro {
  const filtrar = (xs: EventosRow[]) => {
    const propios = xs.filter(esTiroPropio);
    return seleccion.size === 0 ? propios : propios.filter((e) => e.jugador_id != null && seleccion.has(e.jugador_id));
  };
  const sel = filtrar(tiros);
  const otros = filtrar(temporada);
  const total = contar(sel);

  const vias = ORDEN_VIAS_TIRO.map((via) => ({ via, conteo: contar(sel.filter((e) => tipoLanzamiento(e) === via)) })).filter((f) => f.conteo.tiros > 0);

  // "Por jugador" siempre enseña a todos los que tiraron, no solo a los elegidos.
  const ids = [...new Set(tiros.filter(esTiroPropio).map((e) => e.jugador_id))];
  const jugadores = ids
    .map((id) => {
      const suyos = tiros.filter((e) => esTiroPropio(e) && e.jugador_id === id);
      const siete = suyos.filter((e) => e.es_penalti);
      return { jugadorId: id, conteo: contar(suyos), siete: { tiros: siete.length, goles: siete.filter((e) => e.resultado === "gol").length } };
    })
    .sort((a, b) => b.conteo.goles - a.conteo.goles || b.conteo.goles / b.conteo.tiros - a.conteo.goles / a.conteo.tiros || b.conteo.tiros - a.conteo.tiros);

  const t = contar(otros);
  const normal: ReporteTiro["normal"] =
    total.tiros === 0 || t.tiros < MIN_TIROS_NORMAL_TIRO
      ? noDisponible(SIN_TEMPORADA_TIRO)
      : disponible({
          acierto: comparar(total.goles, total.tiros, t.goles / t.tiros, true),
          fuera: comparar(sinPuerta(total), total.tiros, sinPuerta(t) / t.tiros, false),
          tirosTemporada: t.tiros,
        });

  return {
    total,
    juego: mapaTiros(sel.filter((e) => !e.es_penalti)),
    siete: mapaTiros(sel.filter((e) => e.es_penalti)),
    vias,
    jugadores,
    normal,
  };
}

/* ── Filtro por puesto ─────────────────────────────────────────────────── */

export type GrupoPuesto = "porteros" | "extremos" | "laterales" | "centrales" | "pivotes" | "otros";
export const ORDEN_GRUPOS: GrupoPuesto[] = ["porteros", "extremos", "laterales", "centrales", "pivotes", "otros"];
export const NOMBRE_GRUPO: Record<GrupoPuesto, string> = {
  porteros: "Porteros",
  extremos: "Extremos",
  laterales: "Laterales",
  centrales: "Centrales",
  pivotes: "Pivotes",
  otros: "Otros",
};

/** Grupo del puesto (texto libre), con el criterio laxo de `origenPorPuesto`. */
export function grupoPuesto(puesto: string | null): GrupoPuesto {
  if (esPortero(puesto)) return "porteros";
  const p = (puesto ?? "").toLowerCase();
  const o = origenPorPuesto(puesto);
  if (o === "pivote") return "pivotes";
  if (o === "ext_izq" || o === "ext_der" || p.includes("extremo")) return "extremos";
  if (o === "lat_izq" || o === "lat_der" || p.includes("lateral")) return "laterales";
  if (o === "central") return "centrales";
  return "otros";
}

export type JugadorFiltro = { id: string; nombre: string; dorsal: number | null; puesto: string | null };
export type Grupo = { grupo: GrupoPuesto; jugadores: JugadorFiltro[] };

/** Grupos no vacíos, en el orden de la pista; dentro, por dorsal. */
export function agruparPorPuesto(jugadores: JugadorFiltro[]): Grupo[] {
  const porDorsal = (a: JugadorFiltro, b: JugadorFiltro) => (a.dorsal ?? 999) - (b.dorsal ?? 999) || a.nombre.localeCompare(b.nombre);
  return ORDEN_GRUPOS.map((grupo) => ({ grupo, jugadores: jugadores.filter((j) => grupoPuesto(j.puesto) === grupo).sort(porDorsal) })).filter(
    (g) => g.jugadores.length > 0,
  );
}

export type EstadoGrupo = "todos" | "algunos" | "ninguno";

export function estadoGrupo(ids: string[], seleccion: ReadonlySet<string>): EstadoGrupo {
  const n = ids.filter((id) => seleccion.has(id)).length;
  return n === 0 ? "ninguno" : n === ids.length ? "todos" : "algunos";
}

/** El grupo entero entra; si ya estaba entero, sale. */
export function alternarGrupo(seleccion: ReadonlySet<string>, ids: string[]): Set<string> {
  const s = new Set(seleccion);
  if (estadoGrupo(ids, seleccion) === "todos") ids.forEach((id) => s.delete(id));
  else ids.forEach((id) => s.add(id));
  return s;
}

export function alternarJugador(seleccion: ReadonlySet<string>, id: string): Set<string> {
  const s = new Set(seleccion);
  if (s.has(id)) s.delete(id);
  else s.add(id);
  return s;
}

/** Sujeto del titular con filtro: "Jon", "Jon y Ander", "Los laterales", "Estos 4 jugadores". */
export function sujetoFiltro(seleccion: ReadonlySet<string>, grupos: Grupo[], nombre: (j: JugadorFiltro) => string): SujetoTiro {
  const elegidos = grupos.flatMap((g) => g.jugadores).filter((j) => seleccion.has(j.id));
  if (elegidos.length === 0) return EQUIPO_TIRO;
  if (elegidos.length === 1) return { nombre: nombre(elegidos[0]), plural: false };
  const entero = grupos.find((g) => g.jugadores.length === elegidos.length && g.jugadores.every((j) => seleccion.has(j.id)));
  if (entero) return { nombre: `Los ${NOMBRE_GRUPO[entero.grupo].toLowerCase()}`, plural: true };
  if (elegidos.length === 2) return { nombre: `${nombre(elegidos[0])} y ${nombre(elegidos[1])}`, plural: true };
  return { nombre: `Estos ${elegidos.length} jugadores`, plural: true };
}

const MAX_PIEZAS_RESUMEN = 3;

/** "Todo el equipo", "laterales (3)", "#7 Jon, #11 Ander", "… y 2 más".
 * Un grupo entero (de 2 o más) se nombra por el grupo. */
export function resumenFiltro(seleccion: ReadonlySet<string>, grupos: Grupo[], nombre: (j: JugadorFiltro) => string): string {
  if (seleccion.size === 0) return "Todo el equipo";
  const piezas: string[] = [];
  for (const g of grupos) {
    const elegidos = g.jugadores.filter((j) => seleccion.has(j.id));
    if (elegidos.length === 0) continue;
    if (elegidos.length === g.jugadores.length && elegidos.length > 1) piezas.push(`${NOMBRE_GRUPO[g.grupo].toLowerCase()} (${elegidos.length})`);
    else piezas.push(...elegidos.map((j) => (j.dorsal != null ? `#${j.dorsal} ${nombre(j)}` : nombre(j))));
  }
  if (piezas.length === 0) return "Todo el equipo";
  if (piezas.length <= MAX_PIEZAS_RESUMEN) return piezas.length === 1 ? piezas[0] : `${piezas.slice(0, -1).join(", ")} y ${piezas[piezas.length - 1]}`;
  return `${piezas.slice(0, MAX_PIEZAS_RESUMEN).join(", ")} y ${piezas.length - MAX_PIEZAS_RESUMEN} más`;
}
