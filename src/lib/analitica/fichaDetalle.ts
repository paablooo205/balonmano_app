/** Ficha técnica: "Porterías" (mapas por zona frente a lo normal) y
 * "Jugadores" (impacto de cada uno). Compone el motor; sin redacción. */
import type { EventosRow } from "@/types/database";
import { certeza, type Certeza } from "./claves";
import type { AnalisisConsecuencias, ResumenAccion } from "./consecuencias";
import { exclusionesDeJugador } from "./consecuencias";
import { K_PRIOR, MIN_TIROS_HISTORIAL_VIA, MIN_TIROS_ZONA, XG_REFERENCIA } from "./constantes";
import type { AnalisisPartido } from "./index";
import { comparacion, deCadaDiez, type TonoComparacion } from "./textos";
import type { Metrica } from "./tipos";
import { estimarTasa, tipoLanzamiento, type ModeloPsxg, type TipoLanzamiento } from "./xg";

export type CeldaZona = {
  zona: number;
  tiros: number;
  /** Goles (nuestros tiros) o paradas (nuestra portería). */
  aciertos: number;
  /** Lo normal para un tiro a esa zona (probabilidad de acierto). */
  normal: number;
  tono: TonoComparacion;
  certeza: Certeza | null;
};

export type MapaPorteria = {
  celdas: CeldaZona[];
  tiros: number;
  aciertos: number;
  /** Lo esperable con ESTOS tiros (media del normal de cada uno). */
  esperado: number;
  tono: TonoComparacion;
  certeza: Certeza | null;
};

export type ResumenSiete = { tiros: number; goles: number; normalGol: number; porZona: { zona: number; tiros: number; goles: number }[] };

export type FilaPortero = {
  porteroId: string | null;
  tirosAPuerta: number;
  paradas: number;
  evitados: number;
  sieteRecibidos: number;
  sieteParados: number;
};

export type PorteriasFicha = {
  nuestrosTiros: MapaPorteria;
  nuestraPorteria: MapaPorteria;
  sietePropio: ResumenSiete | null;
  sieteRival: ResumenSiete | null;
  porteros: FilaPortero[];
};

export const aPuertaJuego = (e: EventosRow) =>
  e.tipo === "tiro" && !e.es_penalti && e.zona != null && e.zona >= 1 && e.zona <= 9 && (e.resultado === "gol" || e.resultado === "parado");

function valorar(k: number, n: number, normal: number): { tono: TonoComparacion; certeza: Certeza | null } {
  if (n === 0) return { tono: "igual", certeza: null };
  const tono = comparacion(deCadaDiez(k / n), deCadaDiez(normal), true).tono;
  return { tono, certeza: tono === "igual" ? null : certeza(k, n, normal) };
}

/** Mapa 3×3: `acierto` decide qué cuenta como acierto y `normalDe` lo normal de la zona. */
export function mapa(tiros: EventosRow[], acierto: (e: EventosRow) => boolean, normalDe: (zona: number) => number): MapaPorteria {
  const celdas: CeldaZona[] = [];
  for (let z = 1; z <= 9; z++) {
    const en = tiros.filter((e) => e.zona === z);
    const k = en.filter(acierto).length;
    const normal = normalDe(z);
    const v = en.length >= MIN_TIROS_ZONA ? valorar(k, en.length, normal) : { tono: "igual" as const, certeza: null };
    celdas.push({ zona: z, tiros: en.length, aciertos: k, normal, ...v });
  }
  const aciertos = tiros.filter(acierto).length;
  const esperado = tiros.length > 0 ? tiros.reduce((s, e) => s + normalDe(e.zona!), 0) / tiros.length : 0;
  return { celdas, tiros: tiros.length, aciertos, esperado, ...valorar(aciertos, tiros.length, esperado) };
}

function resumenSiete(tiros: EventosRow[], normalGol: number): ResumenSiete | null {
  if (tiros.length === 0) return null;
  const porZona = [];
  for (let z = 1; z <= 9; z++) {
    const en = tiros.filter((e) => e.zona === z);
    porZona.push({ zona: z, tiros: en.length, goles: en.filter((e) => e.resultado === "gol").length });
  }
  return { tiros: tiros.length, goles: tiros.filter((e) => e.resultado === "gol").length, normalGol, porZona };
}

export function porteriasFicha(eventos: EventosRow[], a: AnalisisPartido, eventosOtros: EventosRow[]): PorteriasFicha {
  const propios = eventos.filter((e) => e.equipo_origen === "propio" && aPuertaJuego(e));
  const rival = eventos.filter((e) => e.equipo_origen === "rival" && aPuertaJuego(e));
  const psxg = (m: ModeloPsxg) => (z: number) => m.porZona[z];
  const sieteRivalOtros = eventosOtros.filter((e) => e.tipo === "tiro" && e.equipo_origen === "rival" && e.es_penalti);
  const normalSieteRival = estimarTasa(
    sieteRivalOtros.filter((e) => e.resultado === "gol").length,
    sieteRivalOtros.length,
    XG_REFERENCIA["7m"],
  );
  return {
    nuestrosTiros: mapa(propios, (e) => e.resultado === "gol", psxg(a.modelos.psxgPropio)),
    nuestraPorteria: mapa(rival, (e) => e.resultado === "parado", (z) => 1 - a.modelos.psxgRival.porZona[z]),
    sietePropio: resumenSiete(eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && e.es_penalti), a.modelos.xg["7m"]),
    sieteRival: resumenSiete(eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "rival" && e.es_penalti), normalSieteRival),
    // Mismo conjunto que "Qué supuso cada acción": todo tiro rival a puerta
    // (gol o parado) con ese portero, en juego y en 7 m por separado; los
    // goles evitados salen solo de los que tienen zona (PSxG).
    porteros: [...new Set(eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "rival").map((e) => e.jugador_id))]
      .map((id) => {
        const suyos = eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "rival" && e.jugador_id === id && (e.resultado === "gol" || e.resultado === "parado"));
        const juego = suyos.filter((e) => !e.es_penalti);
        const siete = suyos.filter((e) => e.es_penalti);
        return {
          porteroId: id,
          tirosAPuerta: juego.length,
          paradas: juego.filter((e) => e.resultado === "parado").length,
          evitados: a.porteros.find((p) => p.porteroId === id)?.evitados ?? 0,
          sieteRecibidos: siete.length,
          sieteParados: siete.filter((e) => e.resultado === "parado").length,
        };
      })
      .filter((p) => p.tirosAPuerta + p.sieteRecibidos > 0 && (p.porteroId == null || esPorteroPorEventos(eventos, p.porteroId)))
      .sort((x, y) => y.tirosAPuerta - x.tirosAPuerta),
  };
}

/* ── Jugadores ─────────────────────────────────────────────────────────── */

/** Lo que suele marcar un jugador con un tipo de tiro: su acierto en ese
 * tipo en los demás partidos, encogido hacia el del equipo (sin historial,
 * es el del equipo). */
export type EsperadoTiro = { normal: number; conHistorial: boolean };

export type FilaImpacto = {
  jugadorId: string;
  goles: number;
  tiros: number;
  /** Lo que suele marcar con ESTOS tiros (media de lo esperado de cada uno; null sin tiros). */
  normalAcierto: number | null;
  /** ¿Tiene historial (MIN_TIROS_HISTORIAL_VIA tiros) en los tipos de tiro de hoy? Si no, se habla del equipo. */
  conHistorial: boolean;
  /** Lo esperado por tipo de tiro (el mismo listón que el saldo). */
  esperadoPorVia: Partial<Record<TipoLanzamiento, EsperadoTiro>>;
  /** Desglose del saldo, sin redondear (null: no se puede comparar con lo normal). */
  saldo: { tiro: number; robos: number | null; perdidas: number | null; fallos: number | null };
  tono: TonoComparacion;
  certeza: Certeza | null;
  perdidas: number;
  robos: number;
  /** Qué supusieron (null si el partido no tiene segundo). */
  trasPerdidas: ResumenAccion | null;
  trasRobos: ResumenAccion | null;
  trasFallos: ResumenAccion | null;
  exclusiones: number;
  masMenos: Metrica<number>;
  portero: (FilaPortero & { trasParadas: ResumenAccion | null }) | null;
  /** Saldo en goles, todo frente a lo normal: goles − lo que suele marcar con
   * esos tiros + goles tras sus robos por encima de lo normal − goles tras sus
   * pérdidas por encima de lo normal − contras tras sus fallos por encima de
   * lo normal. Porteros: goles parados de más. Ordena la lista. */
  impacto: number;
};

/** Un portero, por mayoría: más tiros rivales apuntados a su nombre que
 * acciones propias (un tiro rival mal apuntado no convierte a un lateral). */
function esPorteroPorEventos(eventos: EventosRow[], id: string): boolean {
  let rival = 0;
  let propias = 0;
  for (const e of eventos) {
    if (e.jugador_id !== id) continue;
    if (e.tipo === "tiro" && e.equipo_origen === "rival") rival++;
    else propias++;
  }
  return rival > propias;
}

const utiles = (r: ResumenAccion | null) => (r ? r.total - r.sinDato : 0);

const fila = (b: { porJugador: (ResumenAccion & { jugadorId: string | null })[] } | null, id: string): ResumenAccion | null => {
  if (!b) return null;
  return b.porJugador.find((f) => f.jugadorId === id) ?? { total: 0, gol: 0, contra: 0, tiro: 0, perdida: 0, finParte: 0, sinDato: 0 };
};

export function impactoJugadores(
  eventos: EventosRow[],
  a: AnalisisPartido,
  consecuencias: Metrica<AnalisisConsecuencias>,
  porteros: FilaPortero[],
  eventosOtros: EventosRow[],
): FilaImpacto[] {
  const ids = new Set<string>();
  for (const e of eventos) if (e.jugador_id) ids.add(e.jugador_id);
  if (a.pista.disponible) for (const p of a.pista.valor.plusMinus) ids.add(p.jugadorId);
  const c = consecuencias.disponible ? consecuencias.valor : null;
  const deEquipo = (e: EventosRow, id: string) => e.jugador_id === id;

  const xg = a.modelos.xg;
  const filas = [...ids].map((id): FilaImpacto => {
    const tiros = eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && deEquipo(e, id));
    const goles = tiros.filter((e) => e.resultado === "gol").length;
    const otros = eventosOtros.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && deEquipo(e, id));
    // Un único listón por tiro: su acierto en ese tipo en los demás partidos,
    // encogido al del equipo (K_PRIOR tiros de peso). Sin historial, el del equipo.
    const esperadoPorVia: FilaImpacto["esperadoPorVia"] = {};
    const esperado = (via: TipoLanzamiento): EsperadoTiro => {
      const ya = esperadoPorVia[via];
      if (ya) return ya;
      const suyos = otros.filter((e) => tipoLanzamiento(e) === via);
      const r = {
        normal: estimarTasa(suyos.filter((e) => e.resultado === "gol").length, suyos.length, xg[via], K_PRIOR),
        conHistorial: suyos.length >= MIN_TIROS_HISTORIAL_VIA,
      };
      esperadoPorVia[via] = r;
      return r;
    };
    const sumaEsperada = tiros.reduce((s, e) => s + esperado(tipoLanzamiento(e)).normal, 0);
    const normalAcierto = tiros.length > 0 ? sumaEsperada / tiros.length : null;
    const v = normalAcierto != null ? valorar(goles, tiros.length, normalAcierto) : { tono: "igual" as const, certeza: null };
    const pm = a.pista.disponible ? a.pista.valor.plusMinus.find((p) => p.jugadorId === id) : undefined;
    const portero = esPorteroPorEventos(eventos, id) ? porteros.find((p) => p.porteroId === id) : undefined;
    const trasPerdidas = fila(c?.perdidas ?? null, id);
    const trasRobos = fila(c?.robos ?? null, id);
    const trasFallos = fila(c?.fallos ?? null, id);
    // Pérdidas, robos y fallos: frente a lo normal por acción de la temporada.
    // Los fallos solo cargan las contras de más (el tiro ya cuenta en "su tiro").
    const saldo: FilaImpacto["saldo"] = {
      tiro: goles - sumaEsperada,
      robos: c ? (trasRobos?.gol ?? 0) - utiles(trasRobos) * c.normales.robos.valor : null,
      perdidas: c && !c.notas.perdidas ? utiles(trasPerdidas) * c.normales.perdidas.valor - (trasPerdidas?.gol ?? 0) : null,
      fallos: c && !c.notas.fallos ? utiles(trasFallos) * c.normales.fallosContra.valor - (trasFallos?.contra ?? 0) : null,
    };
    const impacto = portero ? portero.evitados : saldo.tiro + (saldo.robos ?? 0) + (saldo.perdidas ?? 0) + (saldo.fallos ?? 0);
    return {
      jugadorId: id,
      impacto,
      goles,
      tiros: tiros.length,
      normalAcierto,
      // "Lo suyo" solo si tiene historial en todos los tipos de tiro de hoy.
      conHistorial: tiros.length > 0 && tiros.every((e) => esperado(tipoLanzamiento(e)).conHistorial),
      esperadoPorVia,
      saldo,
      ...v,
      perdidas: eventos.filter((e) => e.tipo === "perdida" && e.equipo_origen === "propio" && deEquipo(e, id)).length,
      robos: eventos.filter((e) => e.tipo === "perdida" && e.equipo_origen === "rival" && deEquipo(e, id)).length,
      trasPerdidas,
      trasRobos,
      trasFallos,
      exclusiones: c
        ? exclusionesDeJugador(c.exclusiones, id)
        : eventos.filter((e) => e.tipo === "exclusion" && e.equipo_origen === "propio" && e.oficial == null && deEquipo(e, id)).length,
      masMenos: pm ? { disponible: true, valor: pm.masMenos } : a.pista.disponible ? { disponible: false, motivo: "No consta en pista" } : a.pista,
      portero: portero ? { ...portero, trasParadas: fila(c?.paradas ?? null, id) } : null,
    };
  });
  // Por saldo; a igualdad, por participación.
  const peso = (f: FilaImpacto) => f.tiros + f.perdidas + f.robos;
  return filas.sort((x, y) => y.impacto - x.impacto || peso(y) - peso(x));
}
