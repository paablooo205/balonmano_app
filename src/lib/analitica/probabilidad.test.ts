import { describe, expect, it } from "vitest";
import { ev, tiro } from "./fixtures";
import { calcularProbabilidad, elegirMomentoClave, estadoEnSegundo, mulberry32, muestraBeta, muestraBinomial, probabilidadEn, semillaDe, type ParametrosProbabilidad } from "./probabilidad";
import { parciales, type Parcial } from "./rachas";

const params: ParametrosProbabilidad = { duracionTotalSeg: 3600, refAtaque: 0.55, refDefensa: 0.55, refRitmo: 55 };

describe("probabilidadEn", () => {
  it("+10 a falta de un minuto: prácticamente ganado", () => {
    const r = probabilidadEn({ t: 3540, gf: 30, gc: 20, pp: 55, pr: 55, exclusiones: [] }, params, 5000, mulberry32(1));
    expect(r.pGanar).toBeGreaterThan(0.99);
  });
  it("0-0 en el minuto 0 con equipos iguales: simétrico", () => {
    const r = probabilidadEn({ t: 0, gf: 0, gc: 0, pp: 0, pr: 0, exclusiones: [] }, params, 20000, mulberry32(semillaDe("p1")));
    const pPerder = 1 - r.pGanar - r.pEmpate;
    expect(r.pGanar).toBeGreaterThan(0.4);
    expect(Math.abs(r.pGanar - pPerder)).toBeLessThan(0.03);
  });
  it("una exclusión nuestra en curso baja la probabilidad", () => {
    const base = { t: 3480, gf: 20, gc: 20, pp: 50, pr: 50 };
    const sin = probabilidadEn({ ...base, exclusiones: [] }, params, 20000, mulberry32(7));
    const con = probabilidadEn({ ...base, exclusiones: [{ equipo: "propio", inicio: 3470, fin: 3590 }] }, params, 20000, mulberry32(7));
    expect(con.pGanar).toBeLessThan(sin.pGanar - 0.03);
  });
  it("una exclusión que aún no ha ocurrido en t no cuenta", () => {
    const base = { t: 3480, gf: 20, gc: 20, pp: 50, pr: 50 };
    const sin = probabilidadEn({ ...base, exclusiones: [] }, params, 5000, mulberry32(7));
    const futura = probabilidadEn({ ...base, exclusiones: [{ equipo: "propio", inicio: 3500, fin: 3600 }] }, params, 5000, mulberry32(7));
    expect(futura).toEqual(sin);
  });
  it("misma semilla, mismo resultado", () => {
    const e = { t: 1200, gf: 10, gc: 9, pp: 20, pr: 20, exclusiones: [] };
    expect(probabilidadEn(e, params, 3000, mulberry32(42))).toEqual(probabilidadEn(e, params, 3000, mulberry32(42)));
  });
  it("partido terminado: el marcador decide", () => {
    expect(probabilidadEn({ t: 3600, gf: 25, gc: 24, pp: 50, pr: 50, exclusiones: [] }, params, 100, mulberry32(1))).toEqual({ pGanar: 1, pEmpate: 0 });
    expect(probabilidadEn({ t: 3600, gf: 24, gc: 24, pp: 50, pr: 50, exclusiones: [] }, params, 100, mulberry32(1))).toEqual({ pGanar: 0, pEmpate: 1 });
  });
});

describe("estadoEnSegundo", () => {
  it("solo cuenta lo ocurrido hasta t (incluido)", () => {
    const eventos = [tiro("propio", "gol", { segundo: 60 }), tiro("rival", "parado", { segundo: 120 }), tiro("rival", "gol", { segundo: 121 })];
    expect(estadoEnSegundo(eventos, 120, [])).toMatchObject({ t: 120, gf: 1, gc: 0, pp: 1, pr: 1 });
  });
});

describe("calcularProbabilidad", () => {
  it("serie: un punto por minuto antes de ahora + el punto actual", () => {
    const eventos = [
      tiro("propio", "gol", { segundo: 100 }),
      tiro("propio", "gol", { segundo: 200 }),
      tiro("rival", "gol", { segundo: 300 }),
      ev({ tipo: "perdida", resultado: null, equipo_origen: "propio", segundo: 400 }),
    ];
    const r = calcularProbabilidad({ partidoId: "p1", eventos, segundoAhora: 605, params, exclusiones: [], parciales: [] });
    expect(r.serie).toHaveLength(12);
    expect(r.serie[0]).toMatchObject({ minuto: 0, segundo: 0 });
    expect(r.serie.at(-1)).toMatchObject({ segundo: 605, pGanar: r.pGanar });
  });

  // 20-20 hasta el minuto 55 (el último gol antes del parcial es nuestro, en
  // el 1200) y un 0-4 del rival en el 56 tras una exclusión nuestra.
  const eventosRemontada = [
    ...Array.from({ length: 20 }, (_, i) => tiro("rival", "gol", { segundo: 60 * (i + 1) - 30 })),
    ...Array.from({ length: 20 }, (_, i) => tiro("propio", "gol", { segundo: 60 * (i + 1) })),
    ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", segundo: 3305 }),
    ...[3310, 3320, 3330, 3340].map((s) => tiro("rival", "gol", { segundo: s })),
  ];
  const resultadoRemontada = calcularProbabilidad({
    partidoId: "p1",
    eventos: eventosRemontada,
    segundoAhora: 3400,
    params,
    exclusiones: [{ equipo: "propio", inicio: 3305, fin: 3425 }],
    parciales: parciales(eventosRemontada, [], 30),
  });

  it("momento clave: el 0-4 del minuto 56 tras nuestra exclusión", () => {
    // Con la ventana de 3 puntos el mayor salto termina en el punto actual
    // (3400, min. 57), cuyo tramo (3240, 3400] contiene todo el 0-4.
    const m = resultadoRemontada.momentoClave;
    expect(m).not.toBeNull();
    expect(m!.minuto).toBe(57);
    expect(m!.segundo).toBe(3400);
    expect(m!.delta).toBeLessThan(-0.15);
    expect(m!.causa).toMatchObject({ tipo: "parcial", equipo: "rival", goles: 4, contexto: { tipo: "exclusion", equipo: "propio" } });
  });
  it("causa: con dos parciales opuestos en el tramo, gana el del equipo que hace caer la probabilidad", () => {
    const opuestos: Parcial[] = [
      { equipo: "rival", goles: 4, inicioSeg: 3300, finSeg: 3360, contexto: [{ tipo: "exclusion", equipo: "propio", segundo: 3305 }] },
      { equipo: "propio", goles: 5, inicioSeg: 3300, finSeg: 3360, contexto: [] },
    ];
    const r = calcularProbabilidad({
      partidoId: "p1",
      eventos: eventosRemontada,
      segundoAhora: 3400,
      params,
      exclusiones: [{ equipo: "propio", inicio: 3305, fin: 3425 }],
      parciales: opuestos,
    });
    expect(r.momentoClave!.delta).toBeLessThan(0);
    expect(r.momentoClave!.causa).toMatchObject({ tipo: "parcial", equipo: "rival", goles: 4 });
  });
  it("causa: un parcial solo del equipo contrario no se usa como motivo de una caída", () => {
    const soloPropio: Parcial[] = [{ equipo: "propio", goles: 5, inicioSeg: 3300, finSeg: 3360, contexto: [] }];
    const r = calcularProbabilidad({
      partidoId: "p1",
      eventos: eventosRemontada,
      segundoAhora: 3400,
      params,
      exclusiones: [{ equipo: "propio", inicio: 3305, fin: 3425 }],
      parciales: soloPropio,
    });
    expect(r.momentoClave!.delta).toBeLessThan(0);
    expect(r.momentoClave!.causa.tipo).not.toBe("parcial");
  });
  it("variación: caída grande en los últimos 10 minutos", () => {
    const v = resultadoRemontada.variacion;
    expect(v).not.toBeNull();
    expect(v!.delta).toBeLessThan(-0.3);
    expect(v!.desdeMinuto).toBeGreaterThanOrEqual(47);
    expect(v!.desdeMinuto).toBeLessThanOrEqual(55);
  });
  it("momento clave: un salto suelto temprano pierde ante un desplome mayor repartido en 3 minutos", () => {
    // Paso a paso, el +0.20 del minuto 2 es el mayor salto entre puntos
    // consecutivos (los del final son de 0.12); en ventana de 3 minutos, el
    // desplome del 7 al 10 (−0.36) es el momento.
    const ps = [0.5, 0.5, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.58, 0.46, 0.34];
    const serie = ps.map((pGanar, i) => ({ minuto: i, segundo: i * 60, pGanar }));
    const eventos = [ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", segundo: 450 })];
    const m = elegirMomentoClave(serie, eventos, []);
    expect(m).not.toBeNull();
    expect(m!.segundo).toBe(600);
    expect(m!.minuto).toBe(10);
    expect(m!.delta).toBeCloseTo(-0.36, 5);
    // La causa se busca en todo el tramo (420, 600], no solo en el último minuto.
    expect(m!.causa).toEqual({ tipo: "exclusion", equipo: "propio" });
  });
  it("momento clave: en los primeros puntos la ventana compara con el minuto 0", () => {
    const serie = [0.5, 0.75, 0.75].map((pGanar, i) => ({ minuto: i, segundo: i * 60, pGanar }));
    const m = elegirMomentoClave(serie, [], []);
    expect(m).toMatchObject({ segundo: 60, minuto: 1 });
    expect(m!.delta).toBeCloseTo(0.25, 5);
  });
  it("momento clave con sentido: solo saltos de ese signo", () => {
    const serie = [0.3, 0.9, 0.9, 0.9, 0.9, 0.7, 0.5, 0.4].map((pGanar, i) => ({ minuto: i, segundo: i * 60, pGanar }));
    expect(elegirMomentoClave(serie, [], [])!.delta).toBeCloseTo(0.6, 5);
    const caida = elegirMomentoClave(serie, [], [], -1);
    expect(caida).toMatchObject({ segundo: 420 });
    expect(caida!.delta).toBeCloseTo(-0.5, 5);
    expect(elegirMomentoClave([0.5, 0.6].map((pGanar, i) => ({ minuto: i, segundo: i * 60, pGanar })), [], [], -1)).toBeNull();
  });
  it("sin saltos grandes no hay momento clave", () => {
    const r = calcularProbabilidad({ partidoId: "p1", eventos: [tiro("propio", "gol", { segundo: 100 })], segundoAhora: 300, params, exclusiones: [], parciales: [] });
    expect(r.momentoClave).toBeNull();
  });
  it("la caché no cambia el resultado y se reutiliza", () => {
    const cache = new Map();
    const a = calcularProbabilidad({ partidoId: "p1", eventos: eventosRemontada, segundoAhora: 3400, params, exclusiones: [], parciales: [], cache });
    const tam = cache.size;
    const b = calcularProbabilidad({ partidoId: "p1", eventos: eventosRemontada, segundoAhora: 3400, params, exclusiones: [], parciales: [], cache });
    const c = calcularProbabilidad({ partidoId: "p1", eventos: eventosRemontada, segundoAhora: 3400, params, exclusiones: [], parciales: [] });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(cache.size).toBe(tam);
  });
  it("rendimiento: partido completo (60 puntos), mediana de 5 medidas por debajo de 400 ms", () => {
    // Objetivo del producto: < 200 ms en una máquina desocupada (la vista en
    // vivo recalcula al registrar cada acción). Aquí se permite el doble: con
    // toda la suite en paralelo los demás workers compiten por la CPU y una
    // ejecución sana mide ~210 ms. La mediana de 5 (tras calentar) quita los
    // picos sueltos; una regresión real (p. ej. el doble de simulaciones o un
    // bucle cuadrático) sube todas las medidas y sigue fallando.
    calcularProbabilidad({ partidoId: "calentamiento", eventos: eventosRemontada, segundoAhora: 600, params, exclusiones: [], parciales: [] });
    calcularProbabilidad({ partidoId: "calentamiento", eventos: eventosRemontada, segundoAhora: 3599, params, exclusiones: [], parciales: [] });
    const medidas = [0, 1, 2, 3, 4].map(() => {
      const t0 = performance.now();
      calcularProbabilidad({ partidoId: "p1", eventos: eventosRemontada, segundoAhora: 3599, params, exclusiones: [], parciales: [] });
      return performance.now() - t0;
    });
    const mediana = [...medidas].sort((x, y) => x - y)[2];
    expect(mediana).toBeLessThan(400);
  });
});

/** Media y varianza muestrales de `n` extracciones con semilla fija. */
function momentos(n: number, muestra: () => number): { media: number; varianza: number } {
  const xs = Array.from({ length: n }, muestra);
  const media = xs.reduce((s, x) => s + x, 0) / n;
  const varianza = xs.reduce((s, x) => s + (x - media) ** 2, 0) / (n - 1);
  return { media, varianza };
}

describe("muestreadores", () => {
  const N = 20000;
  it.each([
    [0.5, 0.5],
    [11, 9],
    [2, 30],
  ])("muestraBeta(%s, %s): media y varianza teóricas", (a, b) => {
    const rng = mulberry32(semillaDe(`beta-${a}-${b}`));
    const { media, varianza } = momentos(N, () => muestraBeta(a, b, rng));
    const mediaTeorica = a / (a + b);
    const varianzaTeorica = (a * b) / ((a + b) ** 2 * (a + b + 1));
    expect(Math.abs(media - mediaTeorica)).toBeLessThan(0.01);
    expect(Math.abs(varianza - varianzaTeorica) / varianzaTeorica).toBeLessThan(0.15);
  });
  it("muestraBinomial(30, 0.4): media ≈ 12", () => {
    const rng = mulberry32(semillaDe("binomial"));
    const { media } = momentos(N, () => muestraBinomial(30, 0.4, rng));
    expect(Math.abs(media - 12)).toBeLessThan(0.1);
  });
  it("muestraBinomial: casos degenerados", () => {
    const rng = mulberry32(1);
    expect(muestraBinomial(10, 0, rng)).toBe(0);
    expect(muestraBinomial(10, 1, rng)).toBe(10);
    expect(muestraBinomial(0, 0.5, rng)).toBe(0);
  });
});
