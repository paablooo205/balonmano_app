import { describe, expect, it } from "vitest";
import { detalleDesenlace, lineaAccion, textoExclusion, textoSiete, titularConsecuencias, titularPorterias } from "./textos";

const nombres: Record<string, string> = { jon: "Jon", ander: "Ander", unai: "Unai", gorka: "Gorka" };
const nombre = (id: string) => nombres[id] ?? "";
const r = (total: number, gol: number, contra: number) => ({ total, gol, contra });

describe("textos de qué supuso cada acción", () => {
  it("titular: lo que costaron las pérdidas, con quien más pesó", () => {
    const perdidas = { ...r(8, 4, 3), porJugador: [{ jugadorId: "jon", gol: 3 }, { jugadorId: "ander", gol: 1 }] };
    expect(titularConsecuencias({ perdidas, robos: r(3, 1, 1), paradas: r(9, 2, 1) }, nombre)).toBe("Las pérdidas nos costaron 4 goles; 3 de Jon");
    expect(titularConsecuencias({ perdidas, robos: r(5, 4, 3), paradas: r(9, 3, 1) }, nombre)).toBe(
      "Robos y paradas nos dieron 7 goles; las pérdidas nos costaron 4 (3 de Jon)",
    );
    expect(titularConsecuencias({ perdidas: { ...r(2, 0, 0), porJugador: [] }, robos: r(0, 0, 0), paradas: r(0, 0, 0) }, nombre)).toBe(
      "Ninguna pérdida, robo ni parada acabó en gol",
    );
  });

  it("línea por jugador", () => {
    expect(lineaAccion("perdidas", r(3, 2, 1))).toEqual({ cuantas: "3 pérdidas", detalle: "2 acabaron en gol suyo, 1 a la contra" });
    expect(lineaAccion("robos", r(1, 1, 1))).toEqual({ cuantas: "1 robo", detalle: "1 acabó en gol nuestro, a la contra" });
    expect(detalleDesenlace(r(2, 0, 0), "suyo", true)).toBe("ninguna acabó en gol suyo");
    expect(detalleDesenlace(r(3, 2, 2), "suyo", true)).toBe("2 acabaron en gol suyo, todas a la contra");
  });

  it("exclusión: quién, minuto y parcial; la del banquillo no es del jugador que la cumple", () => {
    const base = { equipo: "propio" as const, jugadorId: "jon", cumple: "jon", oficial: null, roja: false, segundo: 790, golesFavor: 0, golesContra: 1 };
    expect(textoExclusion(base, nombre, -1)).toEqual({ quien: "2′ a Jon", minuto: "min 14", parcial: "0-1", tono: "igual" });
    expect(textoExclusion({ ...base, golesContra: 3 }, nombre, -1).tono).toBe("malo");
    expect(textoExclusion({ ...base, jugadorId: null, cumple: "ander", oficial: 1 }, nombre, -1).quien).toBe("2′ al banquillo (la cumple Ander)");
  });

  it("7 metros: quién y qué pasó después", () => {
    const s = { tipo: "siete_cometido" as const, jugadorId: "gorka", segundo: 960, lanzadorId: "unai", resultado: "parado" };
    expect(textoSiete(s, nombre)).toEqual({ quien: "Cometido por Gorka", minuto: "min 17", desenlace: "lo paró Unai", tono: "bueno" });
    expect(textoSiete({ ...s, resultado: null }, nombre).desenlace).toBe("no consta el lanzamiento");
  });

  it("titular de porterías: portero destacado y zona que más castigó", () => {
    const celdas = [{ zona: 7, tiros: 4, aciertos: 0, normal: 0.4, tono: "malo" as const, certeza: "vigilar" }];
    expect(titularPorterias({ porteros: [{ porteroId: "unai", evitados: 2.4, tirosAPuerta: 12 }], nuestraPorteria: { celdas } }, nombre)).toBe(
      "Unai paró 2 goles más de lo esperado; abajo a la izquierda nos marcaron 4 de 4",
    );
  });
});

describe("comparación con lo normal en una frase", () => {
  it("sin chip críptico", async () => {
    const { fraseNormal } = await import("./textos");
    expect(fraseNormal("fallos", 0.02, "malo")).toBe("Peor que de costumbre: normalmente casi ningún tiro fallado acaba en contra suya");
    expect(fraseNormal("perdidas", 0.6, "bueno")).toBe("Mejor que de costumbre: normalmente 6 de cada 10 pérdidas acaban en gol suyo");
  });
});

describe("identidad de equipo", () => {
  it("nombre corto del club y 'nuestro/suyo' cambiados por nombres", async () => {
    const { nombreCortoEquipo, nombresEquipos, nombrar, titularSanciones } = await import("./textos");
    expect(nombreCortoEquipo("BM Coras")).toBe("Coras");
    expect(nombreCortoEquipo("Club Balonmano Bidasoa Irun")).toBe("Bidasoa");
    expect(nombreCortoEquipo("Bidasoa")).toBe("Bidasoa");
    const e = nombresEquipos("BM Coras", "Bidasoa");
    expect(e).toEqual({ nuestro: "BM Coras", rival: "Bidasoa", n: "Coras", r: "Bidasoa" });
    expect(nombrar("3 acabaron en gol suyo; 2 goles nuestros tras nuestro tiempo muerto", e)).toBe(
      "3 acabaron en gol de Bidasoa; 2 goles de Coras tras el tiempo muerto de Coras",
    );
    const r = { propias: { exclusiones: 4, favor: 2, contra: 7 }, rivales: { exclusiones: 2, favor: 3, contra: 1 }, sanciones: [1] };
    expect(titularSanciones(r, e)).toBe("4 exclusiones de Coras y 2 de Bidasoa; con uno menos perdimos 2-7");
  });
});
