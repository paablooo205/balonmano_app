import { describe, expect, it } from "vitest";
import type { Sancion } from "./marcador";
import { fraseMovimientos, movimientosMarcador } from "./movimientos";
import type { EfectoTiempoMuerto, Parcial } from "./rachas";

const nombre = (id: string) => ({ gorka: "Gorka" })[id] ?? "";
const eq = { n: "Coras", r: "Bidasoa" };
const excl = (equipo: "propio" | "rival", segundo: number, gf: number, gc: number, extra: Partial<Sancion> = {}): Sancion => ({
  eventoId: `x${equipo}${segundo}`, equipo, tipo: "exclusion", segundo, jugadorId: equipo === "propio" ? "gorka" : null, cumple: null, oficial: null,
  dosMinutos: { eventoId: `x${equipo}${segundo}`, equipo, jugadorId: null, cumple: null, oficial: null, roja: false, segundo, fin: segundo + 120, golesFavor: gf, golesContra: gc },
  ...extra,
});
const tm = (equipo: "propio" | "rival", segundo: number, antes: [number, number], despues: [number, number]): EfectoTiempoMuerto => ({
  equipo, segundo, antes: antes[0] - antes[1], despues: despues[0] - despues[1],
  golesAntes: { favor: antes[0], contra: antes[1] }, golesDespues: { favor: despues[0], contra: despues[1] },
});

describe("lo que movió el marcador", () => {
  it("ordena por goles movidos y lo cuenta en una frase", () => {
    const ms = movimientosMarcador(
      {
        sanciones: [excl("propio", 640, 0, 3), excl("rival", 1270, 2, 0), excl("propio", 2520, 1, 2, { jugadorId: null, oficial: 1, cumple: "ander" })],
        tiemposMuertos: [tm("propio", 1030, [0, 3], [4, 0]), tm("rival", 1500, [2, 0], [1, 1])],
        parciales: [],
      },
      nombre,
      eq,
    );
    expect(ms.map((m) => m.impacto)).toEqual([7, -3, 2, -2, -1]);
    expect(fraseMovimientos(ms)).toBe("El TM de Coras (min 18) lo giró (4-0); la exclusión de Gorka (min 11) nos costó un 0-3");
    expect(ms.find((m) => m.segundo === 2520)!.texto).toBe("la exclusión del banquillo (min 43) nos costó un 1-2");
    expect(ms.find((m) => m.segundo === 1500)!.texto).toBe("el TM de Bidasoa (min 26) les funcionó (1-1)");
  });

  it("un parcial ya explicado por una exclusión o un TM no se repite", () => {
    const p = (contexto: Parcial["contexto"]): Parcial => ({ equipo: "rival", goles: 4, inicioSeg: 600, finSeg: 900, contexto });
    const ms = movimientosMarcador(
      { sanciones: [], tiemposMuertos: [], parciales: [p([{ tipo: "exclusion", equipo: "propio", segundo: 590 }]), p([])] },
      nombre,
      eq,
    );
    expect(ms).toHaveLength(1);
    expect(ms[0].texto).toBe("el parcial 0-4 de Bidasoa (min 11-16)");
    expect(fraseMovimientos([])).toBeNull();
  });
});

describe("rótulos cortos y goles tras pérdida", () => {
  it("cada movimiento lleva su rótulo corto (y uno más corto para el móvil)", () => {
    const ms = movimientosMarcador({ sanciones: [excl("propio", 640, 0, 3)], tiemposMuertos: [tm("propio", 1030, [0, 3], [4, 0])], parciales: [] }, nombre, eq);
    expect(ms.map((m) => m.rotulo)).toEqual([
      { texto: "TM · giró ", textoEstrecho: "TM · ", cifra: "4-0" },
      { texto: "2′ Gorka · ", textoEstrecho: "2′ · ", cifra: "0-3" },
    ]);
    expect(ms[0].antes).toBe("0-3");
  });

  it("frase de los goles suyos que salieron de pérdidas o fallos nuestros", async () => {
    const { fraseGolesTrasPerdida } = await import("./movimientos");
    const g = (id: string | null) => ({ jugadorId: id });
    expect(fraseGolesTrasPerdida([g("gorka"), g("gorka"), g(null)], nombre)).toBe("3 goles suyos salieron de pérdidas o tiros fallados nuestros: 2 de Gorka");
    expect(fraseGolesTrasPerdida([g("gorka")], nombre)).toBe("1 gol suyo salió de pérdidas o tiros fallados nuestros");
    expect(fraseGolesTrasPerdida([], nombre)).toBeNull();
  });
});

describe("racha de pérdidas que acabaron en gol", () => {
  it("3 o más en 5 minutos son un solo hecho; sueltas, nada", () => {
    const p = (a: number, g: number) => ({ segundoAccion: a, segundoGol: g });
    const ms = movimientosMarcador(
      { sanciones: [], tiemposMuertos: [], parciales: [], perdidasConGol: [p(2340, 2346), p(2400, 2440), p(2580, 2600), p(3000, 3010)] },
      nombre,
      eq,
    );
    expect(ms).toHaveLength(1);
    expect(ms[0]).toMatchObject({ tipo: "perdidas", impacto: -3, texto: "3 pérdidas seguidas, 3 goles de Bidasoa (min 40-44)" });
  });
});
