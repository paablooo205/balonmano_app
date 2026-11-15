/** Panel de un jugador en la ficha: cómo rindió (no solo dónde tira). Compone
 * lo que ya calcula la ficha para ese jugador y lo compara con SU normal de
 * la temporada. Pura; la redacción, aquí mismo y sin decimales. */
import { normalizarEventos } from "@/lib/partidoStats";
import type { EventosRow, PartidosRow } from "@/types/database";
import type { Certeza } from "./claves";
import type { Consecuencia } from "./consecuencias";
import type { AnalisisFicha } from "./ficha";
import { aPuertaJuego, mapa, type FilaImpacto, type MapaPorteria } from "./fichaDetalle";
import type { ContextoTemporada } from "./index";
import type { Sancion } from "./marcador";
import type { ConSin } from "./pista";
import type { TiempoJugado } from "./tiempo";
import { comparacion, deCadaDiez, redondear, VIA_FICHA, type TonoComparacion, type ViaAtaque } from "./textos";
import { disponible, noDisponible, type Metrica } from "./tipos";
import { estimarTasa, golesEvitados, tipoLanzamiento } from "./xg";

/** Peso (en tiros) de la referencia del equipo al estimar el acierto de un jugador por zona. */
const K_ZONA_JUGADOR = 6;
const PARTIDOS_TENDENCIA = 5;

export type ClaveSaldo = "tiro" | "robos" | "perdidas" | "fallos" | "porteria";
/** Una vía de tiro: `normal` es lo que suele marcar ÉL con ese tipo de tiro
 * (el mismo listón que su saldo); sin historial, lo del equipo. */
export type ViaJugador = { via: ViaAtaque | "7m"; goles: number; tiros: number; normal: number; conHistorial: boolean; tono: TonoComparacion };
export type PuntoTendencia = { partidoId: string; rival: string; fecha: string; goles: number; tiros: number; evitados: number | null; actual: boolean };

export type AnalisisJugador = {
  jugadorId: string;
  esPortero: boolean;
  fila: FilaImpacto;
  /** Tiempo jugado (mm:ss y por partes) o por qué no se sabe. */
  tiempo: Metrica<TiempoJugado>;
  /** Desglose del saldo en goles enteros (suma = redondear(fila.impacto)). */
  saldo: { clave: ClaveSaldo; goles: number }[];
  tiro: {
    goles: number;
    tiros: number;
    normal: number | null;
    tono: TonoComparacion;
    certeza: Certeza | null;
    vias: ViaJugador[];
    /** Goles − lo que suele marcar con esos tiros: la misma cifra (entera) que la fila "Su tiro" del saldo. */
    golesMasQueSuele: number;
    /** ¿Tiene tiros en otros partidos? Si no, se compara con lo del equipo. */
    conHistorial: boolean;
    zonas: MapaPorteria;
    siete: { goles: number; tiros: number } | null;
  };
  balon: { perdidas: Consecuencia[]; robos: Consecuencia[]; fallosContra: Consecuencia[] };
  pista: Metrica<{ favor: number; contra: number; masMenos: number; conSin: Metrica<ConSin> }>;
  sanciones: Sancion[];
  tendencia: PuntoTendencia[];
  portero: null | { paradas: number; tirosAPuerta: number; evitados: number; sieteParados: number; sieteRecibidos: number; zonas: MapaPorteria };
};

/** Reparte filas con decimales en goles enteros que suman el total
 * redondeado (método del resto mayor). Una fila sin acciones o exactamente 0
 * es siempre 0 y no recibe resto. */
export function repartirSaldo(filas: { clave: ClaveSaldo; valor: number; acciones: number }[]): { clave: ClaveSaldo; goles: number }[] {
  const total = redondear(filas.reduce((s, f) => s + f.valor, 0));
  const elegible = (f: (typeof filas)[number]) => f.acciones > 0 && f.valor !== 0;
  const base = filas.map((f) => (elegible(f) ? Math.floor(f.valor) : 0));
  let falta = total - base.reduce((s, b) => s + b, 0);
  const orden = filas
    .map((f, i) => ({ i, resto: f.valor - base[i] }))
    .filter(({ i }) => elegible(filas[i]))
    .sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of orden) {
    if (falta <= 0) break;
    base[i]++;
    falta--;
  }
  // Por si una fila no elegible no fuera exactamente 0: se quita de los restos menores.
  for (const { i } of [...orden].reverse()) {
    if (falta >= 0) break;
    base[i]--;
    falta++;
  }
  return filas.map((f, i) => ({ clave: f.clave, goles: base[i] === 0 ? 0 : base[i] }));
}

export function analizarJugador(
  f: AnalisisFicha,
  jugadorId: string,
  partido: PartidosRow,
  eventosPartido: EventosRow[],
  contexto: ContextoTemporada,
): AnalisisJugador | null {
  const fila = f.jugadores.find((j) => j.jugadorId === jugadorId);
  if (!fila) return null;
  const eventos = normalizarEventos(eventosPartido);
  const suyo = (e: EventosRow) => e.jugador_id === jugadorId;
  const otros = contexto.partidos.filter((p) => p.id !== partido.id);
  const eventosOtros = otros.flatMap((p) => normalizarEventos(contexto.eventosPorPartido.get(p.id) ?? []));
  const m = f.modelos;

  // ── Tiro: por vía (frente a lo que suele entrar desde ahí), goles − xG, zonas y 7 m.
  const tiros = eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && suyo(e));
  const porVia = new Map<ViaAtaque | "7m", EventosRow[]>();
  for (const e of tiros) {
    const v = tipoLanzamiento(e);
    if (v === "desconocido") continue;
    porVia.set(v, [...(porVia.get(v) ?? []), e]);
  }
  const vias: ViaJugador[] = [...porVia].map(([via, es]) => {
    const goles = es.filter((e) => e.resultado === "gol").length;
    const { normal, conHistorial } = fila.esperadoPorVia[via] ?? { normal: m.xg[via], conHistorial: false };
    return { via, goles, tiros: es.length, normal, conHistorial, tono: comparacion(deCadaDiez(goles / es.length), deCadaDiez(normal), true).tono };
  });
  const otrosSuyos = eventosOtros.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && suyo(e) && aPuertaJuego(e));
  const zonas = mapa(
    tiros.filter(aPuertaJuego),
    (e) => e.resultado === "gol",
    (z) => {
      const en = otrosSuyos.filter((e) => e.zona === z);
      return estimarTasa(en.filter((e) => e.resultado === "gol").length, en.length, m.psxgPropio.porZona[z], K_ZONA_JUGADOR);
    },
  );
  const siete = tiros.filter((e) => e.es_penalti);

  // ── Portero: paradas por zona frente a lo esperado por dónde le tiraron.
  const porteroFila = fila.portero;
  const portero = porteroFila
    ? {
        paradas: porteroFila.paradas,
        tirosAPuerta: porteroFila.tirosAPuerta,
        evitados: porteroFila.evitados,
        sieteParados: porteroFila.sieteParados,
        sieteRecibidos: porteroFila.sieteRecibidos,
        zonas: mapa(
          eventos.filter((e) => e.equipo_origen === "rival" && suyo(e) && aPuertaJuego(e)),
          (e) => e.resultado === "parado",
          (z) => 1 - m.psxgRival.porZona[z],
        ),
      }
    : null;

  // ── Saldo, el mismo que su tarjeta, desglosado en goles enteros que suman
  // lo mismo que la tarjeta (resto mayor). La frase del tiro usa su fila.
  const normalTiro = fila.normalAcierto;
  const saldo: AnalisisJugador["saldo"] = porteroFila
    ? [{ clave: "porteria", goles: redondear(porteroFila.evitados) }]
    : repartirSaldo([
        { clave: "tiro", valor: fila.saldo.tiro, acciones: fila.tiros },
        ...(
          [
            ["robos", fila.saldo.robos, fila.robos],
            ["perdidas", fila.saldo.perdidas, fila.perdidas],
            ["fallos", fila.saldo.fallos, fila.trasFallos?.total ?? 0],
          ] as const
        ).flatMap(([clave, valor, acciones]) => (valor == null ? [] : [{ clave, valor, acciones }])),
      ]);
  const golesMasQueSuele = saldo.find((x) => x.clave === "tiro")?.goles ?? 0;
  // El tono del bloque de tiro sale de esa misma cifra: frase y chip no se contradicen.
  const tonoTiro: TonoComparacion = golesMasQueSuele > 0 ? "bueno" : golesMasQueSuele < 0 ? "malo" : "igual";

  // ── Balón: sus acciones con su consecuencia.
  const c = f.consecuencias.disponible ? f.consecuencias.valor : null;
  const deEl = (xs: Consecuencia[] | undefined) => (xs ?? []).filter((x) => x.jugadorId === jugadorId);
  const balon = {
    perdidas: deEl(c?.perdidas.acciones),
    robos: deEl(c?.robos.acciones),
    fallosContra: deEl(c?.fallos.acciones).filter((x) => x.contra),
  };

  // ── En pista.
  const pm = f.pista.disponible ? f.pista.valor.plusMinus.find((p) => p.jugadorId === jugadorId) : undefined;
  const pista: AnalisisJugador["pista"] = !f.pista.disponible
    ? noDisponible(f.pista.motivo)
    : !pm
      ? noDisponible("No consta en pista en este partido")
      : disponible({
          favor: pm.golesFavor,
          contra: pm.golesContra,
          masMenos: pm.masMenos,
          conSin: f.pista.valor.conSin.get(jugadorId) ?? noDisponible("Sin datos de pista suficientes"),
        });

  // ── Tendencia: sus últimos partidos (hasta este) en goles/tiros o goles evitados.
  const anteriores = otros
    .filter((p) => p.fecha <= partido.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((p) => {
      const es = normalizarEventos(contexto.eventosPorPartido.get(p.id) ?? []);
      const t = es.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio" && suyo(e));
      // Ojo (fuga leve, aceptada): m.psxgRival se ajusta con todos los partidos
      // menos el de hoy, así que incluye ESTE partido anterior; sus goles
      // evitados salen algo más cerca de 0 que con un modelo sin él. Solo afecta
      // a las barras de tendencia, no al saldo de hoy.
      const ev = porteroFila ? golesEvitados(es, m.psxgRival).find((x) => x.porteroId === jugadorId) : undefined;
      return {
        partidoId: p.id,
        rival: p.rival,
        fecha: p.fecha,
        goles: t.filter((e) => e.resultado === "gol").length,
        tiros: t.length,
        evitados: ev && ev.tirosAPuerta > 0 ? ev.evitados : null,
        actual: false,
        participa: t.length > 0 || es.some(suyo),
      };
    })
    .filter((p) => p.participa)
    .slice(-PARTIDOS_TENDENCIA)
    .map((p): PuntoTendencia => ({ partidoId: p.partidoId, rival: p.rival, fecha: p.fecha, goles: p.goles, tiros: p.tiros, evitados: p.evitados, actual: false }));
  const tendencia: PuntoTendencia[] = [
    ...anteriores,
    { partidoId: partido.id, rival: partido.rival, fecha: partido.fecha, goles: fila.goles, tiros: fila.tiros, evitados: porteroFila ? porteroFila.evitados : null, actual: true },
  ];

  return {
    jugadorId,
    esPortero: !!porteroFila,
    fila,
    tiempo: !f.tiempos.disponible ? f.tiempos : (() => {
      const t = f.tiempos.valor.get(jugadorId);
      return t ? disponible(t) : noDisponible<TiempoJugado>("No consta en pista en este partido");
    })(),
    saldo,
    tiro: {
      goles: fila.goles,
      tiros: fila.tiros,
      normal: normalTiro,
      tono: tonoTiro,
      certeza: tonoTiro !== "igual" && tonoTiro === fila.tono ? fila.certeza : null,
      vias,
      golesMasQueSuele,
      conHistorial: fila.conHistorial,
      zonas,
      siete: siete.length > 0 ? { goles: siete.filter((e) => e.resultado === "gol").length, tiros: siete.length } : null,
    },
    balon,
    pista,
    sanciones: f.sanciones.sanciones.filter((s) => s.equipo === "propio" && s.jugadorId === jugadorId),
    tendencia,
    portero,
  };
}

/* ── Redacción ─────────────────────────────────────────────────────────── */

const ORDINAL = ["", "Primer", "Segundo", "Tercer", "Cuarto", "Quinto", "Sexto"];
const goles = (n: number) => `${n} ${n === 1 ? "gol" : "goles"}`;

/** Racha al final de la tendencia: "Tercer partido seguido por encima de su normal". */
export function fraseTendencia(t: PuntoTendencia[], normal: number | null, portero: boolean): string | null {
  const arriba = (p: PuntoTendencia): boolean | null => {
    if (portero) return p.evitados == null ? null : redondear(p.evitados) > 0 ? true : redondear(p.evitados) < 0 ? false : null;
    if (normal == null || p.tiros < 2) return null;
    const tono = comparacion(deCadaDiez(p.goles / p.tiros), deCadaDiez(normal), true).tono;
    return tono === "bueno" ? true : tono === "malo" ? false : null;
  };
  const ultimo = arriba(t[t.length - 1]);
  if (ultimo == null) return portero ? "Hoy, en lo esperado por dónde le tiraron" : normal == null ? null : "Hoy, en su línea de siempre";
  let k = 0;
  for (let i = t.length - 1; i >= 0 && arriba(t[i]) === ultimo; i--) k++;
  const que = portero ? (ultimo ? "parando más de lo esperado" : "encajando más de lo esperado") : ultimo ? "por encima de su normal en tiro" : "por debajo de su normal en tiro";
  return k >= 2 ? `${ORDINAL[Math.min(k, 6)]} partido seguido ${que}` : `Hoy, ${que}`;
}

/** Titular del panel: lo mejor o peor de su tiro y lo que costaron/dieron sus balones. */
export function titularJugador(j: AnalisisJugador): string {
  const partes: string[] = [];
  if (j.portero) {
    const r = redondear(j.portero.evitados);
    partes.push(r > 0 ? `Paró ${goles(r)} más de lo esperado` : r < 0 ? `Encajó ${goles(-r)} más de lo esperado` : "Paró lo esperado por dónde le tiraron");
    const tras = j.fila.portero?.trasParadas;
    if (tras && tras.gol > 0) partes.push(`de sus paradas salieron ${goles(tras.gol)} nuestros`);
  } else {
    const { goles: g, tiros: t, tono } = j.tiro;
    if (t > 0) {
      const anteriores = j.tendencia.filter((p) => !p.actual && p.tiros > 0);
      const mejor = t >= 3 && anteriores.length > 0 && anteriores.every((p) => p.goles / p.tiros < g / t) && tono === "bueno";
      partes.push(
        mejor
          ? `Su mejor partido en tiro: ${g} de ${t}`
          : tono === "bueno"
            ? `Por encima de lo suyo en tiro: ${g} de ${t}`
            : tono === "malo"
              ? `Por debajo de lo suyo en tiro: ${g} de ${t}`
              : `${g} de ${t} en tiro, como suele`,
      );
    }
    const p = j.fila.trasPerdidas;
    const r = j.fila.trasRobos;
    if (p && p.gol > 0) {
      const contra = p.contra === p.gol ? " a la contra" : "";
      partes.push(`sus ${j.fila.perdidas} ${j.fila.perdidas === 1 ? "pérdida costó" : "pérdidas costaron"} ${goles(p.gol)}${contra}`);
    } else if (r && r.gol > 0) partes.push(`sus robos dieron ${goles(r.gol)}`);
    if (partes.length === 0) partes.push("Partido discreto: sin tiros ni balones que movieran el marcador");
  }
  const t = partes.join("; ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "Con él en pista ganábamos 2 de cada 10 ataques más que ellos; sin él, 1 menos". */
export function fraseConSin(c: ConSin): string {
  const f = (d: number) => {
    const n = deCadaDiez(Math.abs(d));
    const g = n === 1 ? "gol" : "goles";
    return n === 0 ? "igualados" : d > 0 ? `${n} ${g} más que ellos cada 10 ataques` : `${n} ${g} menos que ellos cada 10 ataques`;
  };
  return `Con él en pista, ${f(c.con)}; sin él, ${f(c.sin)}`;
}

export const ETIQUETA_SALDO: Record<ClaveSaldo, string> = {
  tiro: "Su tiro",
  robos: "Sus robos (frente a lo normal)",
  perdidas: "Sus pérdidas (frente a lo normal)",
  fallos: "Contras tras sus fallos (más de lo normal)",
  porteria: "Sus paradas",
};

/** Goles − lo que suele marcar con esos tiros (ya entero: la cifra de su fila
 * del saldo), en tercera persona. Sin historial, lo que suele marcar el equipo. */
export function textoAciertoJugador(golesMasQueSuele: number, conHistorial: boolean): string {
  const r = redondear(golesMasQueSuele);
  const liston = conHistorial ? "lo que suele" : "lo que suele marcar el equipo";
  if (r > 0) return `Marcó ${goles(r)} más de ${liston} con esos tiros`;
  if (r < 0) return `Marcó ${goles(-r)} menos de ${liston} con esos tiros`;
  return `Marcó ${liston} con esos tiros`;
}

export const nombreVia = (v: ViaAtaque | "7m") => (v === "7m" ? "7 metros" : VIA_FICHA[v].nombre);
