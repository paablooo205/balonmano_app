import type { EventosRow } from "@/types/database";
import {
  K_EFIC, K_RITMO_MIN, MAX_EFIC_REF, MIN_DELTA_MOMENTO, MIN_DELTA_VARIACION, MIN_EFIC_REF, N_SIM_ACTUAL, N_SIM_SERIE,
  PENALIZ_INFERIORIDAD, VENTANA_MOMENTO_MIN, VENTANA_VARIACION_MIN,
} from "./constantes";
import { estadoEn, type EstadoNumerico, type IntervaloExclusion } from "./numericas";
import { contarPosesiones } from "./posesiones";
import type { Contexto, Parcial } from "./rachas";
import type { Equipo } from "./tipos";

/** Qué explica un momento clave de la serie de probabilidad. */
export type Causa =
  | { tipo: "parcial"; equipo: Equipo; goles: number; contexto: Contexto | null }
  | { tipo: "exclusion" | "tiempo_muerto"; equipo: Equipo }
  | { tipo: "goles" };

/** Mayor salto de la serie en una ventana de VENTANA_MOMENTO_MIN puntos.
 * `minuto`: minuto de partido (1-based) en que termina el tramo; `segundo`:
 * segundo exacto del punto final (para situarlo en el gráfico). */
export type MomentoClave = { minuto: number; segundo: number; delta: number; causa: Causa };

export type ParametrosProbabilidad = {
  duracionTotalSeg: number;
  /** Goles por posesión nuestra en la temporada (referencia de la fase 1). */
  refAtaque: number;
  /** Goles por posesión del rival en la temporada. */
  refDefensa: number;
  /** Posesiones por equipo y 60' en la temporada. */
  refRitmo: number;
};

export type EstadoPartido = { t: number; gf: number; gc: number; pp: number; pr: number; exclusiones: IntervaloExclusion[] };
export type CacheProbabilidad = Map<string, { pGanar: number; pEmpate: number }>;
export type PuntoSerie = { minuto: number; segundo: number; pGanar: number };
export type ResultadoProbabilidad = {
  pGanar: number;
  pEmpate: number;
  serie: PuntoSerie[];
  momentoClave: MomentoClave | null;
  variacion: { delta: number; desdeMinuto: number } | null;
};

/* ── Aleatoriedad reproducible ─────────────────────────────────────────── */

/** PRNG mulberry32: mismo estado + misma semilla → misma cifra siempre. */
export function mulberry32(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash FNV-1a de 32 bits (semilla a partir del id del partido). */
export function semillaDe(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function normalEstandar(rng: () => number): number {
  const u1 = rng() || Number.MIN_VALUE;
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Gamma(α, 1) por Marsaglia-Tsang (con el truco de α + 1 para α < 1). */
function muestraGamma(alfa: number, rng: () => number): number {
  if (alfa < 1) return muestraGamma(alfa + 1, rng) * Math.pow(rng() || Number.MIN_VALUE, 1 / alfa);
  const d = alfa - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normalEstandar(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function muestraBeta(a: number, b: number, rng: () => number): number {
  const x = muestraGamma(a, rng);
  const y = muestraGamma(b, rng);
  return x / (x + y);
}

/** Binomial(n, p) por inversión: una sola uniforme por extracción, recorriendo
 * la pmf desde k = 0 con P(k+1) = P(k)·(n−k)/(k+1)·p/(1−p). Exacta. */
export function muestraBinomial(n: number, p: number, rng: () => number): number {
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;
  const u = rng();
  const cociente = p / (1 - p);
  let pmf = Math.pow(1 - p, n);
  let cum = pmf;
  let k = 0;
  while (u > cum && k < n) {
    pmf *= ((n - k) / (k + 1)) * cociente;
    k++;
    cum += pmf;
  }
  return k;
}

/* ── Modelo ────────────────────────────────────────────────────────────── */

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Segundos de [desde, hasta) en cada estado numérico, con las exclusiones dadas. */
function segundosPorEstado(desde: number, hasta: number, ints: IntervaloExclusion[]): Record<EstadoNumerico, number> {
  const r: Record<EstadoNumerico, number> = { igualdad: 0, inferioridad: 0, superioridad: 0 };
  const cortes = new Set<number>([desde, hasta]);
  for (const i of ints) {
    if (i.inicio > desde && i.inicio < hasta) cortes.add(i.inicio);
    if (i.fin > desde && i.fin < hasta) cortes.add(i.fin);
  }
  const puntos = [...cortes].sort((a, b) => a - b);
  for (let k = 0; k < puntos.length - 1; k++) r[estadoEn(puntos[k], ints)] += puntos[k + 1] - puntos[k];
  return r;
}

/** P(ganar) y P(empate) desde el estado `estado` (spec 2a §4). Solo cuentan
 * las exclusiones ya ocurridas en `estado.t`. */
export function probabilidadEn(
  estado: EstadoPartido,
  params: ParametrosProbabilidad,
  nSim: number,
  rng: () => number,
): { pGanar: number; pEmpate: number } {
  const { t, gf, gc, pp, pr } = estado;
  const restante = Math.max(0, params.duracionTotalSeg - t);
  if (restante === 0) return { pGanar: gf > gc ? 1 : 0, pEmpate: gf === gc ? 1 : 0 };

  const m = t / 60;
  const ritmoPartido = m > 0 ? ((pp + pr) / 2 / m) * 60 : 0;
  const ritmo = (m * ritmoPartido + K_RITMO_MIN * params.refRitmo) / (m + K_RITMO_MIN);
  const n = Math.round((ritmo * restante) / 3600);

  const conocidas = estado.exclusiones.filter((i) => i.inicio <= t);
  const seg = segundosPorEstado(t, params.duracionTotalSeg, conocidas);
  const nInf = Math.round((n * seg.inferioridad) / restante);
  const nSup = Math.round((n * seg.superioridad) / restante);
  const nIg = Math.max(0, n - nInf - nSup);

  const refA = acotar(params.refAtaque, MIN_EFIC_REF, MAX_EFIC_REF);
  const refD = acotar(params.refDefensa, MIN_EFIC_REF, MAX_EFIC_REF);
  const alfaA = gf + K_EFIC * refA;
  const betaA = Math.max(0, pp - gf) + K_EFIC * (1 - refA);
  const alfaD = gc + K_EFIC * refD;
  const betaD = Math.max(0, pr - gc) + K_EFIC * (1 - refD);
  const P = PENALIZ_INFERIORIDAD;

  let ganadas = 0;
  let empates = 0;
  for (let s = 0; s < nSim; s++) {
    const pa = muestraBeta(alfaA, betaA, rng);
    const pd = muestraBeta(alfaD, betaD, rng);
    const nuestros =
      muestraBinomial(nIg, pa, rng) + muestraBinomial(nInf, pa * (1 - P), rng) + muestraBinomial(nSup, Math.min(1, pa * (1 + P)), rng);
    const suyos =
      muestraBinomial(nIg, pd, rng) + muestraBinomial(nInf, Math.min(1, pd * (1 + P)), rng) + muestraBinomial(nSup, pd * (1 - P), rng);
    const dif = gf + nuestros - (gc + suyos);
    if (dif > 0) ganadas++;
    else if (dif === 0) empates++;
  }
  return { pGanar: ganadas / nSim, pEmpate: empates / nSim };
}

/** Marcador y posesiones con lo ocurrido hasta `t` (incluido). */
export function estadoEnSegundo(eventos: EventosRow[], t: number, exclusiones: IntervaloExclusion[]): EstadoPartido {
  const c = contarPosesiones(eventos.filter((e) => e.segundo != null && e.segundo <= t));
  return { t, gf: c.golesFavor, gc: c.golesContra, pp: c.posesionesPropias, pr: c.posesionesRival, exclusiones };
}

type EntradaProbabilidad = {
  partidoId: string;
  eventos: EventosRow[];
  segundoAhora: number;
  params: ParametrosProbabilidad;
  /** Todas las exclusiones del partido (cada punto usa solo las ya ocurridas). */
  exclusiones: IntervaloExclusion[];
  parciales: Parcial[];
  cache?: CacheProbabilidad;
};

function claveCache(estado: EstadoPartido, params: ParametrosProbabilidad, nSim: number, semilla: number): string {
  const excl = estado.exclusiones
    .filter((i) => i.inicio <= estado.t)
    .map((i) => `${i.equipo === "propio" ? "p" : "r"}${i.inicio}-${i.fin}`)
    .join(",");
  const { duracionTotalSeg, refAtaque, refDefensa, refRitmo } = params;
  return [estado.t, estado.gf, estado.gc, estado.pp, estado.pr, nSim, semilla, excl, duracionTotalSeg, refAtaque, refDefensa, refRitmo].join("|");
}

function puntoEn(entrada: EntradaProbabilidad, t: number, nSim: number) {
  const estado = estadoEnSegundo(entrada.eventos, t, entrada.exclusiones);
  const semilla = (semillaDe(entrada.partidoId) ^ t) >>> 0;
  const clave = claveCache(estado, entrada.params, nSim, semilla);
  const guardado = entrada.cache?.get(clave);
  if (guardado) return guardado;
  const r = probabilidadEn(estado, entrada.params, nSim, mulberry32(semilla));
  entrada.cache?.set(clave, r);
  return r;
}

/** Causa de un tramo. `delta` < 0 busca parciales del rival (la probabilidad cae);
 * `delta` > 0, parciales nuestros. Entre los del equipo correcto gana el de más
 * goles (empate: el más tardío). Sin ninguno, cae a exclusión / TM / goles. */
function causaDelTramo(desde: number, hasta: number, delta: number, eventos: EventosRow[], parciales: Parcial[]): Causa {
  const equipoQueExplica: Equipo = delta < 0 ? "rival" : "propio";
  const parcial = parciales
    .filter((p) => p.equipo === equipoQueExplica && p.inicioSeg <= hasta && p.finSeg > desde)
    .reduce<Parcial | null>(
      (mejor, p) => (!mejor || p.goles > mejor.goles || (p.goles === mejor.goles && p.inicioSeg >= mejor.inicioSeg) ? p : mejor),
      null,
    );
  if (parcial) {
    const contexto = parcial.contexto.find((c) => c.tipo === "exclusion" || c.tipo === "tiempo_muerto") ?? parcial.contexto[0] ?? null;
    return { tipo: "parcial", equipo: parcial.equipo, goles: parcial.goles, contexto };
  }
  const dentro = (e: EventosRow) => e.segundo != null && e.segundo > desde && e.segundo <= hasta;
  const exclusion = eventos.find((e) => e.tipo === "exclusion" && dentro(e));
  if (exclusion) return { tipo: "exclusion", equipo: exclusion.equipo_origen };
  const tm = eventos.find((e) => e.tipo === "tiempo_muerto" && dentro(e));
  if (tm) return { tipo: "tiempo_muerto", equipo: tm.equipo_origen };
  return { tipo: "goles" };
}

/** Momento clave de una serie: el mayor |Δ| entre cada punto i y el punto
 * max(0, i − VENTANA_MOMENTO_MIN), si llega a MIN_DELTA_MOMENTO. Se sitúa en el
 * punto i y su causa se busca en todo el tramo (punto inicial, punto i].
 * Con `sentido` solo cuentan los saltos de ese signo (la ficha de un partido
 * perdido busca dónde se perdió, no la mejor racha). */
export function elegirMomentoClave(
  serie: PuntoSerie[],
  eventos: EventosRow[],
  parciales: Parcial[],
  sentido?: 1 | -1,
): MomentoClave | null {
  let mejor: { i: number; j: number; delta: number } | null = null;
  for (let i = 1; i < serie.length; i++) {
    const j = Math.max(0, i - VENTANA_MOMENTO_MIN);
    const delta = serie[i].pGanar - serie[j].pGanar;
    if (sentido != null && Math.sign(delta) !== sentido) continue;
    if (Math.abs(delta) >= MIN_DELTA_MOMENTO && (!mejor || Math.abs(delta) > Math.abs(mejor.delta))) mejor = { i, j, delta };
  }
  if (!mejor) return null;
  const { i, j, delta } = mejor;
  return {
    minuto: Math.ceil(serie[i].segundo / 60),
    segundo: serie[i].segundo,
    delta,
    causa: causaDelTramo(serie[j].segundo, serie[i].segundo, delta, eventos, parciales),
  };
}

/** Probabilidad actual + serie por minuto + momento clave + variación reciente
 * (spec 2a §4). Con `cache`, los puntos cuyo estado no cambió no se recalculan. */
export function calcularProbabilidad(entrada: EntradaProbabilidad): ResultadoProbabilidad {
  const ahora = entrada.segundoAhora;
  const serie: PuntoSerie[] = [];
  for (let t = 0; t < ahora; t += 60) serie.push({ minuto: t / 60, segundo: t, pGanar: puntoEn(entrada, t, N_SIM_SERIE).pGanar });
  const actual = puntoEn(entrada, ahora, N_SIM_ACTUAL);
  serie.push({ minuto: ahora / 60, segundo: ahora, pGanar: actual.pGanar });

  const momentoClave = elegirMomentoClave(serie, entrada.eventos, entrada.parciales);

  let variacion: ResultadoProbabilidad["variacion"] = null;
  const desde = ahora - VENTANA_VARIACION_MIN * 60;
  for (const p of serie.slice(0, -1)) {
    if (p.segundo < desde) continue;
    const delta = actual.pGanar - p.pGanar;
    if (Math.abs(delta) >= MIN_DELTA_VARIACION && (!variacion || Math.abs(delta) > Math.abs(variacion.delta))) {
      variacion = { delta, desdeMinuto: p.minuto };
    }
  }

  return { pGanar: actual.pGanar, pEmpate: actual.pEmpate, serie, momentoClave, variacion };
}
