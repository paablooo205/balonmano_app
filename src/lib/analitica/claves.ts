import { esPortero } from "@/lib/partidoStats";
import type { EventosRow } from "@/types/database";
import {
  DIF_ACIERTO_VIA, DIF_POR_MIN_INFERIORIDAD, EXCLUSIONES_AVISO, FACTOR_PERDIDAS_CLAVE, MAX_CLAVES, MAX_DIF_ROTACION,
  MIN_EVITADOS_PORTERO, MIN_GOLES_MISMA_ZONA, MIN_PERDIDAS_CLAVE, MIN_SEG_INFERIORIDAD_CLAVE, MIN_SEG_SEGUIDOS_ROTACION,
  MIN_TIROS_VIA, MIN_TM_EFECTO, N_ULTIMOS_GOLES_ZONA, NIVEL_CERTEZA, VENTANA_CLAVES_SEG,
  MIN_ESPERADO_MOSTRADO, MIN_SEG_ESTADO_COSTE, PROPORCION_NEUTRA, REPARTO_ZONA_UNIFORME,
} from "./constantes";
import type { ResumenEstado, ResumenNumericas } from "./numericas";
import type { Intervalo } from "./pista";
import { esCierrePosesion } from "./posesiones";
import type { Parcial } from "./rachas";
import { conSigno, deCadaDiez, marcador, nombreCorto, redondear, VIA, VIAS, ZONA_EN_PALABRAS, type Tono } from "./textos";
import type { Metrica } from "./tipos";
import { tipoLanzamiento, type PorteroEvitados, type TipoLanzamiento } from "./xg";

export type Certeza = "claro" | "vigilar";
export type CategoriaClave = "Balón" | "Rotación" | "Portería" | "Ataque" | "Racha" | "Exclusiones" | "Disciplina";
export type Clave = {
  id: string;
  tono: Tono;
  categoria: CategoriaClave;
  /** ≤ 6 palabras. */
  titular: string;
  cifra: string;
  cifraEtiqueta: string;
  /** Una línea: contexto · acción. */
  contexto: string;
  certeza: Certeza;
  /** Dentro del mismo tono, menor = más urgente. */
  prioridad: number;
};
export type JugadorClave = { id: string; nombre: string; puesto: string | null };

export type EntradaClaves = {
  /** Eventos del partido (normalizados) hasta `segundoAhora`. */
  eventos: EventosRow[];
  segundoAhora: number;
  jugadores: JugadorClave[];
  /** Tramos jugados de cada jugador hasta ahora; null sin registro de pista. */
  intervalos: Map<string, Intervalo[]> | null;
  /** Jugadores en pista ahora mismo (sin los excluidos). */
  enPistaAhora: string[];
  refPctPerdidas: number;
  refRitmo: number;
  /** Acierto de temporada por tipo de lanzamiento (modelo xG pre-tiro). */
  tasaPorTipo: Record<TipoLanzamiento, number>;
  /** Proporción de temporada de goles del rival en cada zona 1-9. */
  repartoZonasRival: Record<number, number>;
  porteros: PorteroEvitados[];
  numericas: Metrica<ResumenNumericas>;
  parciales: Parcial[];
  tmRestantesPropios: number;
  /** Efecto medio (diferencial en los 5' siguientes) de nuestros TM en la temporada. */
  efectoTmTemporada: { n: number; media: number };
};

/* ── Certeza: intervalo creíble exacto de una Beta con prior uniforme ───── */

/** P(Binomial(n, x) ≥ a). */
function colaBinomial(n: number, x: number, a: number): number {
  if (a <= 0) return 1;
  if (a > n || x <= 0) return 0;
  if (x >= 1) return 1;
  let pmf = Math.pow(1 - x, n);
  let acumulado = 0;
  for (let j = 0; j < a; j++) {
    acumulado += pmf;
    pmf *= ((n - j) / (j + 1)) * (x / (1 - x));
  }
  return Math.max(0, Math.min(1, 1 - acumulado));
}

/** Cuantil `q` de Beta(k+1, n−k+1). Para parámetros enteros,
 * F(x) = P(Binomial(n+1, x) ≥ k+1); se invierte por bisección. */
export function cuantilBeta(k: number, n: number, q: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const medio = (lo + hi) / 2;
    if (colaBinomial(n + 1, medio, k + 1) < q) lo = medio;
    else hi = medio;
  }
  return (lo + hi) / 2;
}

export function intervaloCreible(k: number, n: number, nivel: number = NIVEL_CERTEZA): [number, number] {
  const cola = (1 - nivel) / 2;
  return [cuantilBeta(k, n, cola), cuantilBeta(k, n, 1 - cola)];
}

/** "claro" si el valor normal queda fuera del intervalo creíble de k/n. */
export function certeza(k: number, n: number, normal: number): Certeza {
  const [lo, hi] = intervaloCreible(k, n);
  return normal < lo || normal > hi ? "claro" : "vigilar";
}

/* ── Reglas (spec 2a §5) ───────────────────────────────────────────────── */

const ORDEN_TONO: Record<Tono, number> = { malo: 0, atencion: 1, bueno: 2 };

export function ordenarClaves(claves: Clave[]): Clave[] {
  return [...claves].sort((a, b) => ORDEN_TONO[a.tono] - ORDEN_TONO[b.tono] || a.prioridad - b.prioridad);
}

const esGol = (e: EventosRow) => e.tipo === "tiro" && e.resultado === "gol" && e.segundo != null;
const ordenTemporal = (a: EventosRow, b: EventosRow) => a.segundo! - b.segundo! || a.creado_en.localeCompare(b.creado_en);

function nombreDe(en: EntradaClaves, id: string | null): string {
  return nombreCorto(en.jugadores.find((j) => j.id === id)?.nombre);
}

function clavePerdidas(en: EntradaClaves): Clave | null {
  const desde = en.segundoAhora - VENTANA_CLAVES_SEG;
  const enVentana = (e: EventosRow) => e.segundo != null && e.segundo > desde && e.segundo <= en.segundoAhora;
  const perdidas = en.eventos.filter((e) => e.tipo === "perdida" && e.equipo_origen === "propio" && enVentana(e)).length;
  const posesiones = en.eventos.filter((e) => esCierrePosesion(e) === "propio" && enVentana(e)).length;
  const segundosVentana = Math.min(VENTANA_CLAVES_SEG, en.segundoAhora);
  const esperado = en.refRitmo * (segundosVentana / 3600) * en.refPctPerdidas;
  if (perdidas < MIN_PERDIDAS_CLAVE || perdidas < FACTOR_PERDIDAS_CLAVE * esperado) return null;
  const normal = esperado < MIN_ESPERADO_MOSTRADO ? "menos de 1" : String(Math.round(esperado));
  return {
    id: "perdidas",
    tono: "malo",
    categoria: "Balón",
    titular: "Demasiadas pérdidas",
    cifra: String(perdidas),
    cifraEtiqueta: `en ${Math.round(segundosVentana / 60)} min`,
    contexto: `Lo normal: ${normal} · bajar ritmo, valorar TM`,
    certeza: certeza(perdidas, posesiones, en.refPctPerdidas),
    prioridad: 2,
  };
}

function clavesRotacion(en: EntradaClaves): Clave[] {
  if (!en.intervalos) return [];
  const ahora = en.segundoAhora;
  const desde = ahora - VENTANA_CLAVES_SEG;
  const goles = en.eventos.filter(esGol);
  const cuenta = (a: number, b: number, incluirA: boolean) => {
    let gf = 0;
    let gc = 0;
    for (const g of goles) {
      const s = g.segundo!;
      if ((incluirA ? s >= a : s > a) && s <= b) {
        if (g.equipo_origen === "propio") gf++;
        else gc++;
      }
    }
    return { gf, gc };
  };
  const resultado: Clave[] = [];
  for (const id of en.enPistaAhora) {
    const jugador = en.jugadores.find((j) => j.id === id);
    if (!jugador || esPortero(jugador.puesto)) continue;
    const tramo = en.intervalos.get(id)?.find((i) => i.inicio < ahora && i.fin >= ahora);
    if (!tramo) continue;
    const seguidos = ahora - tramo.inicio;
    if (seguidos < MIN_SEG_SEGUIDOS_ROTACION) continue;
    const inicioVentana = Math.max(desde, tramo.inicio);
    const ventana = cuenta(inicioVentana, ahora, false);
    if (ventana.gf - ventana.gc > MAX_DIF_ROTACION) continue;
    const antes = cuenta(tramo.inicio, inicioVentana, true);
    resultado.push({
      id: `rotacion:${id}`,
      tono: "malo",
      categoria: "Rotación",
      titular: `${nombreCorto(jugador.nombre)}, ${Math.floor(seguidos / 60)} min seguidos`,
      cifra: marcador(ventana.gf, ventana.gc),
      cifraEtiqueta: `últimos ${VENTANA_CLAVES_SEG / 60}'`,
      contexto: `Antes iba ${marcador(antes.gf, antes.gc)} · valorar descanso`,
      certeza: certeza(ventana.gc, ventana.gf + ventana.gc, PROPORCION_NEUTRA),
      prioridad: 4,
    });
  }
  return resultado;
}

function claveZona(en: EntradaClaves): Clave | null {
  // Últimos N goles de juego del rival (sin 7 m); los que no tienen zona cuentan
  // en el denominador pero nunca en la cuenta de una zona.
  const ultimos = en.eventos
    .filter((e) => esGol(e) && e.equipo_origen === "rival" && !e.es_penalti)
    .sort((a, b) => ordenTemporal(b, a))
    .slice(0, N_ULTIMOS_GOLES_ZONA);
  const cuenta = new Map<number, number>();
  for (const g of ultimos) if (g.zona != null) cuenta.set(g.zona, (cuenta.get(g.zona) ?? 0) + 1);
  let mejor: number | null = null;
  for (const g of ultimos) if (g.zona != null && (mejor === null || cuenta.get(g.zona)! > cuenta.get(mejor)!)) mejor = g.zona;
  if (mejor === null || cuenta.get(mejor)! < MIN_GOLES_MISMA_ZONA) return null;
  const k = cuenta.get(mejor)!;
  const portero = nombreDe(en, ultimos.find((g) => g.zona === mejor)!.jugador_id);
  return {
    id: `zona:${mejor}`,
    tono: "atencion",
    categoria: "Portería",
    titular: `Nos buscan ${ZONA_EN_PALABRAS[mejor]}`,
    cifra: `${k}/${ultimos.length}`,
    cifraEtiqueta: "últimos goles",
    contexto: portero ? `Avisar a ${portero}` : "Avisar al portero",
    certeza: certeza(k, ultimos.length, en.repartoZonasRival[mejor] ?? REPARTO_ZONA_UNIFORME),
    prioridad: 2,
  };
}

function clavePortero(en: EntradaClaves): Clave | null {
  const p = en.porteros.filter((x) => x.tirosAPuerta > 0 && x.evitados >= MIN_EVITADOS_PORTERO).sort((a, b) => b.evitados - a.evitados)[0];
  if (!p) return null;
  const nombre = nombreDe(en, p.porteroId);
  return {
    id: `portero:${p.porteroId ?? "sin"}`,
    tono: "bueno",
    categoria: "Portería",
    titular: `${nombre || "El portero"} está parando de más`,
    cifra: conSigno(p.evitados),
    cifraEtiqueta: "goles",
    contexto: "Mantener",
    certeza: certeza(p.tirosAPuerta - p.goles, p.tirosAPuerta, 1 - p.psxg / p.tirosAPuerta),
    prioridad: 1,
  };
}

function clavesVia(en: EntradaClaves): Clave[] {
  const resultado: Clave[] = [];
  for (const via of VIAS) {
    const tiros = en.eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && tipoLanzamiento(e) === via);
    if (tiros.length < MIN_TIROS_VIA) continue;
    const goles = tiros.filter((e) => e.resultado === "gol").length;
    const normal = en.tasaPorTipo[via];
    const dif = goles / tiros.length - normal;
    // Comparado en puntos enteros de porcentaje para evitar errores de coma flotante.
    if (Math.round(Math.abs(dif) * 100) < Math.round(DIF_ACIERTO_VIA * 100)) continue;
    const bueno = dif > 0;
    resultado.push({
      id: `via:${via}`,
      tono: bueno ? "bueno" : "malo",
      categoria: "Ataque",
      titular: bueno ? VIA[via].funciona : VIA[via].noEntra,
      cifra: `${goles}/${tiros.length}`,
      cifraEtiqueta: VIA[via].nombre,
      contexto: `Normal ${deCadaDiez(normal)} de cada 10 · ${bueno ? VIA[via].masJuego : "cambiar de vía"}`,
      certeza: certeza(goles, tiros.length, normal),
      prioridad: bueno ? 2 : 5,
    });
  }
  return resultado;
}

function claveRacha(en: EntradaClaves): Clave | null {
  const parcial = en.parciales.at(-1);
  const ultimoGol = en.eventos.filter(esGol).sort(ordenTemporal).at(-1);
  if (!parcial || parcial.equipo !== "rival" || !ultimoGol || ultimoGol.equipo_origen !== "rival") return null;
  if (ultimoGol.segundo !== parcial.finSeg || en.tmRestantesPropios <= 0) return null;
  const { n, media } = en.efectoTmTemporada;
  const coletilla = n >= MIN_TM_EFECTO && redondear(media) >= 1 ?` · tras nuestros TM: ${conSigno(media)} de media` : "";
  return {
    id: "racha_rival",
    tono: "malo",
    categoria: "Racha",
    titular: "Parcial en contra",
    cifra: marcador(0, parcial.goles),
    cifraEtiqueta: "parcial",
    contexto: `Momento de TM${coletilla}`,
    certeza: "claro",
    prioridad: 1,
  };
}

function claveInferioridad(en: EntradaClaves): Clave | null {
  if (!en.numericas.disponible) return null;
  const { inferioridad: inf, igualdad: ig } = en.numericas.valor.porEstado;
  if (inf.segundos < MIN_SEG_INFERIORIDAD_CLAVE || inf.golesContra < 1 || ig.segundos < MIN_SEG_ESTADO_COSTE) return null;
  const porMinuto = (r: ResumenEstado) => (r.golesFavor - r.golesContra) / (r.segundos / 60);
  if (porMinuto(inf) > porMinuto(ig) - DIF_POR_MIN_INFERIORIDAD) return null;
  const golesIgualdad = ig.golesFavor + ig.golesContra;
  return {
    id: "inferioridad",
    tono: "malo",
    categoria: "Exclusiones",
    titular: "Sufrimos con uno menos",
    cifra: marcador(inf.golesFavor, inf.golesContra),
    cifraEtiqueta: "con uno menos",
    contexto: "Evitar faltas · ajustar defensa",
    certeza: certeza(inf.golesContra, inf.golesFavor + inf.golesContra, golesIgualdad > 0 ? ig.golesContra / golesIgualdad : PROPORCION_NEUTRA),
    prioridad: 3,
  };
}

function clavesDisciplina(en: EntradaClaves): Clave[] {
  const porJugador = new Map<string, number>();
  for (const e of en.eventos) {
    if (e.tipo === "exclusion" && e.equipo_origen === "propio" && e.jugador_id) porJugador.set(e.jugador_id, (porJugador.get(e.jugador_id) ?? 0) + 1);
  }
  const rojas = new Set(en.eventos.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "roja" && e.equipo_origen === "propio").map((e) => e.jugador_id));
  const resultado: Clave[] = [];
  for (const [id, n] of porJugador) {
    if (n !== EXCLUSIONES_AVISO || rojas.has(id)) continue;
    resultado.push({
      id: `disciplina:${id}`,
      tono: "atencion",
      categoria: "Disciplina",
      titular: `${nombreDe(en, id) || "Jugador"}, ${n} exclusiones`,
      cifra: String(n),
      cifraEtiqueta: "exclusiones",
      contexto: "Cuidado: la 3ª es descalificación",
      certeza: "claro",
      prioridad: 1,
    });
  }
  return resultado;
}

/** Claves accionables del momento, ordenadas por urgencia (máximo MAX_CLAVES). */
export function calcularClaves(entrada: EntradaClaves): Clave[] {
  const candidatas = [
    clavePerdidas(entrada),
    ...clavesRotacion(entrada),
    claveZona(entrada),
    clavePortero(entrada),
    ...clavesVia(entrada),
    claveRacha(entrada),
    claveInferioridad(entrada),
    ...clavesDisciplina(entrada),
  ].filter((c): c is Clave => c !== null);
  return ordenarClaves(candidatas).slice(0, MAX_CLAVES);
}
