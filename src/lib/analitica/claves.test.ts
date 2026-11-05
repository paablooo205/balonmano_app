import { describe, expect, it } from "vitest";
import { calcularClaves, certeza, cuantilBeta, intervaloCreible, type EntradaClaves } from "./claves";
import { ev, tiro } from "./fixtures";
import type { ResumenEstado, ResumenNumericas } from "./numericas";
import { disponible, noDisponible } from "./tipos";
import { VIA, VIAS } from "./textos";

const palabras = (s: string) => s.trim().split(/\s+/).length;

const estado = (o: Partial<ResumenEstado> = {}): ResumenEstado => ({ segundos: 0, golesFavor: 0, golesContra: 0, posesionesPropias: 0, posesionesRival: 0, ...o });

function entrada(o: Partial<EntradaClaves> = {}): EntradaClaves {
  return {
    eventos: [],
    segundoAhora: 1200,
    jugadores: [
      { id: "leire", nombre: "Leire Etxeberria", puesto: "Central" },
      { id: "olatz", nombre: "Olatz Arana", puesto: "Portero" },
    ],
    intervalos: null,
    enPistaAhora: [],
    refPctPerdidas: 0.15,
    refRitmo: 55,
    tasaPorTipo: { "7m": 0.75, extremo: 0.5, pivote: 0.65, exterior: 0.4, contragolpe: 0.8, desconocido: 0.5 },
    repartoZonasRival: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((z) => [z, 1 / 9])),
    porteros: [],
    numericas: noDisponible("sin datos"),
    parciales: [],
    tmRestantesPropios: 3,
    efectoTmTemporada: { n: 0, media: 0 },
    ...o,
  };
}
const ids = (e: EntradaClaves) => calcularClaves(e).map((c) => c.id);
const perdida = (segundo: number) => ev({ tipo: "perdida", resultado: null, equipo_origen: "propio", segundo });

describe("intervalo creíble (Beta exacta)", () => {
  it("prior uniforme sin datos: cuantiles de la uniforme", () => {
    expect(cuantilBeta(0, 0, 0.1)).toBeCloseTo(0.1, 6);
    expect(intervaloCreible(0, 0)[1]).toBeCloseTo(0.9, 6);
  });
  it("0 de 6: Beta(1,7), cuantil 90 % = 1 − 0.1^(1/7)", () => {
    expect(intervaloCreible(0, 6)[1]).toBeCloseTo(1 - Math.pow(0.1, 1 / 7), 6);
  });
  it("claro si el normal queda fuera; a vigilar si dentro", () => {
    expect(certeza(4, 5, 0.15)).toBe("claro");
    expect(certeza(8, 12, 0.5)).toBe("vigilar");
  });
});

describe("claves", () => {
  it("pérdidas: 4 en la ventana dispara; 2 no", () => {
    const sí = entrada({ eventos: [perdida(900), perdida(1000), perdida(1100), perdida(1150), tiro("propio", "parado", { segundo: 1180 })] });
    const c = calcularClaves(sí).find((x) => x.id === "perdidas")!;
    expect(c).toMatchObject({ tono: "malo", categoria: "Balón", titular: "Demasiadas pérdidas", cifra: "4", cifraEtiqueta: "en 6 min", certeza: "claro" });
    expect(c.contexto).toBe("Lo normal: 1 · bajar ritmo, valorar TM");
    expect(ids(entrada({ eventos: [perdida(900), perdida(1000)] }))).not.toContain("perdidas");
  });

  it("rotación: 13 min seguidos y 1-4 en la ventana; el portero no cuenta", () => {
    const eventos = [
      tiro("propio", "gol", { segundo: 500 }), tiro("propio", "gol", { segundo: 600 }), tiro("rival", "gol", { segundo: 700 }),
      tiro("rival", "gol", { segundo: 900 }), tiro("rival", "gol", { segundo: 950 }), tiro("rival", "gol", { segundo: 1000 }),
      tiro("propio", "gol", { segundo: 1050 }), tiro("rival", "gol", { segundo: 1100 }),
    ];
    const intervalos = new Map([["leire", [{ inicio: 400, fin: 1200 }]], ["olatz", [{ inicio: 0, fin: 1200 }]]]);
    const c = calcularClaves(entrada({ eventos, intervalos, enPistaAhora: ["leire", "olatz"] })).find((x) => x.id === "rotacion:leire")!;
    expect(c).toMatchObject({ titular: "Leire, 13 min seguidos", cifra: "1-4", cifraEtiqueta: "últimos 6'", contexto: "Antes iba 2-1 · valorar descanso" });
    expect(ids(entrada({ eventos, intervalos, enPistaAhora: ["leire", "olatz"] }))).not.toContain("rotacion:olatz");
    const corto = new Map([["leire", [{ inicio: 800, fin: 1200 }]]]);
    expect(ids(entrada({ eventos, intervalos: corto, enPistaAhora: ["leire"] }))).not.toContain("rotacion:leire");
  });

  it("zona de portería: 3 de los últimos 5 goles abajo a la derecha", () => {
    const g = (segundo: number, zona: number) => tiro("rival", "gol", { segundo, zona, jugador_id: "olatz" });
    const c = calcularClaves(entrada({ eventos: [g(300, 9), g(500, 9), g(700, 9), g(800, 1), g(900, 1)] })).find((x) => x.id.startsWith("zona:"))!;
    expect(c).toMatchObject({ tono: "atencion", titular: "Nos buscan abajo a la derecha", cifra: "3/5", cifraEtiqueta: "últimos goles", contexto: "Avisar a Olatz" });
    expect(ids(entrada({ eventos: [g(300, 1), g(500, 2), g(700, 3), g(800, 4), g(900, 5)] })).some((i) => i.startsWith("zona:"))).toBe(false);
  });

  it("portero parando de más (+2, a vigilar con 12 tiros)", () => {
    const porteros = [{ porteroId: "olatz", tirosAPuerta: 12, goles: 4, psxg: 6, evitados: 2, sieteRecibidos: 0, sieteParados: 0 }];
    const c = calcularClaves(entrada({ porteros })).find((x) => x.id === "portero:olatz")!;
    expect(c).toMatchObject({ tono: "bueno", titular: "Olatz está parando de más", cifra: "+2", certeza: "vigilar" });
    expect(ids(entrada({ porteros: [{ ...porteros[0], evitados: 1 }] }))).not.toContain("portero:olatz");
  });

  it("vías de ataque: pivote 6/6 funciona, fuera 0/6 no entra", () => {
    const eventos = [
      ...Array.from({ length: 6 }, (_, i) => tiro("propio", "gol", { segundo: 100 + i, origen: "pivote" })),
      ...Array.from({ length: 6 }, (_, i) => tiro("propio", "parado", { segundo: 200 + i, origen: "lat_izq" })),
    ];
    const claves = calcularClaves(entrada({ eventos }));
    expect(claves.find((c) => c.id === "via:pivote")).toMatchObject({ tono: "bueno", titular: "El pivote funciona", cifra: "6/6", certeza: "claro" });
    expect(claves.find((c) => c.id === "via:exterior")).toMatchObject({ tono: "malo", titular: "Desde fuera no entra", cifra: "0/6", certeza: "claro" });
    expect(claves.find((c) => c.id === "via:exterior")!.contexto).toBe("Normal 4 de cada 10 · cambiar de vía");
  });

  it("parcial en contra en curso con TM disponibles", () => {
    const eventos = [1000, 1050, 1100].map((s) => tiro("rival", "gol", { segundo: s }));
    const parciales = [{ equipo: "rival" as const, goles: 3, inicioSeg: 1000, finSeg: 1100, contexto: [] }];
    const c = calcularClaves(entrada({ eventos, parciales, efectoTmTemporada: { n: 3, media: 1.4 } })).find((x) => x.id === "racha_rival")!;
    expect(c).toMatchObject({ tono: "malo", titular: "Parcial en contra", cifra: "0-3", certeza: "claro", contexto: "Momento de TM · tras nuestros TM: +1 de media" });
    expect(ids(entrada({ eventos, parciales, tmRestantesPropios: 0 }))).not.toContain("racha_rival");
    const cortado = [...eventos, tiro("propio", "gol", { segundo: 1150 })];
    expect(ids(entrada({ eventos: cortado, parciales }))).not.toContain("racha_rival");
  });

  it("sufrimos con uno menos", () => {
    const resumen: ResumenNumericas = {
      porEstado: {
        igualdad: estado({ segundos: 900, golesFavor: 6, golesContra: 4 }),
        inferioridad: estado({ segundos: 240, golesFavor: 0, golesContra: 3 }),
        superioridad: estado(),
      },
      costePorExclusion: noDisponible("x"),
      superioridad: noDisponible("x"),
      golesNetosSobreIgualdad: noDisponible("x"),
    };
    expect(calcularClaves(entrada({ numericas: disponible(resumen) })).find((c) => c.id === "inferioridad")).toMatchObject({
      cifra: "0-3", cifraEtiqueta: "con uno menos", titular: "Sufrimos con uno menos",
    });
    const poco = disponible({ ...resumen, porEstado: { ...resumen.porEstado, inferioridad: estado({ segundos: 100, golesContra: 3 }) } });
    expect(ids(entrada({ numericas: poco }))).not.toContain("inferioridad");
  });

  it("disciplina: 2 exclusiones", () => {
    const excl = (s: number) => ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", jugador_id: "leire", segundo: s });
    expect(calcularClaves(entrada({ eventos: [excl(300), excl(900)] })).find((c) => c.id === "disciplina:leire")).toMatchObject({
      tono: "atencion", titular: "Leire, 2 exclusiones", cifra: "2", contexto: "Cuidado: la 3ª es descalificación",
    });
    expect(ids(entrada({ eventos: [excl(300)] }))).not.toContain("disciplina:leire");
  });

  it("orden por tono y prioridad, máximo 4", () => {
    const eventos = [
      perdida(900), perdida(1000), perdida(1100), perdida(1150),
      ...[1160, 1170, 1180].map((s) => tiro("rival", "gol", { segundo: s })),
      ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", jugador_id: "leire", segundo: 300 }),
      ev({ tipo: "exclusion", resultado: null, equipo_origen: "propio", jugador_id: "leire", segundo: 600 }),
      ...Array.from({ length: 6 }, (_, i) => tiro("propio", "gol", { segundo: 100 + i, origen: "pivote" })),
    ];
    const claves = calcularClaves(entrada({
      eventos,
      parciales: [{ equipo: "rival", goles: 3, inicioSeg: 1160, finSeg: 1180, contexto: [] }],
      porteros: [{ porteroId: "olatz", tirosAPuerta: 12, goles: 4, psxg: 6, evitados: 2, sieteRecibidos: 0, sieteParados: 0 }],
    }));
    expect(claves.map((c) => c.id)).toEqual(["racha_rival", "perdidas", "disciplina:leire", "portero:olatz"]);
  });
});

describe("revisión: titulares, zonas, umbrales y certeza", () => {
  it("titulares de zona y vía tienen ≤ 6 palabras", () => {
    for (const z of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const eventos = [300, 500, 700].map((s) => tiro("rival", "gol", { segundo: s, zona: z, jugador_id: "olatz" }));
      const c = calcularClaves(entrada({ eventos })).find((x) => x.id === `zona:${z}`);
      expect(c, `zona ${z}`).toBeDefined();
      expect(palabras(c!.titular), `zona ${z}: ${c!.titular}`).toBeLessThanOrEqual(6);
    }
    for (const v of VIAS) {
      for (const t of [VIA[v].funciona, VIA[v].noEntra]) expect(palabras(t), t).toBeLessThanOrEqual(6);
    }
  });

  it("zona: cuenta los últimos 5 goles de juego, sin saltar los que no tienen zona", () => {
    const g = (segundo: number, zona: number | null) => tiro("rival", "gol", { segundo, zona, jugador_id: "olatz" });
    const conDos = calcularClaves(entrada({ eventos: [g(300, 9), g(500, 9), g(700, 9), g(800, null), g(900, null)] })).find((x) => x.id === "zona:9")!;
    expect(conDos).toMatchObject({ cifra: "3/5", titular: "Nos buscan abajo a la derecha" });
    // Los dos más recientes no tienen zona: los 9 antiguos no deben alcanzarse.
    const antiguos = [g(200, 9), g(300, 9), g(400, 9), g(500, 1), g(600, null), g(700, null)];
    expect(ids(entrada({ eventos: antiguos })).some((i) => i.startsWith("zona:"))).toBe(false);
  });

  it("racha: la coletilla de TM solo aparece con efecto medio de +1 o más", () => {
    const eventos = [1000, 1050, 1100].map((s) => tiro("rival", "gol", { segundo: s }));
    const parciales = [{ equipo: "rival" as const, goles: 3, inicioSeg: 1000, finSeg: 1100, contexto: [] }];
    for (const media of [-1.4, 0.4]) {
      const c = calcularClaves(entrada({ eventos, parciales, efectoTmTemporada: { n: 3, media } })).find((x) => x.id === "racha_rival")!;
      expect(c.contexto, `media ${media}`).toBe("Momento de TM");
    }
  });

  it("inferioridad exige al menos un gol en contra y 60 s de igualdad", () => {
    const resumen = (inf: Partial<ResumenEstado>, ig: Partial<ResumenEstado>) =>
      disponible<ResumenNumericas>({
        porEstado: {
          igualdad: estado({ segundos: 900, golesFavor: 6, golesContra: 4, ...ig }),
          inferioridad: estado({ segundos: 240, golesFavor: 0, golesContra: 3, ...inf }),
          superioridad: estado(),
        },
        costePorExclusion: noDisponible("x"),
        superioridad: noDisponible("x"),
        golesNetosSobreIgualdad: noDisponible("x"),
      });
    expect(ids(entrada({ numericas: resumen({ golesContra: 0 }, {}) }))).not.toContain("inferioridad");
    expect(ids(entrada({ numericas: resumen({}, { segundos: 30 }) }))).not.toContain("inferioridad");
    expect(ids(entrada({ numericas: resumen({}, {}) }))).toContain("inferioridad");
  });
});

describe("cuantilBeta interior", () => {
  it("k=1, n=2 es Beta(2,2): CDF 3x²−2x³", () => {
    for (const q of [0.1, 0.9]) {
      const x = cuantilBeta(1, 2, q);
      expect(3 * x * x - 2 * x * x * x).toBeCloseTo(q, 6);
    }
  });
});
