import { describe, expect, it } from "vitest";
import { analizarPartido } from "./index";
import { SIN_FUERA_RIVAL } from "./posesiones";
import { ev, partidoFixture, tiro, toque } from "./fixtures";

describe("analizarPartido", () => {
  const partido = partidoFixture({
    id: "p1",
    fecha: "2026-11-10",
    estadisticas: { eventos: [toque("entra_pista", "a", null), toque("entra_pista", "po", null)] },
  });
  const eventos = [
    tiro("propio", "gol", { segundo: 60, jugador_id: "a", origen: "pivote", partido_id: "p1" }),
    tiro("propio", "parado", { segundo: 120, jugador_id: "a", origen: "pivote", partido_id: "p1" }),
    tiro("rival", "parado", { segundo: 180, jugador_id: "po", zona: 5, partido_id: "p1" }),
    tiro("rival", "gol", { segundo: 240, jugador_id: "po", zona: 1, partido_id: "p1" }),
    tiro("rival", "fuera", { segundo: 300, jugador_id: "po", partido_id: "p1" }),
    ev({ tipo: "perdida", resultado: null, equipo_origen: "propio", segundo: 360, partido_id: "p1" }),
  ];
  const contexto = { partidos: [partido], eventosPorPartido: new Map([["p1", eventos]]) };
  const a = analizarPartido(partido, eventos, contexto);

  it("calidad, posesiones y marcador coherentes", () => {
    expect(a.calidad.tieneSegundo).toBe(true);
    expect(a.posesiones.conteo).toMatchObject({ posesionesPropias: 3, posesionesRival: 3, golesFavor: 1, golesContra: 1 });
  });
  it("el partido analizado no entra en su propio modelo ni en sus referencias", () => {
    expect(a.referencias.eficienciaAtaque).toEqual({ valor: 0.55, n: 0, mezclada: true });
    expect(a.xg.porTipo.pivote.xg).toBeCloseTo(2 * 0.65);
  });
  it("invariante: referencia + Σ factores + residuo = diferencial real", () => {
    const d = a.factores;
    const suma = d.referencia + d.factores.reduce((s, f) => s + (f.goles.disponible ? f.goles.valor : 0), 0) + d.residuo;
    expect(suma).toBeCloseTo(d.real);
    expect(d.real).toBe(0);
  });
  it("genera un titular", () => {
    expect(a.titular.startsWith("Empatamos 1-1")).toBe(true);
  });
  it("+/− disponible con pista y segundo", () => {
    expect(a.pista.disponible).toBe(true);
  });
});

describe("analizarPartido con más partidos en el contexto", () => {
  const p1 = partidoFixture({ id: "p1", fecha: "2026-11-10" });
  const eventosP1 = [
    tiro("propio", "gol", { segundo: 60, jugador_id: "a", origen: "pivote", partido_id: "p1" }),
    tiro("propio", "parado", { segundo: 120, jugador_id: "a", origen: "pivote", partido_id: "p1" }),
    tiro("rival", "gol", { segundo: 240, jugador_id: "po", zona: 1, partido_id: "p1" }),
  ];
  // p2: igualdad 3480 s (0-600 y 720-3600) con 2 GF de pivote (100, 200) → tasa 2/3480 por s.
  // Inferioridad 600-720 (120 s): 1 GC (610). Superioridad 0 s.
  // Netos sobre igualdad p2 = (0 − 1) − (2/3480)·120 = −1 − 240/3480 ≈ −1.0689655.
  const p2 = partidoFixture({ id: "p2", fecha: "2026-11-11" });
  const eventosP2 = [
    tiro("propio", "gol", { segundo: 100, origen: "pivote", partido_id: "p2" }),
    tiro("propio", "gol", { segundo: 200, origen: "pivote", partido_id: "p2" }),
    ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", segundo: 600, partido_id: "p2" }),
    tiro("rival", "gol", { segundo: 610, zona: 5, partido_id: "p2" }),
  ];
  // p1 aparece dos veces en el contexto: ninguna de las dos copias debe colarse.
  const contexto = { partidos: [p1, p2, p1], eventosPorPartido: new Map([["p1", eventosP1], ["p2", eventosP2]]) };
  const a = analizarPartido(p1, eventosP1, contexto);

  it("el modelo de xG usa los tiros de p2 (y no los de p1, aunque esté duplicado)", () => {
    // pivote: (2 goles + 20·0.65) / (2 tiros + 20) = 15/22, distinto del prior 0.65.
    // Si p1 se colara: (2 + 1 + 13) / (2 + 2 + 20) = 16/24.
    expect(a.modelos.xg.pivote).toBeCloseTo(15 / 22, 10);
    expect(a.xg.porTipo.pivote.xg).toBeCloseTo(2 * (15 / 22), 10);
  });
  it("factor numéricas = netos del partido − referencia de temporada (mezclada)", () => {
    // Referencia: n = 1 → (1·(−1 − 240/3480) + 3·0) / 4 ≈ −0.2672414.
    const netoP2 = -1 - 240 / 3480;
    expect(a.referencias.golesNetosNumericas.n).toBe(1);
    expect(a.referencias.golesNetosNumericas.valor).toBeCloseTo(netoP2 / 4, 10);
    // p1 sin exclusiones: 0 s en inferioridad/superioridad → netos 0. Factor = 0 − netoP2/4 ≈ +0.2672414.
    const f = a.factores.factores.find((x) => x.clave === "numericas")!;
    expect(f.goles.disponible).toBe(true);
    if (f.goles.disponible) expect(f.goles.valor).toBeCloseTo(-netoP2 / 4, 10);
  });
});

describe("referencia de diferencial de goles", () => {
  it("solo cuenta los partidos con marcador en vivo (algún gol registrado)", () => {
    const p1 = partidoFixture({ id: "p1" });
    const p2 = partidoFixture({ id: "p2" });
    const p3 = partidoFixture({ id: "p3" });
    const evP2 = [tiro("propio", "gol", { segundo: 10, partido_id: "p2" }), tiro("propio", "gol", { segundo: 20, partido_id: "p2" })];
    // p3: solo una pérdida, sin goles → no cuenta como diferencial 0.
    const evP3 = [ev({ tipo: "perdida", resultado: null, equipo_origen: "propio", segundo: 30, partido_id: "p3" })];
    const evP1 = [tiro("propio", "gol", { segundo: 5 })];
    const a = analizarPartido(p1, evP1, { partidos: [p1, p2, p3], eventosPorPartido: new Map([["p1", evP1], ["p2", evP2], ["p3", evP3]]) });
    // Solo p2 (+2): (1·2 + 3·0) / 4 = 0.5.
    expect(a.referencias.diferencialGoles).toEqual({ valor: 0.5, n: 1, mezclada: true });
  });
});

describe("disponibilidad según la calidad de datos", () => {
  it("partido antiguo sin tiros rival fuera: con/sin no disponible para nadie", () => {
    const p = partidoFixture({
      id: "old",
      fecha: "2026-10-01",
      estadisticas: { eventos: [toque("entra_pista", "a", null), toque("entra_pista", "po", null)] },
    });
    const evs = Array.from({ length: 30 }, (_, i) =>
      tiro(i % 2 ? "rival" : "propio", i % 3 ? "parado" : "gol", { segundo: 60 + i * 60, jugador_id: i % 2 ? "po" : "a", partido_id: "old" }),
    );
    const a = analizarPartido(p, evs, { partidos: [p], eventosPorPartido: new Map([["old", evs]]) });
    expect(a.calidad.tieneTirosRivalFuera).toBe(false);
    expect(a.pista.disponible).toBe(true);
    if (!a.pista.disponible) return;
    expect(a.pista.valor.conSin.size).toBe(2);
    for (const m of a.pista.valor.conSin.values()) {
      expect(m).toEqual({ disponible: false, motivo: SIN_FUERA_RIVAL });
    }
  });
  it("sin segundo exacto: parciales, sequías y tiempos muertos no disponibles", () => {
    const p = partidoFixture({ id: "ns" });
    const evs = [tiro("propio", "gol", { minuto: 3, partido_id: "ns" }), tiro("rival", "gol", { minuto: 40, partido_id: "ns" })];
    const a = analizarPartido(p, evs, { partidos: [p], eventosPorPartido: new Map([["ns", evs]]) });
    const motivo = "Este partido no tiene el segundo exacto de cada acción";
    expect(a.parciales).toEqual({ disponible: false, motivo });
    expect(a.sequias).toEqual({ disponible: false, motivo });
    expect(a.tiemposMuertos).toEqual({ disponible: false, motivo });
  });
  it("partido antiguo con segundo pero sin tiempos muertos registrados: solo los tiempos muertos faltan", () => {
    const p = partidoFixture({ id: "tm", fecha: "2026-10-01" });
    const evs = [tiro("propio", "gol", { segundo: 10, partido_id: "tm" }), tiro("rival", "gol", { segundo: 900, partido_id: "tm" })];
    const a = analizarPartido(p, evs, { partidos: [p], eventosPorPartido: new Map([["tm", evs]]) });
    expect(a.parciales.disponible).toBe(true);
    expect(a.sequias.disponible).toBe(true);
    expect(a.tiemposMuertos).toEqual({ disponible: false, motivo: "En este partido no se registraban los tiempos muertos" });
  });
});

describe("analizarPartido con hastaSegundo (partido en curso)", () => {
  const otro = partidoFixture({ id: "p0", fecha: "2026-11-01" });
  const eventosOtro = [60, 120, 180].map((s) => tiro("propio", "gol", { segundo: s, partido_id: "p0" }));
  const vivo = partidoFixture({ id: "pv", fecha: "2026-11-12" });
  const eventosVivo = [
    tiro("propio", "gol", { segundo: 100, partido_id: "pv" }),
    ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", segundo: 1700, partido_id: "pv" }),
  ];
  const contexto = { partidos: [otro, vivo], eventosPorPartido: new Map([["p0", eventosOtro], ["pv", eventosVivo]]) };

  it("escala a la parte jugada las referencias de partido completo (y no toca las devueltas)", () => {
    const completo = analizarPartido(vivo, eventosVivo, contexto);
    const enCurso = analizarPartido(vivo, eventosVivo, contexto, { hastaSegundo: 1800 });
    expect(completo.factores.referencia).toBeCloseTo(0.75); // (1·3 + 3·0) / 4
    expect(enCurso.factores.referencia).toBeCloseTo(0.375);
    expect(enCurso.referencias.diferencialGoles).toEqual(completo.referencias.diferencialGoles);
  });
  it("las situaciones numéricas solo cuentan el tiempo jugado", () => {
    const enCurso = analizarPartido(vivo, eventosVivo, contexto, { hastaSegundo: 1800 });
    expect(enCurso.numericas.disponible).toBe(true);
    if (!enCurso.numericas.disponible) return;
    expect(enCurso.numericas.valor.porEstado.inferioridad.segundos).toBe(100);
    expect(enCurso.numericas.valor.porEstado.igualdad.segundos).toBe(1700);
  });
  it("sin opciones se comporta como en la fase 1", () => {
    const completo = analizarPartido(vivo, eventosVivo, contexto);
    expect(completo.numericas.disponible && completo.numericas.valor.porEstado.igualdad.segundos).toBe(3480);
  });
});

describe("analizarPartido con hastaSegundo: ritmo, bordes e invariante", () => {
  const otro = partidoFixture({ id: "p0", fecha: "2026-11-01" });
  const eventosOtro = [60, 120, 180].map((s) => tiro("propio", "gol", { segundo: s, partido_id: "p0" }));
  const rt = partidoFixture({ id: "rt", fecha: "2026-11-14" });
  // 5 posesiones propias (tiros) y 5 del rival (tiros, uno fuera para tener tiros rival fuera).
  const eventosRt = [
    tiro("propio", "gol", { segundo: 100, partido_id: "rt" }),
    tiro("rival", "parado", { segundo: 200, partido_id: "rt" }),
    tiro("propio", "parado", { segundo: 300, partido_id: "rt" }),
    tiro("rival", "fuera", { segundo: 400, partido_id: "rt" }),
    tiro("propio", "gol", { segundo: 500, partido_id: "rt" }),
    tiro("rival", "gol", { segundo: 600, partido_id: "rt" }),
    tiro("propio", "parado", { segundo: 700, partido_id: "rt" }),
    tiro("rival", "parado", { segundo: 800, partido_id: "rt" }),
    tiro("propio", "parado", { segundo: 900, partido_id: "rt" }),
    tiro("rival", "parado", { segundo: 1000, partido_id: "rt" }),
  ];
  const contexto = { partidos: [otro, rt], eventosPorPartido: new Map([["p0", eventosOtro], ["rt", eventosRt]]) };

  it("ritmo sobre lo jugado: con 5 posesiones por equipo en 1800 s es 2·5 = 10 (no la mitad)", () => {
    const enCurso = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 1800 });
    expect(enCurso.posesiones.ritmo.disponible && enCurso.posesiones.ritmo.valor).toBeCloseTo(10, 10);
    // Sin opciones, la misma posesión en 60 min de partido: 5.
    const completo = analizarPartido(rt, eventosRt, contexto);
    expect(completo.posesiones.ritmo.disponible && completo.posesiones.ritmo.valor).toBeCloseTo(5, 10);
  });
  it("hastaSegundo = 0: ritmo no disponible con motivo propio", () => {
    const a = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 0 });
    expect(a.posesiones.ritmo).toEqual({ disponible: false, motivo: "Aún no se ha jugado tiempo" });
  });
  it("hastaSegundo = 0: escala 0, sin NaN en factores ni en numericas", () => {
    const a = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 0 });
    expect(a.factores.referencia).toBeCloseTo(0, 10);
    expect(JSON.stringify(a.factores)).not.toContain("NaN");
    expect(JSON.stringify(a.numericas)).not.toContain("NaN");
    expect(Number.isFinite(a.factores.real)).toBe(true);
  });
  it("hastaSegundo negativo se comporta como 0", () => {
    const cero = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 0 });
    const negativo = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: -500 });
    expect(negativo.factores).toEqual(cero.factores);
    expect(negativo.numericas).toEqual(cero.numericas);
    expect(negativo.posesiones.ritmo).toEqual(cero.posesiones.ritmo);
  });
  it("hastaSegundo más allá de la duración: idéntico a sin opciones", () => {
    const completo = analizarPartido(rt, eventosRt, contexto);
    const pasado = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 99999 });
    expect(pasado.factores).toEqual(completo.factores);
    expect(pasado.numericas).toEqual(completo.numericas);
    expect(pasado.posesiones).toEqual(completo.posesiones);
  });
  it("invariante con hastaSegundo = 1800: referencia + Σ factores + residuo = real", () => {
    const d = analizarPartido(rt, eventosRt, contexto, { hastaSegundo: 1800 }).factores;
    const suma = d.referencia + d.factores.reduce((s, f) => s + (f.goles.disponible ? f.goles.valor : 0), 0) + d.residuo;
    expect(suma).toBeCloseTo(d.real, 10);
  });
});
