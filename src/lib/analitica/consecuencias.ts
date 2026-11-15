/** Qué supuso cada acción (ficha técnica): en qué acabó la posesión que
 * empieza con una pérdida, un robo, una parada o un tiro fallado; el parcial
 * de cada exclusión; y el lanzamiento que siguió a cada 7 m cometido o
 * provocado. Regla aprobada (A): una acción "cuesta/da" un gol cuando la
 * posesión que empieza con ella acaba en gol, tarde lo que tarde; "a la
 * contra" si ese gol llega como mucho CONTRA_MAX_SEG después. */
import { normalizarEventos } from "@/lib/partidoStats";
import type { EventoPartido, EventosRow, PartidosRow, ResultadoTiro } from "@/types/database";
import { calidadDatos } from "./calidad";
import { certeza, type Certeza } from "./claves";
import { CONTRA_MAX_SEG, DURACION_EXCLUSION_SEG, REFERENCIA_CONSECUENCIAS, VENTANA_SIETE_SEG } from "./constantes";
import type { ContextoTemporada } from "./index";
import { esCierrePosesion, SIN_FUERA_RIVAL } from "./posesiones";
import { referencia, type Referencia } from "./referencias";
import { comparacion, deCadaDiez, type TonoComparacion } from "./textos";
import { disponible, noDisponible, type Equipo, type Metrica } from "./tipos";

const SIN_SEGUNDO = "Este partido no tiene el segundo exacto de cada acción: no se puede saber qué pasó después de cada una";

/** En qué acabó la posesión que empezó con la acción: gol, tiro fallado
 * (parado, fuera o poste), pérdida, fin de la parte, o no consta (lo
 * siguiente registrado es del otro equipo: su final no se apuntó). */
export type Desenlace = "gol" | "tiro" | "perdida" | "fin_parte" | "sin_dato";

export type Consecuencia = {
  evento: EventosRow;
  jugadorId: string | null;
  desenlace: Desenlace;
  contra: boolean;
  /** Segundo del evento que cerró la posesión (null si no hubo). */
  segundoFin: number | null;
};

export type ResumenAccion = { total: number; gol: number; contra: number; tiro: number; perdida: number; finParte: number; sinDato: number };
export type FilaJugadorAccion = ResumenAccion & { jugadorId: string | null };
export type BloqueAccion = ResumenAccion & { porJugador: FilaJugadorAccion[]; acciones: Consecuencia[] };

export type ExclusionParcial = {
  /** El evento de la exclusión (o roja). */
  eventoId: string;
  equipo: Equipo;
  /** A quién se le atribuye (null: rival sin jugador o sanción al banquillo). */
  jugadorId: string | null;
  /** Quien la cumple en pista (en una sanción al banquillo, no es suya). */
  cumple: string | null;
  oficial: 1 | 2 | null;
  roja: boolean;
  segundo: number;
  fin: number;
  golesFavor: number;
  golesContra: number;
};

export type SieteEnlazado = {
  tipo: "siete_cometido" | "siete_provocado";
  jugadorId: string | null;
  segundo: number | null;
  /** Lanzador (nuestro jugador en un provocado; nuestro portero en un cometido). */
  lanzadorId: string | null;
  segundoLanzamiento: number | null;
  /** null: no se encontró el lanzamiento (o el 7 m no tiene hora). */
  resultado: ResultadoTiro | null;
};

export type ConsecuenciasPartido = {
  /** Pérdidas nuestras → posesión del rival. */
  perdidas: BloqueAccion;
  /** Robos nuestros → nuestra posesión. */
  robos: BloqueAccion;
  /** Paradas de nuestros porteros → nuestra posesión. */
  paradas: BloqueAccion;
  /** Tiros nuestros fallados → posesión del rival. */
  fallos: BloqueAccion;
  exclusiones: ExclusionParcial[];
  siete: Metrica<SieteEnlazado[]>;
};

const ordenTemporal = (a: EventosRow, b: EventosRow) => a.segundo! - b.segundo! || a.creado_en.localeCompare(b.creado_en);

const vacio = (): ResumenAccion => ({ total: 0, gol: 0, contra: 0, tiro: 0, perdida: 0, finParte: 0, sinDato: 0 });

function sumar(r: ResumenAccion, c: Consecuencia) {
  r.total++;
  if (c.desenlace === "gol") r.gol++;
  if (c.contra) r.contra++;
  if (c.desenlace === "tiro") r.tiro++;
  if (c.desenlace === "perdida") r.perdida++;
  if (c.desenlace === "fin_parte") r.finParte++;
  if (c.desenlace === "sin_dato") r.sinDato++;
}

function bloque(acciones: Consecuencia[]): BloqueAccion {
  const total = vacio();
  const porId = new Map<string | null, FilaJugadorAccion>();
  for (const c of acciones) {
    sumar(total, c);
    if (!porId.has(c.jugadorId)) porId.set(c.jugadorId, { jugadorId: c.jugadorId, ...vacio() });
    sumar(porId.get(c.jugadorId)!, c);
  }
  const porJugador = [...porId.values()].sort((a, b) => b.gol - a.gol || b.contra - a.contra || b.total - a.total);
  return { ...total, porJugador, acciones };
}

/** En qué acabó la posesión de `equipo` que empieza tras `orden[i]`. */
function desenlaceTras(orden: EventosRow[], i: number, equipo: Equipo, segundoParte: number): Omit<Consecuencia, "evento" | "jugadorId"> {
  const t0 = orden[i].segundo!;
  const parte = (s: number) => (s < segundoParte ? 1 : 2);
  for (let j = i + 1; j < orden.length; j++) {
    const e = orden[j];
    const cierra = esCierrePosesion(e);
    if (!cierra) continue;
    if (parte(e.segundo!) !== parte(t0)) return { desenlace: "fin_parte", contra: false, segundoFin: null };
    if (cierra !== equipo) return { desenlace: "sin_dato", contra: false, segundoFin: null };
    const desenlace: Desenlace = e.tipo === "tiro" ? (e.resultado === "gol" ? "gol" : "tiro") : "perdida";
    return { desenlace, contra: desenlace === "gol" && e.segundo! - t0 <= CONTRA_MAX_SEG, segundoFin: e.segundo };
  }
  return { desenlace: "fin_parte", contra: false, segundoFin: null };
}

const esFallo = (e: EventosRow) => e.tipo === "tiro" && e.equipo_origen === "propio" && e.resultado !== "gol";
const esParada = (e: EventosRow) => e.tipo === "tiro" && e.equipo_origen === "rival" && e.resultado === "parado";
const esPerdida = (equipo: Equipo) => (e: EventosRow) => e.tipo === "perdida" && e.equipo_origen === equipo;

/** Exclusiones (y rojas) con segundo: parcial en [segundo, segundo+2'), recortado al partido. */
export function exclusionesConParcial(eventos: EventosRow[], duracionTotalSeg: number): ExclusionParcial[] {
  const goles = eventos.filter((e) => e.tipo === "tiro" && e.resultado === "gol" && e.segundo != null);
  return eventos
    .filter((e) => (e.tipo === "exclusion" || (e.tipo === "tarjeta" && e.color_tarjeta === "roja")) && e.segundo != null)
    .sort(ordenTemporal)
    .map((e) => {
      const inicio = e.segundo!;
      const fin = Math.min(inicio + DURACION_EXCLUSION_SEG, duracionTotalSeg);
      const dentro = goles.filter((g) => g.segundo! >= inicio && g.segundo! < fin);
      const oficial = e.oficial != null ? e.oficial : null;
      return {
        eventoId: e.id,
        equipo: e.equipo_origen,
        jugadorId: oficial == null && e.equipo_origen === "propio" ? e.jugador_id : null,
        cumple: e.jugador_id,
        oficial,
        roja: e.tipo === "tarjeta",
        segundo: inicio,
        fin,
        golesFavor: dentro.filter((g) => g.equipo_origen === "propio").length,
        golesContra: dentro.filter((g) => g.equipo_origen === "rival").length,
      };
    });
}

/** Exclusiones personales de un jugador (sin las del banquillo que cumplió). */
export function exclusionesDeJugador(exclusiones: ExclusionParcial[], jugadorId: string): number {
  return exclusiones.filter((x) => x.equipo === "propio" && x.jugadorId === jugadorId).length;
}

/** Cada 7 m cometido/provocado (jsonb) con el siguiente lanzamiento de 7 m
 * del equipo que lo tira, dentro de VENTANA_SIETE_SEG. */
export function enlazarSiete(jsonb: EventoPartido[], eventos: EventosRow[]): Metrica<SieteEnlazado[]> {
  const marcas = jsonb.filter((e): e is EventoPartido & { tipo: SieteEnlazado["tipo"] } => e.tipo === "siete_cometido" || e.tipo === "siete_provocado");
  if (marcas.length > 0 && marcas.every((m) => m.segundo == null)) {
    return noDisponible("Los 7 metros cometidos y provocados no tienen hora: no se puede saber qué lanzamiento siguió a cada uno");
  }
  const usados = new Set<string>();
  const lanzamientos = eventos.filter((e) => e.tipo === "tiro" && e.es_penalti && e.segundo != null).sort(ordenTemporal);
  const ordenadas = [...marcas].sort((a, b) => (a.segundo ?? Infinity) - (b.segundo ?? Infinity) || a.creado_en.localeCompare(b.creado_en));
  return disponible(
    ordenadas.map((m) => {
      const equipo: Equipo = m.tipo === "siete_cometido" ? "rival" : "propio";
      const s = m.segundo ?? null;
      const tiro =
        s == null
          ? undefined
          : lanzamientos.find((e) => !usados.has(e.id) && e.equipo_origen === equipo && e.segundo! >= s && e.segundo! - s <= VENTANA_SIETE_SEG);
      if (tiro) usados.add(tiro.id);
      return {
        tipo: m.tipo,
        jugadorId: m.jugador_id,
        segundo: s,
        lanzadorId: tiro?.jugador_id ?? null,
        segundoLanzamiento: tiro?.segundo ?? null,
        resultado: tiro?.resultado ?? null,
      };
    }),
  );
}

/** Consecuencias de las acciones de un partido. Requiere el segundo de cada acción. */
export function consecuenciasPartido(partido: PartidosRow, eventosPartido: EventosRow[]): Metrica<ConsecuenciasPartido> {
  const eventos = normalizarEventos(eventosPartido);
  if (!calidadDatos(partido, eventos).tieneSegundo) return noDisponible(SIN_SEGUNDO);
  const segundoParte = partido.duracion_parte_min * 60;
  const orden = eventos.filter((e) => e.segundo != null).sort(ordenTemporal);
  const sinSegundo = eventos.filter((e) => e.segundo == null);

  const acciones = (es: (e: EventosRow) => boolean, siguiente: Equipo): Consecuencia[] => [
    ...orden.flatMap((e, i) => (es(e) ? [{ evento: e, jugadorId: e.jugador_id, ...desenlaceTras(orden, i, siguiente, segundoParte) }] : [])),
    ...sinSegundo.filter(es).map((e) => ({ evento: e, jugadorId: e.jugador_id, desenlace: "sin_dato" as const, contra: false, segundoFin: null })),
  ];

  return disponible({
    perdidas: bloque(acciones(esPerdida("propio"), "rival")),
    robos: bloque(acciones(esPerdida("rival"), "propio")),
    paradas: bloque(acciones(esParada, "propio")),
    fallos: bloque(acciones(esFallo, "rival")),
    exclusiones: exclusionesConParcial(eventos, partido.duracion_parte_min * 2 * 60),
    siete: enlazarSiete(partido.estadisticas.eventos ?? [], eventos),
  });
}

/* ── Frente a lo normal de la temporada ───────────────────────────────── */

export type ClaveNormal = "perdidas" | "robos" | "paradas" | "fallosContra" | "netoExclusionPropia" | "netoExclusionRival" | "sieteCometido" | "sieteProvocado";

/** Cómo salió la tasa clave de un bloque frente a lo normal. */
export type Valoracion = { k: number; n: number; tono: TonoComparacion; certeza: Certeza | null };

type BloqueValorado = "perdidas" | "robos" | "paradas" | "fallos";

export type AnalisisConsecuencias = ConsecuenciasPartido & {
  normales: Record<ClaveNormal, Referencia>;
  valoracion: Record<BloqueValorado, Valoracion>;
  /** Por qué un bloque no se compara con lo normal (p. ej. el partido no
   * registraba los tiros del rival fuera: sus posesiones no se cierran bien). */
  notas: Partial<Record<BloqueValorado, string>>;
};

/** Qué tiene que tener registrado un partido para que su tasa cuente en lo normal. */
const REQUISITO: Partial<Record<ClaveNormal, "tieneTirosRivalFuera" | "tieneExclusionesRival">> = {
  perdidas: "tieneTirosRivalFuera",
  fallosContra: "tieneTirosRivalFuera",
  netoExclusionRival: "tieneExclusionesRival",
};

const tasa = (k: number, n: number) => (n > 0 ? k / n : null);

/** Las tasas clave de un partido: la "materia prima" de lo normal. */
function tasasDe(c: ConsecuenciasPartido): Record<ClaveNormal, number | null> {
  const netos = (equipo: Equipo) => {
    const xs = c.exclusiones.filter((x) => x.equipo === equipo);
    return xs.length > 0 ? xs.reduce((s, x) => s + x.golesFavor - x.golesContra, 0) / xs.length : null;
  };
  const siete = (tipo: SieteEnlazado["tipo"]) => {
    const xs = c.siete.disponible ? c.siete.valor.filter((s) => s.tipo === tipo && s.resultado != null) : [];
    return tasa(xs.filter((s) => s.resultado === "gol").length, xs.length);
  };
  return {
    perdidas: tasa(c.perdidas.gol, c.perdidas.total - c.perdidas.sinDato),
    robos: tasa(c.robos.gol, c.robos.total - c.robos.sinDato),
    paradas: tasa(c.paradas.gol, c.paradas.total - c.paradas.sinDato),
    fallosContra: tasa(c.fallos.contra, c.fallos.total - c.fallos.sinDato),
    netoExclusionPropia: netos("propio"),
    netoExclusionRival: netos("rival"),
    sieteCometido: siete("siete_cometido"),
    sieteProvocado: siete("siete_provocado"),
  };
}

/** Tono (frente a lo normal, en "de cada 10") y certeza de k de n. */
export function valorar(k: number, n: number, normal: number, mejorSiMayor: boolean): Valoracion {
  if (n === 0) return { k, n, tono: "igual", certeza: null };
  const tono = comparacion(deCadaDiez(k / n), deCadaDiez(normal), mejorSiMayor).tono;
  return { k, n, tono, certeza: tono === "igual" ? null : certeza(k, n, normal) };
}

/** Consecuencias del partido + lo normal de la temporada (mismas funciones
 * sobre los demás partidos con segundo, sin el analizado; mezcla con la
 * referencia fija si hay menos de 3). Cada tasa sale solo de los partidos
 * que registraban lo que mide (REQUISITO). */
export function analizarConsecuencias(partido: PartidosRow, eventos: EventosRow[], contexto: ContextoTemporada): Metrica<AnalisisConsecuencias> {
  const actual = consecuenciasPartido(partido, eventos);
  if (!actual.disponible) return actual;
  const otros = contexto.partidos
    .filter((p) => p.id !== partido.id)
    .flatMap((p) => {
      const evs = normalizarEventos(contexto.eventosPorPartido.get(p.id) ?? []);
      const m = consecuenciasPartido(p, evs);
      return m.disponible ? [{ tasas: tasasDe(m.valor), calidad: calidadDatos(p, evs) }] : [];
    });
  const claves = Object.keys(REFERENCIA_CONSECUENCIAS) as ClaveNormal[];
  const normales = Object.fromEntries(
    claves.map((k) => {
      const req = REQUISITO[k];
      const validos = req ? otros.filter((o) => o.calidad[req]) : otros;
      return [k, referencia(validos.map((o) => o.tasas[k]), REFERENCIA_CONSECUENCIAS[k])];
    }),
  ) as Record<ClaveNormal, Referencia>;
  const c = actual.valor;
  const util = (b: BloqueAccion) => b.total - b.sinDato;
  // Sin los tiros del rival fuera, sus posesiones tras nuestras pérdidas y
  // fallos no se cierran bien: no se comparan con lo normal.
  const conFuera = calidadDatos(partido, normalizarEventos(eventos)).tieneTirosRivalFuera;
  const neutra = (k: number, n: number): Valoracion => ({ k, n, tono: "igual", certeza: null });
  return disponible({
    ...c,
    normales,
    valoracion: {
      perdidas: conFuera ? valorar(c.perdidas.gol, util(c.perdidas), normales.perdidas.valor, false) : neutra(c.perdidas.gol, util(c.perdidas)),
      robos: valorar(c.robos.gol, util(c.robos), normales.robos.valor, true),
      paradas: valorar(c.paradas.gol, util(c.paradas), normales.paradas.valor, true),
      fallos: conFuera ? valorar(c.fallos.contra, util(c.fallos), normales.fallosContra.valor, false) : neutra(c.fallos.contra, util(c.fallos)),
    },
    notas: conFuera ? {} : { perdidas: SIN_FUERA_RIVAL, fallos: SIN_FUERA_RIVAL },
  });
}
